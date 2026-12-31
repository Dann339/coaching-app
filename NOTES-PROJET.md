# CoachPlan / « Coaching » — notes du projet

> **Pour Claude, dans une nouvelle conversation :** lis ce fichier en entier avant de toucher au code.
> Il résume l'app, les choix déjà faits et les pièges connus. Dernière mise à jour : 31 décembre 2026.

## Qui et quoi

- **Propriétaire :** Dann, coach en gym au Québec. Il parle français (parfois anglais), ne code presque pas,
  travaille dans VS Code avec l'extension Claude. Lui répondre **en français**, simplement, sans jargon.
- **L'app :** plateforme de coaching privée (comme Hexfit, en plus simple) : clients, bibliothèque d'exercices,
  programmes, séances notées par le client, progrès, plans nutritionnels, recettes, PDF du plan.
- **Nom sous l'icône :** « Coaching » (provisoire). Le menu affiche encore « CoachPlan » ; Dann veut changer
  les deux quand il aura choisi son nom final.

## Où vit l'app

| Endroit | Rôle |
|---|---|
| `C:\Users\dacosta\Documents\coaching-app` | Le code, sur son ordi |
| GitHub `Dann339/coaching-app` (branche `main`) | Sauvegarde du code |
| Cloudflare (Workers, fichiers statiques) | Met l'app en ligne à chaque `git push` : https://coaching-app.dacostacalderon.workers.dev |
| Supabase `https://gjklwefaldmhbgmpqkgk.supabase.co` | Données, connexion du coach, photos |

**Publier :** Dann lance lui-même, dans le terminal de VS Code :
```
git add -A
git commit -m "message"
git push
```
Toujours donner `git commit -m "…"` (une fois, un commit sans message a été annulé et rien n'est parti).
Cloudflare sert les pages **sans** `.html` (ex. `/connexion`) : en tenir compte dans les tests d'URL.

## Règles à respecter

- **Ne jamais écraser `supabase.sql`** : la copie de Dann contient son courriel modifié à la main.
  Pour un changement de base, créer un nouveau petit fichier SQL (comme `supabase-photos.sql`, `supabase-biceps.sql`)
  et lui dire de le coller dans Supabase › SQL Editor.
- Seule la clé **publishable** Supabase va dans le code (`js/config.js`, elle peut être publique).
  Jamais de clé secrète ou `service_role`.
- Le courriel de Dann est privé : ne pas l'écrire dans le code ni l'envoyer à un service externe.
- Avant de modifier un fichier sur son ordi, relire la version de l'ordi (il peut l'avoir changée).

## Technique

- HTML, CSS et JavaScript simples, **sans build**, sans framework. Une page `.html` par écran, en français,
  pensée d'abord pour le téléphone. Commentaires du code en français.
- Fichiers partagés :
  - `js/config.js` : adresse et clé publishable Supabase.
  - `js/traductions.js` puis `js/langue.js` : langues (voir plus bas). Chargés avant `stockage.js`.
  - `js/stockage.js` : charge tout dans un objet `db` en mémoire, expose `Donnees.pret` (promesse).
    Chaque page fait `Donnees.pret.then(() => { … })`. `enregistrer()` → `Donnees.synchroniser()` compare
    avec une copie et n'envoie que ce qui a changé. Gère la redirection vers `connexion.html` (regex
    `/\/connexion(\.html)?$/` à cause des URL sans `.html`).
  - `js/commun.js` : menu (`afficherMenu`), mode client (`CODE_CLIENT`, `enModeClient()`, `clientDuLien()`),
    aides : `cibleTexte`, `serieTexte`, `tempsMax`, `estEnTemps`, `etiquettesExercices`, `classesSuperset`,
    `titreSuperset`, `MACROS`, `quantiteReelle` (g, g/lb, g/kg → grammes), `message()` (petit toast), `dateLisible`, `nombre`.
  - `js/donnees-depart.js` : ~250 exercices de départ (certains ont `secondaires: ["Biceps"]`).
  - `css/style.css` : un seul fichier ; des blocs datés ont été ajoutés à la fin au fil du temps.
- supabase-js 2.45.4 chargé depuis jsdelivr. SheetJS 0.18.5 (Excel) chargé seulement à l'export.

### File d'attente (réseau faible)

- `js/stockage.js` : chaque changement reste dans `enAttente` jusqu'à la confirmation de Supabase et est renvoyé tout seul.
  Les **séances** sont aussi gardées dans `localStorage` (`coachplan-a-envoyer-<code ou coach>`) et envoyées à la prochaine ouverture.
  Pas les programmes ni les plans (une vieille copie pourrait écraser un changement du coach) : là, la page avertit avant de fermer.
