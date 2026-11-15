// ---- schedule: "is this user due right now?" in the user's own time zone
function localParts(tz, d) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const p = {};
  f.formatToParts(d).forEach((x) => { p[x.type] = x.value; });
  return { date: p.year + '-' + p.month + '-' + p.day, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

function isDue(u, now) {
  if (!u.active || !u.verified || !u.topics.length) return false;
  if (u.inFlightUntil && u.inFlightUntil > now.getTime()) return false;
  const lp = localParts(u.tz, now);
  if (u.attemptDate === lp.date && (u.attempts || 0) >= CONFIG.maxAttemptsPerDay) return false;
  if (u.sendNow) return true; // "sendnow" works even before a time is chosen
  if (!u.sendTime) return false;
  if (u.lastSentDate === lp.date) return false;
  const [h, m] = u.sendTime.split(':').map(Number);
  const diff = lp.minutes - (h * 60 + m);
  return diff >= 0 && diff < CONFIG.sendWindowMin;
}