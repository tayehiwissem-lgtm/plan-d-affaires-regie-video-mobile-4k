# Power M Elite

Application de gestion de la salle : adhérents, planning, packs, nutrition, kinésithérapie, bain de glace et finances. Pensée pour le téléphone, installable comme une application (PWA), en mode sombre ou clair.

![Accueil, planning, pointage et finances sur téléphone](docs/captures/mobile.png)

## Essayer

Node.js 22 ou plus récent suffit. Sans configuration, les données sont enregistrées dans une base PostgreSQL embarquée (`./data`).

```bash
npm install
npm run db:demo     # crée la base avec des données d'exemple
npm run build && npm start
```

Ouvrez <http://localhost:3000>. Comptes d'exemple, mot de passe `demo-elite` :

| Profil | Email | Accès |
|:---|:---|:---|
| Direction | `malek@demo.tn` | Tout |
| Coach | `coach@demo.tn`, `coach2@demo.tn` | Ses séances, pointage, suivi sportif. Aucune donnée financière |
| Kiné | `kine@demo.tn` | Ses rendez-vous et les adhérents ayant cette option |
| Nutritionniste | `nutrition@demo.tn` | Ses rendez-vous et les adhérents ayant cette option |
| Adhérent | `adherent@demo.tn` | Son planning, son pack, ses factures, ses demandes |

Un bandeau jaune signale les données d'exemple. **N'ouvrez pas cette version au public** : ces mots de passe sont connus.

## Passer en réel

Deux possibilités :

- depuis la démonstration : **Paramètres, Données, Supprimer la démonstration**. Les exemples disparaissent, vos catégories, offres et réglages restent ;
- sur une base vide :

```bash
ADMIN_EMAIL=vous@exemple.tn ADMIN_PASSWORD='un-mot-de-passe-long' npm run db:prod
```

Complétez ensuite **Paramètres** : adresse, matricule fiscal, prix, horaires, comptes de l'équipe.

## Héberger

Servez toujours l'application en HTTPS : l'installation sur téléphone l'exige.

**Serveur avec Docker.** Créez un fichier `.env` contenant `POSTGRES_PASSWORD=…`, puis :

```bash
docker compose up -d --build
docker compose exec -e ADMIN_EMAIL=… -e ADMIN_PASSWORD=… app npm run db:prod
```

L'application écoute sur `127.0.0.1:3000`. Placez devant un proxy HTTPS (Caddy, Nginx) qui transmet `X-Forwarded-Proto` et `X-Forwarded-For`.

**Vercel et Supabase.** Dossier racine du projet : `power-m-elite`. Variables : `DATABASE_URL` (chaîne « Transaction pooler ») et `DATABASE_SSL=require`. Lancez `npm run db:migrate` puis `npm run db:prod` depuis votre ordinateur avec les mêmes variables. À savoir :

- désactivez la **Data API** de Supabase. L'application ne s'en sert pas, et elle exposerait les tables sans passer par les droits de l'application ;
- le certificat de Supabase se télécharge depuis son tableau de bord ; indiquez-le avec `NODE_EXTRA_CA_CERTS` si la connexion TLS est refusée ;
- la base embarquée ne fonctionne pas sur Vercel (disque temporaire), et Vercel limite les envois à 4,5 Mo : une grosse sauvegarde se restaure depuis un serveur ou votre ordinateur.

## Variables

| Variable | Rôle |
|:---|:---|
| `DATABASE_URL` | PostgreSQL. Vide : base embarquée |
| `DATABASE_SSL` | `require` pour une base hébergée |
| `PGLITE_DIR` | Dossier de la base embarquée |
| `ANTHROPIC_API_KEY` | Facultative. Active la lecture automatique des justificatifs, qui sont alors envoyés à l'API d'Anthropic |

## Sauvegarder

**Paramètres, Données, Télécharger la sauvegarde** produit un fichier unique avec toutes les données et tous les documents. Il se restaure depuis le même écran. Il contient des informations personnelles et de santé : rangez-le en lieu sûr.

## Développer

```bash
npm run dev         # serveur de développement
npm run typecheck
npm test            # règles métier, sur une base en mémoire
npm run build && npm run e2e   # parcours complets dans un navigateur
npm run db:generate # après une modification de src/db/schema.ts
```

`npm run e2e` demande Playwright (`npm i -D playwright && npx playwright install chromium`). Architecture, schéma et formules : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Version Claude

La même application tourne aussi dans un artefact Claude, sans serveur : la base s'exécute dans la page et chaque écriture est enregistrée dans le stockage de l'artefact, commun au téléphone et à l'ordinateur.

```
npm run build:claude   # produit dist-claude/
npm run e2e:claude     # parcours complet sur une imitation du stockage de Claude
```

Différences : une seule personne connectée, la direction, sans accès séparés pour les coachs, praticiens et adhérents ; pas de lien public vers les factures ; 100 Mo de données au plus.

## Limites connues

- L'interface est en français. Les traductions anglaise et arabe sont amorcées dans `src/i18n`, mais désactivées tant qu'elles ne sont pas complètes.
- Les PDF utilisent un alphabet latin : un nom saisi en arabe n'y apparaît pas correctement.
- Le résultat net ne compte pas l'amortissement des investissements. Il ne remplace pas la comptabilité officielle.
- Les alertes s'affichent dans l'application. Les relances WhatsApp et email s'ouvrent pré-remplies, l'envoi reste manuel.
- `npm audit` signale `unzipper` et `uuid`, deux dépendances d'`exceljs`. L'application écrit des fichiers Excel et n'en lit jamais : le code visé par ces alertes n'est pas appelé. La correction proposée par npm revient à une version très ancienne d'`exceljs`.
