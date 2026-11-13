// =============================================================================
// storage.js - où sont stockées les données
// On utilise la "static data" du workflow : un objet que n8n sauvegarde tout
// seul à la fin de chaque exécution (seulement si le workflow est publié).
// =============================================================================
function getDb() {
  const staticData = $getWorkflowStaticData('global');

  // Premier lancement : on crée une base vide
  if (!staticData.db) {
    staticData.db = {
      users: {},    // email -> compte (hash du mot de passe, sujets, heure...)
      sessions: {}, // sessionId du chat -> { email, exp }
      rate: {},     // compteurs anti-spam
      fails: {},    // échecs de connexion par email (anti brute-force)
    };
  }
  return staticData.db;
}
