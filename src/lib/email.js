// ---- email: HTML templates (all dynamic values are escaped)
function wrapHtml(title, bodyHtml, footerHtml) {
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:auto;color:#222">' +
    '<h2 style="border-bottom:2px solid #4f46e5;padding-bottom:8px">' + escapeHtml(title) + '</h2>' +
    bodyHtml +
    '<hr style="border:none;border-top:1px solid #ddd;margin:24px 0">' +
    '<p style="font-size:12px;color:#777">' + footerHtml + '</p></div>';
}

function verificationMail(email, code) {
  return {
    to: email,
    subject: CONFIG.appName + ' - ton code de verification',
    html: wrapHtml('Confirme ton email',
      '<p>Ton code de verification est :</p><p style="font-size:28px;letter-spacing:4px"><b>' + escapeHtml(code) + '</b></p>' +
      '<p>Dans le chat, tape : <code>verify ' + escapeHtml(email) + ' ' + escapeHtml(code) + '</code></p>' +
      '<p>Il expire dans ' + CONFIG.verifyTtlMin + ' minutes.</p>',
      'Tu recois ce message parce que quelqu\'un a utilise cette adresse pour s\'inscrire a ' + escapeHtml(CONFIG.appName) +
      '. Si ce n\'est pas toi, ignore cet email : rien ne sera envoye et les donnees seront supprimees automatiquement.'),
  };
}

function newsletterMail(user, picked, unsubscribeUrl, dateLabel) {
  const items = picked.stories.map((s) =>
    '<div style="margin:0 0 18px"><a href="' + escapeHtml(safeUrl(s.link)) + '" style="font-size:16px;font-weight:bold;color:#4f46e5;text-decoration:none">' +
    escapeHtml(s.title) + '</a><br><span style="font-size:13px;color:#555">' + escapeHtml(summaryOf(s)) + '</span>' +
    (s.source ? '<br><span style="font-size:11px;color:#999">' + escapeHtml(s.source) + '</span>' : '') + '</div>').join('');
  const intro = picked.general
    ? '<p>Aucun article recent ne correspond a tes sujets aujourd\'hui, voici donc les gros titres du moment.</p>'
    : '<p>Tes sujets : <i>' + escapeHtml(user.topics.join(', ')) + '</i></p>';
  const unsub = safeUrl(String(unsubscribeUrl || '').trim() + '?token=' + user.unsubToken);
  return {
    to: user.email,
    subject: CONFIG.appName + ' - tes actus du ' + dateLabel,
    html: wrapHtml('Ta newsletter ' + CONFIG.appName, intro + items,
      (picked.ai ? 'Resumes ecrits par une IA a partir des titres : verifie les sources. ' : '') +
      'Tu recois ce message parce que tu es abonne a ' + escapeHtml(CONFIG.appName) + '. ' +
      (unsub ? '<a href="' + escapeHtml(unsub) + '">Se desabonner en un clic</a> ou ' : '') +
      'tape <code>unsubscribe</code> / <code>delete confirm</code> dans le chat.'),
  };
}