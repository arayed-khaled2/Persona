// Nœud "Chat Handler" : reçoit chaque message du chat et renvoie la réponse.
const message = $input.first().json;
const db = getDb();

cleanup(db); // on supprime d'abord les sessions expirées, etc.

// sessionId : identifiant de la fenêtre de chat, donné par n8n (et coupé à 128 caractères)
const sid = String(message.sessionId || '').slice(0, 128);
const text = String(message.chatInput || '').trim();

// handle() (dans commands.js) fait tout le travail et renvoie { output, mail }
return [{ json: handle(db, sid, text) }];
