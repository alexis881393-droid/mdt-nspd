# MDT — version site web (Vercel + Supabase)

Portage du MDT FiveM `lxo_mdt` en site internet. Les fonctions du MDT sont conservées : accueil (most wanted, disparus, événements, bloc-note, sanctions), calendrier, citoyens (fiche, signalements, casier), annuaire, pôles, documents officiels (images et PDF), tickets, rapports et dossiers d’arrestation, plaintes, dépositions, auditions, bracelets, mandats (approbation et avis de recherche automatique), dossiers médicaux, enquêtes, rapports d’opération et d’incident, registres, dossiers photos avec tags, calculateur de peines, code pénal modifiable, sanctions et convocations, génération A4 officielle.

## Ce qui remplace le jeu

| En jeu (FiveM) | Sur le site |
|---|---|
| Joueur ESX + job | Compte (e-mail + mot de passe, Supabase Auth) avec un **service** et un **grade** |
| Permissions de la tablette lxo_police / lxo_government | **Administration → Grades & permissions** |
| Divisions lxo_police | **Administration → Pôles** |
| Entreprises externes (avocats…) | Grade de rôle « Externe » avec les permissions *Externe : …* |
| Photos sur webhook Discord | **Supabase Storage** (bucket privé `mdt-files`, liens signés) |
| Impression en item (lxo_imprimante) | **Générer** (liseuse A4), puis **Imprimer / PDF** depuis le navigateur |
| Notifications en jeu | Notifications dans le site (vérifiées toutes les 30 s) |
| Plaques LAPI de lxo_police | Plaques signalées gérées dans *Véhicules en infraction* |
| Recensement depuis un personnage ESX | Saisie directe du citoyen (nom, prénom, date de naissance…) |

Quelques fonctions dépendent du jeu et n’ont pas d’équivalent sur le site : la prise de service, la position GPS et la plaque du véhicule proche, le prélèvement automatique d’amende (lxo_police), et la liste en direct des bracelets posés en jeu.

## Installation

### 1. Supabase
1. Créez un projet sur https://supabase.com.
2. Ouvrez **SQL Editor**, collez le contenu de `supabase/schema.sql`, puis cliquez **Run**. Le script crée les tables, le bucket de stockage, les services, les grades et le code pénal de départ.
3. Ouvrez **Authentication → Sign In / Providers**. Désactivez **Allow new users to sign up** : seuls les administrateurs du MDT créent les comptes.
4. Ouvrez **Authentication → Users → Add user** et créez votre compte (e-mail + mot de passe, cochez *Auto Confirm User*).
5. Notez ces valeurs :
   - **Project Settings → API Keys** : `Project URL`, la clé publique (`anon` ou `sb_publishable_…`) et la clé secrète (`service_role` ou `sb_secret_…`).
   - **Connect → Transaction pooler** (port 6543) : la chaîne de connexion. Remplacez `[YOUR-PASSWORD]` par le mot de passe de la base.

### 2. Vercel
1. Importez le dépôt GitHub dans Vercel (*Add New → Project*). Gardez le framework **Other** et ne changez rien au build.
2. Dans **Settings → Environment Variables**, ajoutez les variables suivantes (voir `.env.example`) :

| Variable | Valeur |
|---|---|
| `SUPABASE_URL` | Project URL |
| `SUPABASE_ANON_KEY` | clé `anon` |
| `SUPABASE_SERVICE_ROLE_KEY` | clé `service_role` (secrète) |
| `SUPABASE_DB_URL` | chaîne du Transaction pooler, avec le mot de passe |
| `MDT_ADMIN_EMAILS` | votre e-mail (premier administrateur) |
| `MDT_TIMEZONE` | facultatif, `Europe/Paris` par défaut |

3. Cliquez **Deploy**. Si vous ajoutez les variables après le premier déploiement, faites **Redeploy**.

### 3. Premier lancement
1. Ouvrez le site et connectez-vous avec le compte créé dans Supabase. Comme son e-mail figure dans `MDT_ADMIN_EMAILS`, il devient automatiquement administrateur avec le grade de police le plus élevé.
2. Dans **Administration**, renseignez votre nom et votre matricule, puis créez les comptes des autres membres (police, EMS, DOJ, ARE, avocats) en choisissant leur service et leur grade.

## Sécurité
- La clé `service_role` et le mot de passe de la base restent sur le serveur Vercel ; ne les mettez jamais dans le dossier `public/`.
- Les tables ont la RLS activée sans politique : l’API publique Supabase ne peut ni les lire ni les écrire. Seule la fonction `api/call.js` y accède, et elle contrôle les droits sur chaque action, comme le serveur Lua d’origine.
- Les fichiers sont dans un bucket privé ; ils ne s’affichent que par des liens signés temporaires.

## Structure
```
api/call.js            point d’entrée unique de l’API (fonction Vercel)
lib/                   serveur : config, base de données, Supabase, droits
lib/handlers/          actions (port des fichiers server/*.lua)
public/                site (HTML, CSS, JS de l’interface du MDT)
supabase/schema.sql    tables, bucket, données de départ
```

## Développement local
```
npm install
npx vercel dev
```
Créez un fichier `.env.local` avec les mêmes variables que sur Vercel.
