// Nœud "Unsubscribe" : lien de désinscription en un clic présent dans chaque email.
// Le lien contient ?token=<48 caractères hexadécimaux>, un secret propre à chaque utilisateur.
const db = getDb();
const query = $input.first().json.query || {};
const token = String(query.token || '').slice(0, 100);

let message = 'Trop de requetes.';

// Maximum 60 clics par minute : impossible de tester des jetons au hasard en masse
if (checkRate(db, 'unsub', 60, 60000)) {
  let user = null;

  // On ne cherche dans la base que si le jeton a le bon format
  if (/^[a-f0-9]{48}$/.test(token)) {
    user = Object.values(db.users).find((u) => u.unsubToken === token);
  }

  if (user) {
    user.active = false;
    message = 'Tu es desabonne. Plus aucune newsletter ne sera envoyee. Tu peux reprendre ou effacer tes donnees a tout moment depuis le chat.';
  } else {
    // Même message pour un jeton faux ou mal formé : on ne donne aucune info
    message = 'Ce lien de desabonnement est invalide.';
  }
}

const html = '<!doctype html><html lang="fr"><meta charset="utf-8">'
  + '<body style="font-family:Arial;max-width:520px;margin:60px auto">'
  + '<h2>Persona</h2><p>' + escapeHtml(message) + '</p></body>';

return [{ json: { html } }];
