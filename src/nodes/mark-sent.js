// After the email step: record successes only (failures stay retryable, max attempts/day).
const db = getDb();
const sent = $input.all();
let built = [];
try { built = $('Compose newsletters').all(); } catch (e) { /* nothing built */ }
let ok = 0;
sent.forEach((s, i) => {
  const b = built[i] && built[i].json;
  if (!b) return;
  const u = db.users[b.email];
  if (!u) return;
  u.inFlightUntil = 0;
  const j = s.json || {};
  if (j.error || (j.rejected && j.rejected.length)) return;
  u.lastSentDate = localParts(u.tz, new Date()).date;
  u.lastSentAt = new Date().toISOString();
  u.sendNow = false;
  u.attempts = 0;
  u.seen = (u.seen || []).concat(b.links).slice(-CONFIG.seenMemory);
  ok += 1;
});
return [{ json: { processed: sent.length, sent: ok } }];