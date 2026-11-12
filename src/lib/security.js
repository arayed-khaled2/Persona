// ---- security.js : validation, mots de passe, secrets, échappement, anti-spam, sessions
const crypto = require('crypto');
const MINUTE = 60000;
const HOUR = 60 * MINUTE;

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

// refuse les caractères dangereux (< > " ' ; ...) pour éviter les injections
function isEmail(text) {
  if (typeof text !== 'string' || text.length > 254) return false;
  return /^[^\s@<>"',;()\[\]\\]+@[^\s@<>"',;()\[\]\\]+\.[A-Za-z]{2,}$/.test(text);
}

// renvoie un message d'erreur, ou null si le mot de passe est correct
function passwordProblem(pw) {
  if (typeof pw !== 'string' || pw.length < 8) return 'Le mot de passe doit contenir au moins 8 caracteres.';
  if (pw.length > 72) return 'Le mot de passe doit contenir au plus 72 caracteres.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Le mot de passe doit contenir des lettres et des chiffres.';
  return null;
}

// stocké sous la forme "sel:hash" ; scrypt est lent exprès pour freiner le brute-force
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
}

function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = crypto.scryptSync(pw, salt, 32);
  // comparaison à temps constant : le temps de réponse ne révèle rien
  return expected.length === actual.length && crypto.timingSafeEqual(actual, expected);
}

// faux hash pour un email inconnu : le login prend le même temps qu'avec un vrai compte
const DUMMY_HASH = hashPassword('dummy-password-1');

function randomToken() { return crypto.randomBytes(24).toString('hex'); } // 192 bits
function randomCode() { return String(crypto.randomInt(0, 1000000)).padStart(6, '0'); } // "042917"

function validTimezone(tz) {
  if (typeof tz !== 'string' || tz.length > 40 || !/^[A-Za-z0-9_\/+-]+$/.test(tz)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }); // erreur si le fuseau n'existe pas
    return true;
  } catch (e) {
    return false;
  }
}

// \p{L} = toute lettre (accents compris), \p{N} = tout chiffre
function validStyle(text) { return typeof text === 'string' && /^[\p{L}\p{N} .,'!?-]{3,120}$/u.test(text); }
function validTopic(topic) { return /^[\p{L}\p{N}][\p{L}\p{N} +#.&-]{1,28}$/u.test(topic); }

// < > & " ' deviennent des entités HTML : un texte ne peut pas devenir du code (XSS)
function escapeHtml(text) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(text == null ? '' : text).replace(/[&<>"']/g, (c) => map[c]);
}

// seulement des liens http(s) sans caractère dangereux (pas de "javascript:...")
// pas de `new URL()` : URL n'existe pas dans les Code nodes de n8n
function safeUrl(url) {
  const value = String(url == null ? '' : url).trim();
  return /^https?:\/\/[^\s<>"'`\\]{1,2000}$/i.test(value) ? value : '';
}

// max `max` actions par `windowMs` pour une clé ; renvoie false si la limite est atteinte
function checkRate(db, key, max, windowMs) {
  const now = Date.now();
  if (!db.rate[key] && Object.keys(db.rate).length > 5000) return false; // protection mémoire
  const recent = (db.rate[key] || []).filter((t) => now - t < windowMs);
  const allowed = recent.length < max;
  if (allowed) recent.push(now);
  db.rate[key] = recent;
  return allowed;
}

// anti brute-force : 5 échecs -> email bloqué 15 min (valeurs dans config.json)
function isLocked(db, email) {
  const f = db.fails[email];
  return Boolean(f && f.until > Date.now());
}

function recordFail(db, email) {
  const f = db.fails[email] || { count: 0, until: 0, last: 0 };
  f.count += 1;
  f.last = Date.now();
  if (f.count >= CONFIG.loginMaxFails) {
    f.until = Date.now() + CONFIG.lockoutMin * MINUTE;
    f.count = 0;
  }
  db.fails[email] = f;
}

// session stockée côté serveur : sessionId du chat -> email ; prolongée à chaque message
function startSession(db, sid, email) {
  db.sessions[sid] = { email, exp: Date.now() + CONFIG.sessionTtlMin * MINUTE };
}

function getSession(db, sid) {
  const s = db.sessions[sid];
  if (!s) return null;
  if (s.exp < Date.now() || !db.users[s.email]) { delete db.sessions[sid]; return null; }
  s.exp = Date.now() + CONFIG.sessionTtlMin * MINUTE;
  return s;
}

// ménage : sessions expirées, vieux compteurs, comptes jamais vérifiés (RGPD, 24 h)
function cleanup(db) {
  const now = Date.now();
  for (const sid of Object.keys(db.sessions)) {
    if (db.sessions[sid].exp < now) delete db.sessions[sid];
  }
  for (const key of Object.keys(db.rate)) {
    db.rate[key] = db.rate[key].filter((t) => now - t < HOUR);
    if (!db.rate[key].length) delete db.rate[key];
  }
  for (const email of Object.keys(db.fails)) {
    const f = db.fails[email];
    if (now - f.last > CONFIG.lockoutMin * MINUTE && f.until < now) delete db.fails[email];
  }
  for (const email of Object.keys(db.users)) {
    const u = db.users[email];
    if (!u.verified && now - u.createdAt > CONFIG.unverifiedPurgeHours * HOUR) delete db.users[email];
  }
}
