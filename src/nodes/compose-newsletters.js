// Step 3 of 3. Uses the AI answer when valid; otherwise falls back to the keyword ranking (newsletter still goes out).
const db = getDb();
const now = new Date();
const prepared = $('Select candidates').all();
const answers = $input.all();
const out = [];
prepared.forEach((p, i) => {
  const u = db.users[p.json.email];
  if (!u) return;
  const c = p.json.candidates;
  const chosen = p.json.general ? null : parseAiResult((answers[i] || {}).json, c.length, p.json.limit);
  const stories = chosen
    ? chosen.map((x) => ({ title: c[x.id].title, link: c[x.id].link, source: c[x.id].source, aiSummary: x.summary }))
    : (p.json.fallback && p.json.fallback.length ? c.filter((x) => p.json.fallback.includes(x.link)) : c).slice(0, p.json.limit).map((s) => ({ title: s.title, link: s.link, source: s.source, contentSnippet: s.snippet }));
  const mail = newsletterMail(u, { stories, general: p.json.general, ai: !!chosen }, String(p.json.unsubscribeUrl || '').trim(), localParts(u.tz, now).date);
  out.push({ json: Object.assign(mail, { email: u.email, links: stories.map((s) => s.link), fromEmail: p.json.fromEmail, aiUsed: !!chosen }) });
});
return out;