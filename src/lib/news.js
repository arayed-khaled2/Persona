// ---- news: RSS parsing, cleaning, scoring, selection
function decodeEntities(s) {
  return String(s)
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&');
}

function stripHtml(s) {
  let t = String(s || '').replace(/<!\[CDATA\[|\]\]>/g, '');
  t = decodeEntities(t).replace(/<[^>]*>/g, ' ');
  return decodeEntities(t).replace(/\s+/g, ' ').trim();
}

function xmlTag(block, name) {
  const m = block.match(new RegExp('<' + name + '[^>]*>([\\s\\S]*?)</' + name + '>', 'i'));
  return m ? m[1].trim() : '';
}

function parseRss(xml, extra) {
  const out = [];
  const re = /<item[\s>][\s\S]*?<\/item>/gi;
  let m;
  while ((m = re.exec(String(xml || '')))) {
    const b = m[0];
    const pub = xmlTag(b, 'pubDate');
    out.push(Object.assign({
      title: stripHtml(xmlTag(b, 'title')),
      link: stripHtml(xmlTag(b, 'link')),
      contentSnippet: stripHtml(xmlTag(b, 'description')),
      isoDate: pub && !isNaN(Date.parse(pub)) ? new Date(pub).toISOString() : '',
      source: stripHtml(xmlTag(b, 'source')),
    }, extra || {}));
  }
  return out;
}

function containsTerm(text, term) {
  if (term.length > 3) return text.includes(term);
  const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(^|[^\\p{L}\\p{N}])' + esc + '($|[^\\p{L}\\p{N}])', 'iu').test(text);
}

function scoreItem(item, topics, nowMs) {
  const t = String(item.title || '').toLowerCase();
  const s = String(item.contentSnippet || item.content || '').toLowerCase();
  let score = 0;
  for (const topic of topics) {
    const words = topic.split(/\s+/).filter((w) => w.length > 1);
    if (!words.length) continue;
    if (containsTerm(t, topic)) score += 6;
    else if (words.every((w) => containsTerm(t, w))) score += 4;
    else score += words.filter((w) => containsTerm(t, w)).length;
    if (containsTerm(s, topic)) score += 2;
    else score += words.filter((w) => containsTerm(s, w)).length * 0.5;
    if (item.topic === topic) score += 5; // came from a search for exactly this topic
  }
  if (score <= 0) return 0; // recency only breaks ties between stories that match a topic
  const d = item.isoDate ? Date.parse(item.isoDate) : NaN;
  if (!isNaN(d)) score += Math.max(0, 2 - (nowMs - d) / 86400000);
  return score;
}

function summaryOf(item) {
  if (item.aiSummary) return item.aiSummary;
  const title = String(item.title || '');
  let s = String(item.contentSnippet || item.content || '');
  if (!s || s.slice(0, 25) === title.slice(0, 25)) s = item.source ? 'Reported by ' + item.source + '.' : '';
  return s.length > 260 ? s.slice(0, 257).replace(/\s+\S*$/, '') + '...' : s;
}

// does this item belong to this topic? (came from its search, or its title mentions it)
function matchesTopic(n, topic) {
  return n.topic === topic || containsTerm(String(n.title || '').toLowerCase(), topic);
}

// returns { stories, general } for one user. `limit` = how many to keep (default: the user's setting).
// Every topic gets its best story first, then the remaining slots go to the highest scores.
function pickStories(user, allNews, nowMs, limit) {
  const seen = new Set(user.seen || []);
  const titles = new Set();
  const fresh = [];
  for (const n of allNews) {
    if (!n || !n.title || !safeUrl(n.link) || seen.has(n.link)) continue;
    const key = n.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (titles.has(key)) continue;
    const d = n.isoDate ? Date.parse(n.isoDate) : NaN;
    if (!isNaN(d) && nowMs - d > CONFIG.freshnessHours * 3600000) continue;
    titles.add(key);
    fresh.push(n);
  }
  const scored = fresh.map((n) => ({ n, score: scoreItem(n, user.topics, nowMs) }))
    .filter((x) => x.score >= 1).sort((a, b) => b.score - a.score);
  const max = Math.min(limit || user.maxStories || CONFIG.defaultStories, 20);
  if (!scored.length) {
    const general = fresh.filter((n) => !n.topic)
      .sort((a, b) => Date.parse(b.isoDate || 0) - Date.parse(a.isoDate || 0)).slice(0, 3);
    return { stories: general, general: true };
  }
  const chosen = [];
  for (const topic of user.topics) { // coverage: best story of each topic
    if (chosen.length >= max) break;
    const best = scored.find((x) => !chosen.includes(x) && matchesTopic(x.n, topic));
    if (best) chosen.push(best);
  }
  for (const x of scored) { if (chosen.length >= max) break; if (!chosen.includes(x)) chosen.push(x); }
  chosen.sort((a, b) => b.score - a.score);
  return { stories: chosen.map((x) => x.n), general: false };
}