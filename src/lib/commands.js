// ---- commands.js : tout le chatbot. Chaque message du chat passe par handle().
// Sécurité : une commande n'agit QUE sur le compte de la session du chat. Aucune commande admin.

const HELP = [
  'Salut ! Je suis Persona : je t\'envoie par email une newsletter d\'actualites personnalisee, a l\'heure que tu choisis.',
  '',
  'Pour commencer :',
  '1. register <email> <mot de passe> accepte   (tape "privacy" avant pour voir ce que je stocke)',
  '2. verify <email> <code>                     (code recu par email)',
  '3. topics ia, espace, formule 1              (sujets separes par des virgules)',
  '4. time 08:30 Europe/Paris                   (heure sur 24h + fuseau horaire)',
  '',
  'Autres commandes : login, logout, profile, stories <1-10>, style <comment tu aimes que ce soit ecrit>, sendnow, unsubscribe, resubscribe, export, delete confirm, privacy, help',
  '(les commandes restent en anglais ; "aide" marche aussi)',
].join('\n');

const PRIVACY = [
  'Politique de confidentialite (RGPD) :',
  '- Donnees stockees : ton email, un hash sale de ton mot de passe, tes sujets, l\'heure d\'envoi + fuseau, ton style d\'ecriture (optionnel), les liens des articles deja envoyes.',
  '- IA : seuls tes sujets, ton style et des titres d\'articles publics sont envoyes au fournisseur du modele d\'IA. Jamais ton email ni ton mot de passe.',
  '- Finalite : uniquement t\'envoyer la newsletter demandee. Pas de publicite, pas de partage, pas de profilage.',
  '- Base legale : ton consentement explicite (le mot "accepte" a l\'inscription).',
  '- Tes droits : "export" (acces/portabilite), "unsubscribe" (retirer ton consentement), "delete confirm" (effacement). Chaque email contient un lien de desinscription en un clic.',
  '- Les comptes dont l\'email n\'est jamais verifie sont supprimes automatiquement apres ' + CONFIG.unverifiedPurgeHours + ' heures.',
].join('\n');

// format de réponse : output = texte du chat, mail = email à envoyer (code de vérification) ou null
function reply(output, mail) {
  return { output, mail: mail || null };
}

function handle(db, sid, text) {
  // 1. anti-abus avant tout
  if (!sid || sid.length < 8) return reply('Session invalide.');
  if (!checkRate(db, 'global', CONFIG.globalRateMaxPerMin, 60000)) return reply('Le service est occupe, reessaie dans une minute.');
  if (!checkRate(db, 's:' + sid, CONFIG.rateMaxPerMin, 60000)) return reply('Trop de messages. Attends une minute.');
  if (text.length > CONFIG.maxMessageLength) return reply('Message trop long.');
  if (!text) return reply(HELP);

  // 2. "topics ia, espace" -> name = "topics", args = ["ia,", "espace"]
  const [first, ...args] = text.split(/\s+/);
  const name = first.toLowerCase();

  // 3. commandes publiques
  if (PUBLIC_COMMANDS.has(name)) return PUBLIC_COMMANDS.get(name)(db, sid, args);

  // 4. commandes protégées : l'utilisateur vient TOUJOURS de la session, jamais du message
  if (!PRIVATE_COMMANDS.has(name)) return reply('Je n\'ai pas compris. ' + HELP);
  const session = getSession(db, sid);
  const user = session ? db.users[session.email] : null;
  if (!user) return reply('Tu dois d\'abord te connecter : login <email> <mot de passe>');
  return PRIVATE_COMMANDS.get(name)(db, user, args);
}

// ---- commandes publiques (db, sid, args)

