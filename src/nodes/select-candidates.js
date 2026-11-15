// Step 1 of 3 (keywords -> AI -> compose). For each due user: keep the best 2x candidates
// (fresh, unseen, every topic covered) and prepare the AI request. Nothing is sent to the model here.
const db = getDb();
const now = new Date();
const feeds = ['franceinfo', 'Le Parisien', 'Libération', 'Le Monde', 'Topic news'];
let news = [];
for (const name of feeds) {
  // every story gets a source: Google News items already have one, RSS items take the name of their feed
  const label = name === 'Topic news' ? 'Google News' : name;
  try { news = news.concat($(name).all().map((i) => i.json).filter((j) => j && !j.error).map((j) => Object.assign({}, j, { source: j.source || label }))); } catch (e) { /* feed not run */ }
}
const out = [];
const problems = [];
for (const it of $('Find due users').all()) {
  const u = db.users[it.json.email];
  if (!u) { problems.push('user not found'); continue; }
  const limit = Math.min(u.maxStories || CONFIG.defaultStories, CONFIG.maxStories);
  const picked = pickStories(u, news, now.getTime(), Math.min(limit * 2, 20));
  if (!picked.stories.length) { // nothing to send (all feeds down?): say why instead of failing silently
    u.inFlightUntil = 0;
    problems.push('no story for ' + u.email + ' (news fetched: ' + news.length + ', topics: ' + u.topics.join('/') + ', already sent: ' + (u.seen || []).length + ')');
    continue;
  }
  const candidates = picked.stories.map((s) => ({ title: cleanTitle(s.title, s.source), link: s.link, source: s.source || '', snippet: s.contentSnippet || '', isoDate: s.isoDate || '' }));
  out.push({ json: {
    email: u.email, fromEmail: it.json.fromEmail, unsubscribeUrl: it.json.unsubscribeUrl,
    general: picked.general, limit, candidates,
    fallback: pickStories(u, news, now.getTime(), limit).stories.map((x) => x.link), // keyword top picks, topics covered
    messages: buildAiMessages(u, candidates, limit),
  } });
}
if (!out.length && problems.length) throw new Error('Nothing to send - ' + problems.join('; '));
return out;

// Google News titles end with " - <source>": the source is already shown under the title
function cleanTitle(title, source) {
  const t = String(title || '');
  const suffix = ' - ' + String(source || '');
  return source && t.endsWith(suffix) && t.length > suffix.length ? t.slice(0, -suffix.length) : t;
}