# Architecture

Next.js (App Router), React, TypeScript, Tailwind CSS, Drizzle et PostgreSQL.

| Dossier | Rôle |
|:---|:---|
| `src/db` | Schéma, connexion (PostgreSQL ou base embarquée) |
| `src/lib` | Dates, montants, périodes, vocabulaire métier. Aucun accès à la base |
| `src/server` | Règles métier, droits, PDF, exports, sauvegarde |
| `src/actions` | Écritures appelées par l'interface : droits, validation, transaction |
| `src/app` | Pages et routes |
| `src/screens`, `src/components` | Interface |
| `claude` | Version artefact : remplace la base, la connexion, les fichiers et la navigation, le reste du code est commun. `store.ts` décrit le format enregistré |
| `src/i18n` | Traductions : le texte français sert de clé |

## Droits

Chaque page appelle `pageCtx(rôles)`, chaque écriture passe par `action(rôles, schéma, …)`, chaque route par `routeCtx(rôles)`. Le serveur retire les données interdites avant l'envoi : le navigateur d'un coach ne reçoit ni solde, ni facture, ni prix.

| | Direction | Coach | Praticien | Adhérent |
|:---|:---:|:---:|:---:|:---:|
| Finances, paramètres, exports financiers | oui | | | |
| Planning | tout | ses séances | ses rendez-vous | ses séances |
| Fiches adhérents | toutes | sans finances | ceux de sa spécialité | la sienne |
| Suivi sportif | oui | oui | | lecture |
| Nutrition ou kiné | oui | | sa spécialité | nutrition, lecture |

Mots de passe hachés avec scrypt, sessions stockées sous forme d'empreinte, tentatives de connexion limitées, mot de passe provisoire à changer à la première connexion.

## Schéma relationnel

```mermaid
erDiagram
  categories ||--o{ members : classe
  members ||--o| users : portail
  members ||--o{ subscriptions : achete
  plans ||--o{ subscriptions : definit
  plans ||--o{ plan_category_prices : tarife
  categories ||--o{ plan_category_prices : ""
  subscriptions ||--o{ subscriptions : "avantages inclus"
  subscriptions ||--o{ freezes : gele
  subscriptions ||--o{ session_ledger : debite
  bookings ||--o{ session_ledger : justifie
  users ||--o{ sessions : anime
  spaces ||--o{ sessions : accueille
  sessions ||--o{ bookings : reunit
  members ||--o{ bookings : reserve
  members ||--o{ booking_requests : demande
  members ||--o{ measurements : mesure
  kpis ||--o{ kpi_results : ""
  members ||--o{ kpi_results : progresse
  members ||--o{ goals : vise
  members ||--o{ member_notes : suivi
  members ||--o{ invoices : doit
  subscriptions ||--o| invoices : facture
  invoices ||--o{ payments : encaisse
  expense_categories ||--o{ expenses : classe
  suppliers ||--o{ expenses : fournit
  recurring_expenses ||--o{ expenses : genere
  financings ||--o{ loan_installments : echelonne
  suppliers ||--o{ investments : fournit
```

S'y ajoutent `settings` (une ligne), `files`, `auth_sessions` et `login_attempts`.

Conventions : montants en entiers, au millième de dinar ; séances en date locale et minutes depuis minuit ; colonne `demo` sur les lignes d'exemple.

## Écrans

- **Accueil** : raccourcis, séances du jour, alertes, chiffres du mois
- **Planning** : jour, semaine, mois ; filtres ; fiche de séance et pointage
- **Adhérents** : liste ou cartes, filtres, export ; fiche (profil, packs, suivi, extras, paiements)
- **Finances** : synthèse, recettes, dépenses, financement, prévisionnel
- **Extras** : nutrition, kinésithérapie, bain de glace
- **Demandes** : créneaux demandés depuis le portail
- **Paramètres** : salle, règles, catégories, offres, espaces, listes, comptes, données
- **Mon compte**
- **Portail adhérent** : accueil, séances, suivi, paiements

## Règles de calcul

- **Séances restantes** = séances du pack − somme de `session_ledger`. Une présence ajoute une ligne, l'annuler la retire : le compteur ne peut pas dériver.
- **Absence non excusée** : décomptée ou non selon l'offre, sinon selon la règle générale au moment de la vente.
- **Gel** : l'échéance recule du nombre de jours gelés. Une reprise anticipée rend les jours non utilisés.
- **Conflit** : même coach, même adhérent, ou espace au-delà de ses séances simultanées. La direction peut passer outre.
- **Chiffre d'affaires** = factures émises non annulées. **Encaissé** = versements reçus.
- **Résultat net** = chiffre d'affaires facturé − dépenses engagées − intérêts d'emprunt.
- **Trésorerie** = versements + financements reçus − dépenses payées − échéances réglées − investissements payés.
- **Prévisionnel** = trésorerie du jour + soldes à venir + renouvellements attendus (prix × taux de renouvellement) − dépenses à régler − charges récurrentes − échéances − investissements prévus. Les impayés déjà en retard sont affichés à part et ne sont pas comptés.