- Avant de changer de page après un ajout (ex. nouveau client), attendre `await Donnees.toutEnvoye()`.
- Tout ce qui vient du client (séances, commentaires) passe par `txt()` avant l'affichage.

### Données Supabase

- Tables avec une colonne `data` (jsonb) : `clients` (+ colonne générée `code`), `exercices`, `programmes`,
  `seances`, `recettes`, `plans_nutrition` (+ `client_id` généré), `reglages`.
- Sécurité (RLS) : fonction `est_coach()` basée sur la table `coachs`. Seul le coach lit et écrit tout.
- **Lien du client** `…?code=XXXX` (sans mot de passe) : passe par des fonctions SECURITY DEFINER
  `client_donnees`, `client_enregistrer` (seances et programmes seulement), `client_supprimer` (seances seulement).
- Photos d'exercices : bucket Storage `photos` (redimensionnées à 1200 px avant l'envoi).

### Forme des données (dans `data`)

- Programme : `{clientId, nom, entrainements:[{id, nom, exercices:[{exerciceId, series, reps, tempo, rir, repos, consignes, mode:"temps"?, superset:true?}]}]}`.
  `superset: true` = lié à l'exercice du dessus (étiquettes 1A/1B, « Superset »/« Triset »).
- Séance : `{clientId, date, entrainement, exercices:[{exerciceId, mode, series:[{poids, reps | temps}], commentaire}], cardio:[{activite, minutes}], notes}`.
- Plan nutritionnel : `{clientId, nom, debut, semaines, poids (lb), objectifs:{proteines|lipides|glucides|fibres:{valeur, unite:"g"|"g/lb"|"g/kg"}, calories:{valeur, unite:"kcal"}}, notes, recettes:[ids], jours:[{id, nom, objectifs, notes}]?}`.
  `jours` = journées supplémentaires (ex. « Rest day »), mêmes `objectifs` que le plan ; absent dans les anciens plans (lire avec `joursDuPlan(plan)`).

## Écrans

- `index.html` clients · `exercices.html` bibliothèque (photos début/fin, muscles secondaires) ·
  `programme.html` constructeur (Séries/Reps/Tempo/RIR/Repos, reps ou temps, copier/coller les paramètres, supersets) ·
  `seance.html` séance (voir plus bas) · `progression.html` volume par semaine, « Semaine par groupe musculaire »
  (les muscles secondaires comptent aussi), records, export Excel · `nutrition.html` plans · `recettes.html` ·
  `client.html` page du client (Mon plan, et `&vue=nutrition`) · `plan-pdf.html` PDF par l'impression du navigateur ·
  `connexion.html`.
- Menu du client (téléphone) : Mon plan / Séance / Mon progrès / Nutrition, + bouton langue en haut à droite.

### Page Séance (la plus utilisée par les clients)

- Brouillon `brouillon` sauvegardé dans `localStorage` (`coachplan-seance-en-cours-<clientId>`) à chaque saisie :
  après un rechargement ou un retour par accident, un bandeau propose de continuer. Effacé après enregistrement
  (oublié après 3 jours).
- Carte compacte : colonnes Série | Avant | Poids | Reps | ✓. Options rares sous « Plus ». « Mesurer en » caché pour le client (hors de « Plus » pour le coach).
- Crochet ✓ par série (remplit avec la dernière fois si vide), « Comme la dernière fois », barre « Exercice 2 sur 5 »,
  compteur par exercice.
- Minuterie de repos : part au crochet, lit le repos du programme (« 90 s », « 1 min 30 », « 2-3 min », « 1:30 »),
  1 min 30 par défaut, pas de pause au milieu d'un superset, bip à la fin.
  Sons : fin d'une série en temps = un seul son doux qui descend (`sonFinSerie`) ; fin du repos = 3 petits bips (3, 2, 1) puis un
  long (`prevoirDecompte`, annulé par `annulerDecompte` si on passe ou change le repos). Audibles, mais jamais irritants. Garde l'écran allumé (Wake Lock) pendant le repos.

- Série en temps (`mode:"temps"`) : bouton « ▶ Démarrer la série », compte à rebours, puis temps noté, série cochée et repos
  automatiques. « Arrêter maintenant » note le temps réel. `minuterie.type` = "effort" ou "repos". Une plage « 30-45 » compte 45 s.