function cmdRegister(db, sid, args) {
  const email = normalizeEmail(args[0]);
  if (!isEmail(email) || args.length < 3) return reply('Usage : register <email> <mot de passe> accepte');
  // consentement RGPD : le dernier mot doit être "accepte"
  if (!/^(agree|accepte)$/i.test(args[args.length - 1])) return reply('Ajoute le mot "accepte" a la fin pour accepter la politique de confidentialite (tape "privacy" pour la lire).');
  const password = args.slice(1, -1).join(' '); // tout ce qui est entre l'email et "accepte"
  const problem = passwordProblem(password);
  if (problem) return reply(problem);
  if (!checkRate(db, 'reg', CONFIG.maxRegistrationsPerHour, 3600000)) return reply('Trop d\'inscriptions en ce moment. Reessaie plus tard.');
  if (!checkRate(db, 'mail:' + email, 3, 3600000)) return reply('Trop d\'emails demandes pour cette adresse. Reessaie dans une heure.');

  let user = db.users[email];
  // un compte déjà vérifié ne peut pas être réinscrit (sinon on pourrait le voler)
  if (user && user.verified) return reply('Cet email ne peut pas etre inscrit. S\'il est a toi, utilise : login <email> <mot de passe>');
  if (!user && Object.keys(db.users).length >= CONFIG.maxUsers) return reply('Les inscriptions sont fermees (capacite atteinte).');
  if (!user) {
    user = {
      email, topics: [], sendTime: null, tz: 'UTC', active: true, maxStories: CONFIG.defaultStories,
      unsubToken: randomToken(), createdAt: Date.now(), seen: [], lastSentDate: null, sendNow: false,
    };
  }
  const code = randomCode();
  Object.assign(user, {
    pwHash: hashPassword(password), verified: false, consentAt: new Date().toISOString(),
    code, codeExp: Date.now() + CONFIG.verifyTtlMin * 60000, codeTries: 0,
  });
  db.users[email] = user;
  // double opt-in : le compte reste inutilisable tant que le code reçu par email n'est pas saisi
  return reply('Presque fini ! Je t\'ai envoye un code a 6 chiffres a ' + email + '. Tape : verify ' + email + ' <code>', verificationMail(email, code));
}

function cmdVerify(db, sid, args) {
  const email = normalizeEmail(args[0]);
  const fail = 'Code invalide ou expire. Refais register pour en recevoir un nouveau.';
  if (!isEmail(email) || !args[1]) return reply('Usage : verify <email> <code>');
  const user = db.users[email];
  // même erreur dans tous les cas : on ne révèle pas si l'email existe
  if (!user || user.verified || !user.code || user.codeExp < Date.now() || user.codeTries >= CONFIG.verifyMaxTries) return reply(fail);
  user.codeTries += 1;
  if (user.code !== args[1]) return reply(fail);
  user.verified = true;
  user.code = null;
  user.codeExp = 0;
  startSession(db, sid, email);
  return reply('Email verifie, tu es connecte. Ensuite : topics ia, espace   puis   time 08:30 Europe/Paris');
}

function cmdLogin(db, sid, args) {
  const email = normalizeEmail(args[0]);
  if (!isEmail(email) || args.length < 2) return reply('Usage : login <email> <mot de passe>');
  if (isLocked(db, email)) return reply('Trop d\'echecs. Reessaie dans ' + CONFIG.lockoutMin + ' minutes.');
  const user = db.users[email];
  // email inconnu : on vérifie quand même contre un faux hash pour garder le même temps de réponse
  const ok = verifyPassword(args.slice(1).join(' '), user ? user.pwHash : DUMMY_HASH) && Boolean(user);
  if (!ok) { recordFail(db, email); return reply('Email ou mot de passe invalide.'); }
  delete db.fails[email];
  if (!user.verified) return reply('Verifie d\'abord ton email (code envoye a l\'inscription), ou refais register pour recevoir un nouveau code.');
  startSession(db, sid, email);
  return reply('Content de te revoir ! Tape "profile" pour voir tes reglages.');
}

function cmdLogout(db, sid) {
  delete db.sessions[sid];
  return reply('Deconnecte.');
}

// ---- commandes protégées (db, user, args)

function cmdProfile(db, user) {
  const missing = [];
  if (!user.topics.length) missing.push('topics (ex. topics ia, espace)');
  if (!user.sendTime) missing.push('time (ex. time 08:30 Europe/Paris)');
  return reply([
    'Email : ' + user.email,
    'Sujets : ' + (user.topics.join(', ') || '-'),
    'Heure d\'envoi : ' + (user.sendTime ? user.sendTime + ' (' + user.tz + ')' : '-'),
    'Articles par newsletter : ' + user.maxStories,
    'Style : ' + (user.style || 'par defaut'),
    'Abonnement : ' + (user.active ? 'actif' : 'en pause (tape resubscribe)'),
    missing.length ? 'Reste a regler : ' + missing.join(' et ') : 'Tout est pret !',
  ].join('\n'));
}

function cmdTopics(db, user, args) {
  const topics = args.join(' ').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
  if (!topics.length) return reply('Usage : topics ia, espace, formule 1   (actuel : ' + (user.topics.join(', ') || 'aucun') + ')');
  if (topics.length > CONFIG.maxTopics) return reply('Maximum ' + CONFIG.maxTopics + ' sujets.');
  const invalid = topics.find((t) => !validTopic(t));
  if (invalid) return reply('Sujet invalide "' + invalid.slice(0, 30) + '" : 2 a 29 caracteres, lettres/chiffres/espaces uniquement.');
  user.topics = [...new Set(topics)]; // Set = sans doublons
  return reply('Sujets enregistres : ' + user.topics.join(', '));
}

