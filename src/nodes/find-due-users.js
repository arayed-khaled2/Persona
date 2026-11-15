// Runs every minute. Emits one item per user whose newsletter is due; emits nothing otherwise
// (which stops the rest of the branch, so no news is fetched when nobody is due).
const settings = $input.first().json;
const db = getDb();
cleanup(db);
const now = new Date();
const out = [];
for (const u of Object.values(db.users)) {
  if (!isDue(u, now)) continue;
  const today = localParts(u.tz, now).date;
  u.attempts = u.attemptDate === today ? (u.attempts || 0) + 1 : 1;
  u.attemptDate = today;
  u.inFlightUntil = now.getTime() + 5 * 60000; // prevents double sending if runs overlap
  out.push({ json: { email: u.email, fromEmail: settings.fromEmail, unsubscribeUrl: settings.unsubscribeUrl } });
}
return out;