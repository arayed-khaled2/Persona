# RGPD

Le client est basé aux États-Unis mais pourrait s'ouvrir à l'Europe : le prototype respecte les bases du RGPD dès le départ.

| Principe RGPD | Ce que fait Persona | Où |
|---|---|---|
| Licéité / **consentement** | L'inscription exige le mot explicite `accepte` ; la date du consentement est enregistrée. | `commands.js` (`cmdRegister`) |
| **Transparence** | La commande `privacy` liste ce qui est stocké, pourquoi, et les droits de l'utilisateur. | `commands.js` |
| **Minimisation des données** | Uniquement : email, hash salé du mot de passe, sujets, heure d'envoi + fuseau, liens déjà envoyés. Pas de nom, pas de pixel de suivi, pas d'adresse IP. | `commands.js` |
| **Sous-traitant (IA)** | Seuls les sujets, le style (optionnel) et des titres publics sont envoyés au fournisseur d'IA ; jamais l'email ni le mot de passe. Choisir un fournisseur avec un DPA / hébergement dans l'UE, ou un modèle local (Ollama) pour aucun transfert. `privacy` l'indique. | `ai.js` |
| **Limitation des finalités** | Les données servent uniquement à préparer et envoyer la newsletter demandée. Pas de publicité, pas de revente. | - |
| **Accès / portabilité** | `export` renvoie les données de l'utilisateur (sans les secrets). | `commands.js` (`cmdExport`) |
| **Effacement** | `delete confirm` supprime immédiatement le compte, ses sessions et ses compteurs d'échecs. | `commands.js` (`cmdDelete`) |
| **Retrait du consentement** | `unsubscribe` dans le chat, ou le lien en un clic dans chaque email (webhook avec un jeton aléatoire de 192 bits). | `unsubscribe.js` |
| **Limitation de la conservation** | Les comptes dont l'email n'est jamais vérifié sont supprimés après 24 h. La mémoire des articles envoyés est limitée à 200 liens. | `security.js` (`cleanup`) |
| **Intégrité / confidentialité** | Mots de passe hachés avec scrypt, authentification par session, limites de débit : voir `SECURITY.md`. | - |
| Preuve que l'email appartient à l'utilisateur | Double opt-in : personne ne peut abonner une adresse qui ne lui appartient pas (ce qui empêche aussi d'utiliser le bot pour spammer). | `register` + `verify` |

## Tests manuels

1. `privacy` affiche la politique. `register a@b.com Passw0rd1` (sans `accepte`) est refusé.
2. Après `register ... accepte`, l'email avec le code arrive ; aucune newsletter n'est envoyée avant `verify`.
3. `export` affiche tes données, sans hash de mot de passe ni jeton.
4. Cliquer sur le lien de désinscription d'une newsletter → la page indique « desabonne » ; `profile` affiche « en pause » ; plus aucun envoi.
5. `delete confirm` → un `login` avec les mêmes identifiants échoue (compte supprimé).

## Ce qui n'est PAS encore couvert (à voir avec le client avant un lancement en Europe)

- Un contrat de sous-traitance (DPA) signé avec le fournisseur SMTP, l'hébergeur et le fournisseur d'IA.
- La localisation des données (garder n8n dans l'UE si des utilisateurs européens sont prévus) et une politique de conservation pour les comptes inactifs.
- Un registre des traitements écrit (article 30) et un contact nommé pour les demandes sur les données.
- Les sauvegardes : les données effacées restent dans les sauvegardes de la base n8n jusqu'à leur rotation.
- Ce document est une checklist technique de prototype, **pas un avis juridique**.
