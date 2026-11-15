// One Google News RSS search per distinct topic of the users due now (real-time, topic-specific).
const db = getDb();
const topics = new Set();
for (const it of $('Find due users').all()) {
  const u = db.users[it.json.email];
  if (u) u.topics.forEach((t) => topics.add(t));
}
const list = Array.from(topics).slice(0, CONFIG.maxTopicFetch);
const results = await Promise.all(list.map(async (topic) => {
  try {
    const url = 'https://news.google.com/rss/search?q=' + encodeURIComponent(topic + ' when:2d') + '&hl=fr&gl=FR&ceid=FR:fr';
    const xml = await this.helpers.httpRequest({ method: 'GET', url, timeout: 10000 });
    return parseRss(xml, { topic }).slice(0, 15);
  } catch (e) { return []; }
}));
return results.flat().map((n) => ({ json: n }));