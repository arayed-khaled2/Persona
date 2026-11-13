# Sécurité

## Menaces et protections

| Menace | Protection |
|---|---|
| Lire ou modifier les données d'un autre utilisateur | Toutes les commandes sauf `help`, `privacy`, `register`, `verify`, `login` exigent une session stockée côté serveur et liée au `sessionId` du chat. Une commande n'agit que sur le compte de sa propre session : il est impossible de désigner un autre utilisateur. (test : « another chat session cannot read or erase... ») |
| **Abus de droits admin** | Il n'existe aucune commande, aucun rôle ni aucune fonction cachée d'administration dans le chat : il n'y a rien à usurper. Les opérateurs travaillent dans n8n, protégé par sa propre connexion. Toute future fonction doit passer par la même vérification `user` dans `commands.js`. |
| Vol de mot de passe | scrypt + sel aléatoire, comparaison à temps constant, mot de passe jamais stocké. Un email inconnu prend le même temps qu'un mauvais mot de passe (faux hash `DUMMY_HASH`). |
| Brute force | 5 échecs de connexion → blocage de 15 min pour cet email ; 20 messages/min par session ; 600 messages/min au total. |
| Énumération des comptes | Même message d'erreur pour un email inconnu et un mauvais mot de passe. Réinscrire un email déjà vérifié indique seulement « ne peut pas être inscrit » (compromis accepté pour l'ergonomie). |
| Inscrire l'email de quelqu'un d'autre / utiliser le bot pour spammer | Double opt-in (code à 6 chiffres, valable 30 min, 5 essais), max 3 emails/heure par adresse, 30 inscriptions/heure, 500 comptes max. Comptes non vérifiés supprimés après 24 h. |
| Injection (HTML dans les emails, XSS) | Tout ce qui arrive dans un email est échappé (`escapeHtml`) ; seuls les liens `http(s)` sont acceptés (`safeUrl`) ; sujets limités aux lettres, chiffres et quelques symboles ; messages limités à 400 caractères. |
| Noms de commandes piégés (`constructor`, `__proto__`) | Les commandes sont rangées dans des `Map` et pas dans des objets : un nom spécial de JavaScript ne déclenche rien et reçoit « Je n'ai pas compris ». |
| Deviner un lien de désinscription | Jeton aléatoire de 192 bits, webhook limité à 60 requêtes/min, aucune information donnée sur un jeton invalide. |
| Contenu malveillant dans les flux | Titres et résumés échappés, liens vérifiés ; les flux viennent d'une liste fixe (l'utilisateur ne peut pas donner d'URL : pas de SSRF). Les sujets sont encodés dans l'URL de recherche. |
| Fuite d'identifiants dans le repo | Le JSON du workflow ne contient **aucun identifiant** (ils sont choisis dans n8n). `.gitignore` exclut `.env`. Vérifier le JSON exporté avant de le partager : `grep -i -E "password\|key\|token" workflows/persona.json`. |
| **Injection de prompt** (un titre dit « ignore tes instructions... ») | Les articles sont envoyés au modèle comme des *données* JSON ; le prompt système lui interdit de leur obéir ; le modèle ne peut répondre qu'avec des numéros d'articles et des résumés courts ; les liens viennent toujours de nos données ; les résumés sont nettoyés et échappés. Pire cas : un résumé bizarre, jamais une fuite, un faux lien ou une action. (tests : « AI answer is used, validated and escaped », « prompt: untrusted articles... ») |
| Abus du `style` | 3 à 120 caractères, lettres/chiffres/ponctuation simple, placé sous les règles dans le prompt. |
| Données personnelles envoyées au fournisseur d'IA | Seulement les sujets, le style et des titres publics. Jamais d'email, de jeton ni de hash (testé). |
| Panne de l'IA / abus de coût | Repli sur le classement par mots-clés ; un appel par newsletter, max 3 tentatives/jour/utilisateur, 500 comptes max, `sendnow` limité à 3/heure. |
| Double envoi | Verrou `inFlight` (5 min), max 3 tentatives par jour, envoi enregistré seulement après confirmation du nœud SMTP. |

## Tests de sécurité manuels

1. Ouvrir le chat dans deux onglets (deux sessions). Dans l'onglet B (non connecté), essayer `profile`, `export`, `delete confirm`, `topics x` : tous répondent « Tu dois d'abord te connecter ».
2. Dans l'onglet B : `register <email d'alice> Hacker123 accepte` → « Cet email ne peut pas etre inscrit ».
3. `login <email> mauvaismdp` ×5 → message de blocage, même avec le bon mot de passe ensuite (15 min).
4. `topics ia, <script>alert(1)</script>` → refusé. Un message de 500 caractères → « Message trop long ».
5. Envoyer 25 messages en une minute → « Trop de messages ».
6. Ouvrir `.../webhook/persona-unsubscribe?token=abc` → « invalide », rien ne change.
7. Taper `constructor` ou `__proto__` → « Je n'ai pas compris ».

## Risques restants

- Les mots de passe passent par la fenêtre de chat : déployer en HTTPS.
- Les messages du chat (donc les mots de passe tapés) sont visibles dans l'onglet *Executions* de n8n tant que l'enregistrement des exécutions réussies est activé : le désactiver en production (*Workflow settings*).
- Stockage en « static data » : écritures concurrentes possibles, voir le README. Utiliser une vraie base de données en production.
- Le blocage permet à un attaquant de bloquer un email connu pendant 15 minutes (compromis disponibilité / confidentialité).