function cmdTime(db, user, args) {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(args[0] || ''); // 00:00 à 23:59
  if (!match) return reply('Usage : time 08:30 Europe/Paris   (format 24h ; le fuseau est optionnel)');
  const tz = args[1] || user.tz || 'UTC';
  if (!validTimezone(tz)) return reply('Fuseau horaire inconnu "' + tz.slice(0, 40) + '". Exemples : Europe/Paris, America/New_York, UTC');
  user.sendTime = match[1].padStart(2, '0') + ':' + match[2];
  user.tz = tz;
  user.lastSentDate = null; // nouvelle heure : peut repartir aujourd'hui
  return reply('C\'est note : ta newsletter arrivera vers ' + user.sendTime + ' (' + tz + ').');
}

function cmdStories(db, user, args) {
  const n = Number(args[0]);
  if (!Number.isInteger(n) || n < 1 || n > CONFIG.maxStories) return reply('Usage : stories <1-' + CONFIG.maxStories + '>');
  user.maxStories = n;
  return reply('OK, jusqu\'a ' + n + ' articles par newsletter.');
}

function cmdStyle(db, user, args) {
  const style = args.join(' ').trim();
  if (!style) return reply('Usage : style court et drole   |   style reset   (actuel : ' + (user.style || 'par defaut') + ')');
  if (style.toLowerCase() === 'reset') { user.style = ''; return reply('Style remis par defaut.'); }
  // envoyé à l'IA : filtré strictement (voir validStyle)
  if (!validStyle(style)) return reply('Style : 3 a 120 caracteres, lettres/chiffres et ponctuation simple uniquement.');
  user.style = style;
  return reply('C\'est note, l\'IA ecrira tes resumes comme ceci : ' + style);
}

function cmdSendNow(db, user) {
  if (!user.topics.length) return reply('Regle d\'abord tes sujets : topics ia, espace');
  if (!checkRate(db, 'now:' + user.email, 3, 3600000)) return reply('Limite atteinte : 3 envois de test par heure.');
  Object.assign(user, { sendNow: true, active: true, attempts: 0 });
  return reply('C\'est en file ! Ta newsletter part au prochain passage du planificateur (environ 1 minute).');
}

function cmdUnsubscribe(db, user) { // RGPD : retrait du consentement
  user.active = false;
  return reply('Tu es desabonne : plus de newsletter. Tape "resubscribe" pour reprendre, ou "delete confirm" pour effacer tes donnees.');
}

function cmdResubscribe(db, user) {
  user.active = true;
  return reply('Content de te revoir, la newsletter est de nouveau active.');
}

// RGPD : droit d'accès. Jamais de secret (hash, code, jeton de désinscription).
function cmdExport(db, user) {
  const data = {
    email: user.email, topics: user.topics, sendTime: user.sendTime, timeZone: user.tz,
    storiesPerNewsletter: user.maxStories, style: user.style || '', subscriptionActive: user.active,
    consentGivenAt: user.consentAt, accountCreatedAt: new Date(user.createdAt).toISOString(),
    storiesAlreadySent: (user.seen || []).length,
  };
  return reply('Tes donnees :\n' + JSON.stringify(data, null, 2));
}

// RGPD : droit à l'effacement (compte + toutes ses sessions + compteur d'échecs)
function cmdDelete(db, user, args) {
  if ((args[0] || '').toLowerCase() !== 'confirm') return reply('Cela efface definitivement ton compte et tes donnees. Tape "delete confirm" pour continuer.');
  const email = user.email;
  delete db.users[email];
  for (const sid of Object.keys(db.sessions)) {
    if (db.sessions[sid].email === email) delete db.sessions[sid];
  }
  delete db.fails[email];
  return reply('Fait : ton compte et toutes tes donnees sont supprimes. Au revoir !');
}

// ---- tables des commandes. Une Map et pas un objet {} : taper "constructor"
// ou "__proto__" ne doit pas trouver une propriété interne de JavaScript.
const showHelp = () => reply(HELP);
const PUBLIC_COMMANDS = new Map([
  ['help', showHelp], ['aide', showHelp], ['hi', showHelp], ['hello', showHelp],
  ['salut', showHelp], ['bonjour', showHelp], ['start', showHelp], ['newsletter', showHelp],
  ['privacy', () => reply(PRIVACY)],
  ['register', cmdRegister], ['verify', cmdVerify], ['login', cmdLogin], ['logout', cmdLogout],
]);
const PRIVATE_COMMANDS = new Map([
  ['profile', cmdProfile], ['topics', cmdTopics], ['time', cmdTime], ['stories', cmdStories],
  ['style', cmdStyle], ['sendnow', cmdSendNow], ['unsubscribe', cmdUnsubscribe],
  ['resubscribe', cmdResubscribe], ['export', cmdExport], ['delete', cmdDelete],
]);