- « Mesurer en » (coach seulement) est visible sous les séries ; « Appliquer ces changements » l'envoie aussi au programme.

### Nutrition

- Journées supplémentaires (« Rest day ») dans le même plan : bouton sous les objectifs, puces −5 à −20 % (baisse prise sur les
  glucides), nom et note libres. Affichées dans Nutrition du client, la liste des plans et le PDF.
- Choix rapides en g/kg (calculés avec le poids en lb) : protéines 0,8–2,2 ; glucides 3/5/7/10 ; lipides 0,5/0,7/1,0.
  Boutons « = total des macros » (calories) et « Reste des kcal » (glucides).
- Références déjà données à Dann : Morton 2018 (plateau ~1,6 g/kg, jusqu'à 2,2), Tagawa (protéines, pas glucides :
  masse maigre 2020/21, force ~1,5 g/kg en 2022), position ACSM/AND/DC pour les glucides (3–5, 5–7, 6–10, 8–12 g/kg),
  Henselmans 2022 et 2026 (glucides et musculation), Whittaker & Wu 2021 (gras bas → testostérone),
  Helms 2014 / Phillips (protéines en déficit).

### Langues (FR / EN / ES)

- Seulement sur les pages ouvertes avec `?code=` (le client). Les pages du coach restent en français.
- Choix gardé dans `localStorage` (`coachplan-langue`). `langue.js` traduit le texte affiché à la volée
  (MutationObserver) à partir de `traductions.js` : liste `[français, anglais, espagnol]` + `MODELES` (regex pour
  les textes avec nombres ou noms). `confirm()` / `alert()` aussi traduits. Un nouveau texte affiché au client
  **doit être ajouté à `traductions.js`**, sinon il reste en français.
- Ce que Dann écrit (noms d'exercices, consignes, recettes) n'est pas traduit.

### Icône

- `icones/` (apple-touch-icon 180, 192, 512, maskable 512, favicon 32, logo 96 pour le menu) + `manifest.webmanifest`
  (sans `start_url` pour garder le `?code=` du client). Le client fait « Sur l'écran d'accueil » depuis Mon plan.

## Pièges connus (déjà payés)

- **Aucun élément `position: fixed` ou `sticky` sur téléphone.** Sur iPhone, ça a causé un menu qui flottait au milieu
  de l'écran et des sauts quand on tapait dans les derniers exercices. Le menu est en haut, statique.
- Ne pas mettre `overflow-x: clip` sur la page (cassait le défilement au focus sur iOS).
- Ne pas mettre `overflow-wrap: anywhere` sur `main` (écrasait les tableaux en lettres verticales).
- Les séances récentes s'affichent en cartes sur téléphone.

## Tester

- Le dossier `tests/` contient une fausse Supabase (`mock-supabase.js`, données dans `localStorage.MOCKDB`) et
  `complet.js`, un test Playwright de toute l'app (coach + client en FR/EN/ES, ordi + iPhone 13).
  Utilisation : `node tests/complet.js <dossier-de-l-app> tests/mock-supabase.js` (398 vérifications au 31 déc. 2026).
- `tests/reseau.js` : réseau lent ou coupé, données inhabituelles. `node tests/reseau.js <dossier-de-l-app>`.
- Après un changement, vérifier aussi sur un téléphone simulé : pas de débordement horizontal, aucun élément fixe,
  aucune erreur JavaScript.
- Pour Claude qui écrit sur l'ordi par le pont : préparer les fichiers dans un dossier neuf à chaque envoi,
  utiliser la date de modification attendue, puis vérifier la taille sur l'ordi. (Les PNG sont réencodés : la taille
  change mais les pixels sont identiques.)

## Idées en attente (proposées, pas faites)

1. (Fait le 31 déc. 2026 : fiabilité en réseau faible, voir « File d'attente ».)
2. Passer Supabase en Pro (pas de pause après 1 semaine d'inactivité, sauvegardes quotidiennes).
3. Charger seulement les données utiles à chaque page coach (aujourd'hui tout est chargé).
4. Miniatures des photos + chargement au défilement.
5. Ranger `style.css` (beaucoup de blocs téléphone qui se chevauchent).
6. Profils nutrition en un clic (prise de masse / sèche / performance) : il faut savoir comment Dann calcule le maintien.
7. Nom final de l'app (menu + icône), logo dans le PDF, domaine `app.fitnessperformance.ca`.
8. Paiements : Dann verra plus tard.
9. À vérifier sur un vrai iPhone : bip et écran allumé, PDF depuis l'icône d'écran d'accueil.
