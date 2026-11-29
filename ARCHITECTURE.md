# GymIo — Architecture (Étape 1)

Ce document définit l'architecture technique du projet avant tout développement
fonctionnel, conformément à `Besoin.txt` (section 79 — livrables attendus) et à
`Etapes` (Étape 1). Aucune règle métier n'est implémentée ici.

## 0. Décision de clarification : type d'application

`Besoin.txt` intitule le projet "Application mobile" mais liste "React" (pas
"React Native") dans la stack technique (section 2). Ces deux indications sont
contradictoires. **Décision validée avec le porteur de projet : l'application
sera une app mobile native (React Native + Expo)**, en cohérence avec l'intention
produit explicite ("application mobile", onglets natifs, usage en salle). La
mention "React" de la section 2 est interprétée comme une simplification du nom
de la stack (React Native est un framework React) plutôt qu'une exigence de web
app. Cette décision est documentée ici plutôt qu'assumée silencieusement, en
application de la règle 2 de `Besoin.txt` ("identifier explicitement" toute
décision impactant le comportement fonctionnel).

## 1. Architecture générale

```
React Native (Expo) Mobile App
            │
            │  HTTPS / JSON (fetch)
            ▼
      REST API (Spring Boot)
            │
            ▼
┌────────────────────────────────────┐
│   Domain / Business Rules layer     │
│   - Workout Engine                  │
│   - Performance Engine              │
│   - Recommendation Engine (Rules)   │
│   - Statistics Engine               │
└────────────────────────────────────┘
            │
    ┌───────┴────────┐
    ▼                 ▼
PostgreSQL        AIService
(+ Liquibase)     → OllamaAIService → Ollama
```

Le frontend ne contient aucune règle métier critique : il affiche, collecte
des entrées, et appelle l'API. Le backend est la source de vérité (règle 4).

## 2. Architecture backend

### 2.1 Organisation par module métier (package-by-feature)

```
com.gymio
├── common          — erreurs (RFC 7807), DTOs de base, config transverse
├── auth            — inscription, connexion, JWT, Spring Security
├── user            — profil, niveau déclaré/calculé, préférences
├── exercise        — catalogue d'exercices, profils de mesure
├── muscle          — référentiel muscles, hiérarchie, traductions
├── workout         — templates de workout
├── session         — séances réelles, séries (Set)
├── performance      — dernière perf, records, 1RM, graphiques
├── statistics       — volume, fréquence musculaire, agrégats
├── recommendation  — Rules Engine + Workout Builder
├── subscription    — FREE / PREMIUM
├── privacy          — consentement, export, suppression de compte
└── ai              — AIService (interface) + OllamaAIService
```

Chaque module suit en interne la structure classique Spring : `entity`,
`repository`, `service`, `controller`, `dto`. Les controllers exposent des
DTOs, jamais les entités JPA directement (règle section 60).

### 2.2 Conventions de code

- Packages en minuscules, un module = un package racine sous `com.gymio`.
- DTOs suffixés `Request`/`Response`, jamais réutilisés comme entités.
- Les entités ne contiennent pas de logique métier complexe : celle-ci vit
  dans les services. Les entités valident uniquement leur propre cohérence
  interne (contraintes JPA/Bean Validation).
- Toute règle métier identifiée comme ambiguë dans `Besoin.txt` doit être
  signalée explicitement avant implémentation (règle 2), pas devinée.
- Les identifiants métier (codes muscle, types d'exercice, etc.) sont des
  enums ou des codes stables en anglais — jamais une chaîne française en dur
  (section 4).

### 2.3 Stratégie API REST

- Base path `/api`, un sous-chemin par domaine (`/api/auth`, `/api/workouts`, ...).
- Pagination et filtres via query params standard (`page`, `size`, `sort`).
- Toute réponse d'erreur suit RFC 7807 (`application/problem+json`) — voir
  `GlobalExceptionHandler` dans `common.error`. Les erreurs métier portent un
  `errorCode` stable exploitable par le frontend sans dépendre du texte.
- Documentation générée automatiquement via springdoc-openapi, exposée sur
  `/docs` (désactivée en profil `prod`).

### 2.4 Stratégie sécurité

- Spring Security, authentification JWT stateless (pas de session serveur —
  adapté à un client mobile natif).
- Mots de passe hashés (BCrypt, configuration Spring Security par défaut).
- Toute donnée est filtrée par propriétaire côté service, jamais uniquement
  côté frontend (règle section 61).
- Architecture prête pour ajouter OAuth (Google, Apple) sans réécrire le
  modèle d'authentification — `auth` expose une abstraction indépendante du
  fournisseur.

### 2.5 Stratégie i18n

- V1 : `fr-FR` uniquement, mais **aucun texte français comme identifiant
  métier** (section 4).
- Textes système (messages de validation, erreurs techniques) : Spring
  `MessageSource` (`i18n/messages_fr.properties`).
- Données métier traduisibles (noms de muscles, d'exercices système) : tables
  de traduction dédiées (`MuscleTranslation`, `ExerciseTranslation`),
  introduites à l'Étape 2. Ajouter `en-US` plus tard = ajouter des lignes de
  traduction, jamais modifier le modèle métier.

### 2.6 Stratégie de gestion des erreurs

- `GlobalExceptionHandler` (`@RestControllerAdvice`) centralise la traduction
  exception → réponse HTTP.
- `ResourceNotFoundException` → 404, `BusinessRuleException` → 422 avec
  `errorCode`, erreurs de validation Bean Validation → 400 avec le détail par
  champ.
- Aucune exception technique (SQL, NPE) n'est jamais renvoyée telle quelle au
  client.

### 2.7 Stratégie de tests

- JUnit 5 + Mockito pour les tests unitaires de services (règles métier).
- Testcontainers (PostgreSQL réel) pour les tests d'intégration repository/API
  — pas de base en mémoire type H2, pour éviter les écarts de comportement
  avec Postgres (JSON, contraintes, etc.).
- Priorité aux tests listés en section 65/66 de `Besoin.txt` dès l'Étape 2 :
  isolation entre utilisateurs, exercice non réalisé ≠ série à 0, recalcul
  des statistiques après suppression, recalcul des records.
- Tests E2E frontend (KAN-104) : Playwright sur le build **Expo web**
  (`frontend/e2e/`, `npm run e2e`), contre le vrai backend lancé avec
  docker-compose. Le web reste une **cible de test**, pas un produit (cf.
  section 0) : les adaptations web (`secureStorage.web.ts` sur localStorage,
  `alert.web.ts` sur `window.confirm`) n'ont aucun effet sur iOS / Android.
  Le backend n'ouvre pas CORS : Playwright relaie lui-même les appels API
  (`e2e/support/corsBridge.ts`). Détails et limites dans `frontend/e2e/README.md`.

### 2.8 Stratégie de configuration

- `application.yml` commun + un fichier par profil (`dev`, `test`, `prod`).
- Aucun secret en dur : `GYMIO_DB_PASSWORD`, `GYMIO_JWT_SECRET`,
  `GYMIO_DB_URL` etc. proviennent de variables d'environnement.
- `docker-compose.yml` fournit un Postgres local pour le développement.
- Notifications (`com.gymio.notification`) : e-mails via Resend (`RESEND_API_KEY`,
  `GYMIO_MAIL_FROM`, liens construits avec `GYMIO_APP_BASE_URL`) et codes SMS via
  Twilio Verify (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID`).
  Sans clé, les e-mails sont seulement loggés et la vérification SMS accepte
  `GYMIO_SMS_DEV_CODE` (123456 en dev, vide ailleurs, ce qui rend la fonction indisponible).
- Médias (KAN-116, `MediaBlobStore`) : Supabase Storage, bucket privé `gymio-media` créé au
  démarrage s'il manque, quand `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` sont définis ;
  sinon dossier local `gymio.media.storage-path` (dev, tests). L'accès passe toujours par les
  URL signées de l'API (KAN-107), le bucket n'est jamais exposé aux clients.
- Connexion Google (KAN-30, `com.gymio.auth.google`) : `GOOGLE_CLIENT_ID` (client OAuth
  « Application Web »). L'ID token est vérifié localement avec les clés publiques de Google
  (JWKS en cache). Vide = bouton masqué côté web et endpoint refusé.

### 2.9 Stratégie de logs

- SLF4J + Logback (inclus par Spring Boot).
- Format lisible en `dev`, format JSON structuré en `prod` (ingestion par un
  agrégateur de logs).
- Niveau `DEBUG` pour `com.gymio` en dev, `INFO` en prod.

### 2.10 Stratégie de persistence

- Hibernate/JPA pour le mapping objet-relationnel, `ddl-auto: validate`
  (le schéma est piloté exclusivement par Liquibase, jamais par Hibernate
  auto-génération — règle section 62).
- Toute évolution de schéma passe par un changelog Liquibase versionné,
  inclus depuis `db.changelog-master.yaml`.
- Les statistiques dérivées sont calculées à la volée par défaut ; une table
  matérialisée/cache n'est introduite que si une étape identifie
  explicitement un besoin de performance (section 63).

## 3. Architecture frontend (React Native / Expo)

### 3.1 Organisation par domaine fonctionnel

```
frontend/src
├── auth/ home/ workouts/ exercises/ sessions/ performance/ profile/
│   subscription/ settings/        — un dossier par domaine, écrans + hooks
├── components/                    — design system réutilisable
├── theme/                         — design tokens + ThemeProvider (light/dark)
├── i18n/                          — ressources fr-FR, clés jamais en dur
└── services/                      — client API par domaine, zéro règle métier
```

### 3.2 Navigation

5 onglets (bottom tabs, `@react-navigation/bottom-tabs`), conformes section 5 :
Accueil, Workouts, Exercices, Performance, Profil. Voir `src/RootNavigator.tsx`.

### 3.3 Gestion d'état

- **État serveur** : TanStack Query (cache, invalidation, retry) — pas de
  duplication manuelle de l'état serveur dans un store.
- **État local léger** (préférence de thème, état UI éphémère) : Zustand ou
  `useState`/Context selon la portée. Pas de Redux pour un MVP de cette
  taille.

### 3.4 Design system & thème

- Tokens définis dans `src/theme/tokens.ts` (`background`, `surface`,
  `textPrimary`, `textSecondary`, `border`, `accent`, `success`, `warning`,
  `error`), déclinés `light`/`dark`.
- `ThemeProvider` résout le thème actif (`automatic` suit le système, ou
  forcé) et l'expose via `useTheme()`. Aucun composant ne doit coder une
  couleur en dur (section 82/84).
- Architecture prête pour la personnalisation Premium (accentColor,
  backgroundId) sans changer la logique métier — voir section 85/86 de
  `Besoin.txt`, à implémenter lors de l'étape Subscription.
- Composant `BetaBadge` réutilisable pour marquer les fonctionnalités
  expérimentales (section 47).
- États vides honnêtes (`EmptyState`) : jamais de graphique ou de valeur à
  zéro fabriquée en l'absence de données (section 69).

### 3.5 i18n frontend

- `i18next` + `react-i18next`, une seule ressource `fr-FR` chargée en V1.
- Toutes les chaînes UI passent par des clés (`t("tabs.home")`), jamais de
  texte français directement dans les composants.

### 3.6 Client API

- `src/services/apiClient.ts` : wrapper `fetch` minimal, gère l'URL de base,
  les en-têtes, et convertit les réponses d'erreur RFC 7807 en `ApiError`
  exploitable par les écrans. Aucune règle métier ici — uniquement du
  transport.

## 4. Ce qui reste à faire dès l'Étape 2

- Modèle de données complet + changelogs Liquibase par module.
- Entités JPA, repositories, services avec règles métier réelles.
- Écrans fonctionnels connectés à l'API (au-delà des shells vides actuels).
- Authentification réellement implémentée (actuellement : architecture prête,
  pas de endpoint).

## 5. Étape 3 — Authentification : décisions

L'inscription/connexion/déconnexion sont implémentées (`com.gymio.auth`), en
respectant strictement le périmètre "authentification" (pas de profil enrichi,
pas de préférences/abonnement par défaut — hors périmètre, voir Étapes 4/12).
Décisions prises et documentées explicitement (règle section 80) :

- **Pas d'endpoint `/api/auth/logout` côté backend.** Le JWT est stateless,
  sans refresh token ni liste de révocation dans ce MVP (non demandé par la
  spec) — un endpoint "logout" n'aurait aucun effet serveur réel. La
  déconnexion est gérée côté frontend uniquement (suppression du token stocké
  dans `expo-secure-store` + reset de l'état d'auth). À revisiter si des
  refresh tokens/révocation sont introduits plus tard.
- **`GET /api/auth/me`** ajouté en plus du triptyque inscription/connexion/
  déconnexion : nécessaire pour restaurer la session au démarrage de l'app
  mobile (vérifier qu'un token stocké est encore valide et récupérer
  l'identité). Renvoie `id`/`email`/`displayName`/`role`.
- **Rôles USER / ADMIN (KAN-32, section 61).** Colonne `users.role`
  (migration `029-user-role.yaml`, défaut `USER`, contrainte CHECK). Le JWT
  porte un claim `role` ; un ancien token sans claim (ou avec une valeur
  inconnue) est lu comme `USER`. Un ADMIN reçoit `ROLE_USER` + `ROLE_ADMIN`.
  Les chemins `/api/admin/**` exigent `ROLE_ADMIN` (403 `auth.forbidden`
  sinon). Comme les tokens durent 90 jours, un claim `ADMIN` est revérifié
  en base à chaque requête (`UserRepository.findRoleById`) : une
  rétrogradation est immédiate ; une promotion prend effet à la connexion
  suivante. Aucun endpoint public ne change le rôle : `ADMIN` s'attribue
  uniquement en base (`UPDATE users SET role = 'ADMIN' WHERE email = ...`).
  En dev, le compte démo est `ADMIN` (`034-demo-account-admin-role.yaml`, contexte dev uniquement). `GET /api/auth/me` et les réponses d'auth
  exposent `role` (indication d'affichage pour le frontend, jamais une
  sécurité). Aucun endpoint d'administration n'existe encore : la règle est
  testée via un contrôleur de test (`RoleAuthorizationTest`).
- **Inscription = auto-login** : `POST /api/auth/register` renvoie
  directement un token (201).
- **Email normalisé** (trim + lowercase) avant stockage/recherche, pour
  éviter les doublons de casse.
- **Erreur "email déjà utilisé"** → `BusinessRuleException` existante (422,
  `errorCode=auth.email-already-used`), cohérent avec le pattern déjà en
  place plutôt qu'un nouveau statut HTTP ad hoc.
- **Erreur "identifiants invalides"** → nouvelle exception dédiée → 401 RFC
  7807 (`errorCode=auth.invalid-credentials`), même message que l'email
  existe ou non (ne révèle jamais l'existence d'un compte).
- **Mot de passe** : 8 caractères minimum, pas de règle de complexité
  (non spécifiée par `Besoin.txt`).
- **`UserDetailsServiceAutoConfiguration` exclue** dans `GymioApplication` :
  l'authentification est entièrement gérée par `AuthService`/`JwtService`
  (JWT maison), le flux `AuthenticationManager`/`UserDetailsService` de
  Spring Security n'est jamais utilisé.
- Aucune migration Liquibase nécessaire : le schéma `users` de l'Étape 2
  couvrait déjà tous les besoins de cette étape.

## 6. Étape 4 — Users / Profile : décisions

`GET/PUT /api/users/me` + `POST/GET /api/users/me/body-measurements`
(`com.gymio.user`). Périmètre strict : consultation/édition du profil et
des mensurations (sections 7/8/34/48). Hors périmètre (étapes séparées,
section 73) : confidentialité/export/suppression (Étape 11), abonnement
(Étape 12), personnalisation du thème (déjà noté section 3.4 comme
"étape Subscription"), niveau calculé réellement calculé (dépend de
données de performance qui n'existent pas encore — champ toujours `null`).

- **Poids/taille ne sont pas des champs de `User`** (décision fondatrice
  de l'Étape 2) : le profil expose la **dernière mesure connue**
  (`latestWeightKg`/`latestHeightCm`, lecture) ; l'écriture passe par la
  sous-ressource `body-measurements`, jamais par `PUT /me`.
- **`calculatedLevel` jamais accepté en entrée** : aucun setter exposé
  côté DTO (`UpdateProfileRequest`), cohérent avec "le niveau calculé ne
  doit pas écraser le niveau déclaré" (section 8).
- **Mesure vide rejetée** (`BusinessRuleException`,
  `errorCode=body-measurement.empty`) : au moins un champ requis.
- Aucune migration Liquibase nécessaire : `users`/`body_measurements`
  couvraient déjà tous les champs nécessaires.

## 7. Étape 5 — Muscles / Exercises : décisions

`GET /api/muscles`, `GET/POST /api/exercises`, `GET /api/exercises/{id}`
(`com.gymio.muscle`, `com.gymio.exercise`). Périmètre strict (sections
10/11/12/13/56) : référentiel muscles, catalogue d'exercices filtrable,
création d'exercice perso, profils de mesure. Hors périmètre : silhouette
tactile (section 36, rattachée au Workout Builder), analyse musculaire
calculée (section 35, dépend des séances réelles), modification/
suppression d'exercice (non demandé, seule la création l'est).

- **Catalogue = exercices système + exercices perso de l'utilisateur
  courant uniquement.** `GET /api/exercises` ne renvoie jamais les
  exercices personnalisés d'un autre utilisateur (isolation, section 61) ;
  `GET /api/exercises/{id}` renvoie 404 (pas 403) sur un exercice perso
  d'un autre utilisateur, pour ne pas révéler son existence.
- **Locale fixée à `fr-FR`** côté backend pour résoudre les traductions,
  cohérent avec la stratégie i18n V1.
- **Code exercice système = identifiant anglais stable écrit en dur**
  (seed Liquibase) ; **code exercice perso = slug généré** (nom
  normalisé + suffixe aléatoire) — le nom d'un exercice perso est une
  donnée utilisateur (peut être en français), pas un identifiant métier.
- **Validation stricte à la création** : au moins un profil de mesure et
  un muscle cible requis (Bean Validation `@NotEmpty`), sinon aucune
  règle métier ne pourrait jamais valider les séries de cet exercice
  (section 13). Code muscle inconnu → `BusinessRuleException`
  (`errorCode=exercise.unknown-muscle-code`).
- **Muscle `CORE` ajouté** en plus de la hiérarchie donnée en exemple
  section 11 (qui précise "la structure exacte peut évoluer") —
  nécessaire pour des exercices comme la planche.
- **Seed représentatif** (`010-muscle-seed.yaml`, `011-exercise-seed.yaml`) :
  12 muscles (hiérarchie complète + CORE), 11 exercices couvrant les 4
  profils de mesure. Positions sur la silhouette laissées `null`
  (nécessitent un référentiel visuel, hors périmètre ici).
  `estimatedCaloriesPerMinute` renseigné avec des estimations
  approximatives, pas une science exacte.

## 8. Étape 6 — Workouts : décisions

`GET/POST /api/workouts`, `GET/PUT/DELETE /api/workouts/{id}`
(`com.gymio.workout`). Périmètre strict (sections 14/15) : CRUD des
templates de workout de l'utilisateur, liste ordonnée d'exercices avec
paramètres cibles. Hors périmètre : séances réelles (`WorkoutSession`,
Étape 7), Workout Builder/génération automatique (section 37, Étape 13),
validation des cibles par rapport au profil de mesure (ne s'applique
qu'aux séries réellement enregistrées, section 13).

- **Muscles ciblés calculés, jamais stockés** (décision déjà prise sur
  l'entité `Workout` à l'étape 2) : `targetedMuscleCodes` dérivé des
  muscles PRIMARY des exercices du workout, recalculé à chaque lecture.
- **`PUT` remplace intégralement la liste d'exercices** (supprime puis
  recrée les `WorkoutExercise`) plutôt que des endpoints add/remove/
  reorder séparés — l'ordre est simplement la position dans le tableau
  envoyé, jamais un champ à valider côté client.
- **Un workout doit contenir au moins un exercice** (`@NotEmpty`).
- **Aucun concept de "workout système"** : contrairement aux exercices,
  un workout est toujours strictement privé à son propriétaire.
- Réutilise la règle de visibilité des exercices déjà écrite à l'étape 5
  (`ExerciseService.getVisibleExercise`, rendue publique) plutôt que de
  la dupliquer — un exercice non visible référencé dans un workout
  déclenche un 404, pas une fuite d'existence.

## 9. Passage design — inspiration Apple (section 81)

Réalisé après l'étape 6, à la demande explicite de l'utilisateur (reporté
depuis l'étape 1). Skill consulté : `anti-ui-slop` → playbook
`reference/ios.md` (interfaces iOS natives : privilégier les contrôles
natifs plutôt qu'un système custom).

- **`src/theme/tokens.ts` réécrit** : couleurs système iOS adaptatives
  light/dark (systemBlue/systemGreen/systemRed/label/secondaryLabel/
  separator...), + échelles `spacing`/`radius`/`typography` alignées sur
  l'échelle de type iOS. Plus de "palette neutre placeholder".
- **Deux dépendances natives ajoutées** (`@react-native-picker/picker`,
  `@react-native-segmented-control/segmented-control`) : toutes deux font
  partie des modules pré-intégrés au client Expo Go (pas besoin de dev
  client), installées via `npx expo install` pour la version SDK 57.
- **`SegmentedControl` réservé aux choix uniques courts** (sexe,
  préférence de thème Auto/Clair/Sombre) ; **`Chip` conservé pour les
  sélections multiples/listes longues** (filtres muscle/profil, rôle
  PRIMARY/SECONDARY) — un segmented control ne convient pas au multi-choix.
  Nouveaux composants partagés : `Button` (variantes primary/secondary/
  destructive/plain), `IconButton` (réordonner/retirer une ligne),
  `Card` (conteneur de liste), `WheelPicker` (roue crantée native pour
  poids/taille, remplace les `TextInput` numériques).
- **Préférence de thème persistée** via `expo-secure-store` (même
  mécanisme que le token d'auth), restaurée au démarrage. `ThemeProvider`
  gérait déjà `automatic/light/dark` en interne depuis l'étape 3, mais
  rien dans l'UI ne permettait de la changer avant ce passage — le
  contrôle est maintenant dans Profil, section "Apparence".
- `RootNavigator` : thème de navigation (`NavigationContainer theme=`)
  et teinte des tabs alignés sur les tokens, pour que la bascule
  clair/sombre s'applique aussi au chrome de navigation, pas seulement
  au contenu des écrans.
- Portée : composants partagés + écrans Auth/Profil/Workouts/Exercices
  (contenu réel). Accueil/Performance restent des `EmptyState` (pas de
  contenu avant les étapes 7+/9+) — héritent du restyle d'`EmptyState`
  sans changement de structure.

## 10. Étape 7 — Workout Sessions : décisions

`POST /api/workout-sessions`, `GET /api/workout-sessions`,
`GET /api/workout-sessions/{id}`, `PUT .../complete`, `PUT .../cancel`,
`DELETE /api/workout-sessions/{id}` (`com.gymio.session`). Périmètre
strict (sections 16/17) : démarrer/terminer/annuler une séance réelle à
partir d'un workout, avec snapshot des exercices. Hors périmètre :
séries réelles (`Set`, sections 21-23, Étape 8 — aucun repository/
service `Set` créé ici), historique enrichi poids/volumes/calories
(sections 24/26, dépend des séries), timer de repos (section 27, pur
frontend), mise à jour de statistiques dérivées (section 25 — non
applicable, tout est calculé à la volée).

- **Une seule séance `IN_PROGRESS` à la fois par utilisateur** — non
  explicite dans `Besoin.txt`, mais démarrer une deuxième séance alors
  qu'une est en cours n'a pas de sens métier. Rejeté explicitement
  (`errorCode=session.already-in-progress`) plutôt que silencieusement
  autorisé, conformément à la règle 80.
- **Démarrage = snapshot des `WorkoutExercise` en `SessionExercise`**
  (ordre + `restSeconds` → `plannedRestSeconds`) — comportement déjà
  prévu par le design de l'entité depuis l'étape 2, câblé ici.
- **`SessionExercise` sans `Set` = exercice prévu non réalisé** (section
  16) — aucun compteur de séries exposé dans cette étape (pas de
  repository `Set`, ce serait une donnée fabriquée en avance sur
  l'étape 8).
- **`complete`/`cancel` uniquement depuis `IN_PROGRESS`** — une séance
  terminée/annulée est immuable (`errorCode=session.not-in-progress`).
- **Suppression sans restriction de statut** (section 25).
- Isolation stricte par propriétaire, aucune notion de séance "système".

## 11. Étape 8 — Sets : décisions

`POST /api/workout-sessions/{sessionId}/session-exercises/{sessionExerciseId}/sets`,
`PUT /api/sets/{id}`, `DELETE /api/sets/{id}` (`com.gymio.session`).
Périmètre strict (sections 18/19/21/22/23 + validation section 13) :
enregistrer/modifier/supprimer une série pendant une séance en cours.
Hors périmètre : matériel/équipement (section 20, explicitement non
imposé au MVP), timer de repos (section 27, pur frontend), historique
enrichi volumes/graphiques (Étapes 9/10).

- **Le frontend n'envoie jamais de profil de mesure explicite** — il
  envoie juste les champs renseignés (`repetitions`/`durationSeconds`/
  `externalLoadKg`). Le backend **déduit** le profil à partir de la
  combinaison de champs présents puis vérifie qu'il fait partie des
  profils autorisés de l'exercice (lettre de la règle section 13).
  Combinaison invalide → `errorCode=set.invalid-combination` ; profil
  non autorisé par l'exercice → `errorCode=set.profile-not-allowed`.
- **`bodyWeightAtSet` capturé automatiquement** depuis la dernière
  `BodyMeasurement` de l'utilisateur (étape 4), **uniquement si
  l'exercice autorise aussi `BODYWEIGHT_REPS`** — sinon `NULL` (règle 76,
  jamais de valeur inventée pour un champ non applicable).
- **`externalLoadKg = 0`** (pas `NULL`) pour une série sans charge sur un
  profil qui a une notion de charge — c'est une vraie valeur applicable
  ("aucune charge ajoutée"), différent d'un champ non applicable.
  `estimatedTotalLoadKg` reste `NULL` pour `TIME` pur.
- **Ajout/modification/suppression uniquement si la séance est
  `IN_PROGRESS`** (même principe qu'à l'étape 7).
- **Modifier une série ne re-capture jamais `bodyWeightAtSet`** — il
  représente un instant T, pas une valeur à réécrire à chaque édition.
- **Pas de recalcul explicite de statistiques** (sections 22/23) :
  cohérent avec l'architecture existante, tout est calculé à la volée.
- `SessionExerciseResponse` étendu avec `sets` — rend visible la
  distinction section 16 (liste vide = prévu non réalisé) directement
  dans le détail de séance déjà existant plutôt qu'un endpoint séparé.

## 12. Étapes 9 + 10 — Performance & Statistics : décisions

Traitées ensemble à la demande explicite de l'utilisateur (cohérent :
deux fonctionnalités en lecture pure sur les données `Set`/`Session`
déjà accumulées, aucun conflit de CRUD). `com.gymio.performance`
(`GET .../records`, `.../last`, `.../progression`) et
`com.gymio.statistics` (`GET /api/statistics/muscles`).

- **Rien n'est matérialisé** : tout est recalculé à la volée à chaque
  requête à partir des `Set` réels de l'utilisateur — satisfait
  automatiquement la règle 77 (une série/séance supprimée n'influence
  plus jamais rien, puisqu'il n'y a rien à "oublier de mettre à jour").
- **1RM extensible** : interface `OneRepMaxEstimator` +
  `EpleyOneRepMaxEstimator` par défaut (formule Epley), pour ajouter
  d'autres formules plus tard sans toucher aux appelants (section 33).
  Jamais calculé pour une série `TIME` pure (pas de charge/reps).
- **Volume jamais mélangé** (section 32) : `maxVolumeExternalLoadKg`
  (reps × charge externe) et `maxVolumeTotalEstimatedKg` (reps × charge
  totale estimée) restent deux valeurs distinctes et nommées, jamais
  fusionnées en un seul indicateur ambigu.
- **Records = calculés à la volée**, pas de table `PersonalRecord`
  (section 64) — trivialement cohérents avec les suppressions puisque
  rien n'est stocké séparément des `Set` sources.
- **Analyse musculaire exclut les exercices prévus non réalisés**
  (`SessionExercise` sans `Set`) — jamais comptés (sections 16/35/77).
- **Pondération PRIMARY/SECONDARY centralisée** dans une constante
  backend (`PRIMARY_WEIGHT=1.0`, `SECONDARY_WEIGHT=0.5`, valeurs par
  défaut raisonnables non imposées par `Besoin.txt`, documentées ici
  plutôt que choisies silencieusement) — jamais dupliquée côté client.
- **Pas de librairie de graphique** ajoutée côté frontend : la
  progression est rendue en liste chronologique (date + valeur) plutôt
  qu'un graphique visuel, pour prioriser la justesse des données sur la
  sophistication — pourra être améliorée visuellement plus tard sans
  changer l'API.

## 13. Refonte UX/UI globale : décisions

Demandée explicitement par l'utilisateur après avoir testé l'app en
conditions réelles (Expo Go), avec 3 captures d'écran (TikTok, apps
sans rapport avec GymIo) comme inspiration de *style*, pas de contenu.

- **Pas de copie littérale des captures** — j'en extrais les patterns
  transférables (contrôles segmentés en pilule, barre d'action à deux
  boutons ancrée en bas, chips avec badge ✓, fort contraste) plutôt que
  de reproduire des écrans d'apps sans rapport (CV builder, écouteurs,
  critiques de films). Pas de nuage de mots flottant (widget décoratif
  disproportionné par rapport à l'usage ici). Police système conservée
  (demande explicite).
- **Deux nouvelles dépendances**, compatibles Expo Go sans dev client :
  `@expo/vector-icons` (icônes Ionicons contextuelles par onglet,
  remplace les icônes par défaut incohérentes) et
  `@react-navigation/native-stack` **en version 6.x** — épinglée pour
  rester dans la même famille majeure que `@react-navigation/native`
  et `@react-navigation/bottom-tabs` (déjà en v6) plutôt que d'installer
  la dernière v7 (qui aurait forcé une migration de toute la stack de
  navigation, hors périmètre de cette demande).
- **Animations via l'API `Animated` native de React Native uniquement**
  (pas de Reanimated/Lottie) — suffisant pour fade/scale/translate,
  évite une dépendance lourde non testable ici (pas de simulateur).
- **Seul Profil devient un vrai stack de navigation** (`ProfileNavigator`,
  pages Identité/Mensurations/Apparence/Compte dédiées) — justifié par
  le besoin explicite de navigation à sections. Le reste de l'app
  (Workouts/Exercises/Performance/Session) garde sa navigation par état
  local ("mode" list/detail/edit), avec un simple fondu d'entrée
  (`FadeSlideIn`) entre les modes plutôt qu'une migration complète de
  navigation — plus économe pour un gain équivalent sur ces écrans.
- **Édition profil champ par champ** (`EditableField`) : chaque champ
  s'affiche en lecture (jamais directement éditable) ; toucher le
  crayon bascule ce champ en édition avec confirmation/annulation
  dédiées. Pas de sous-écran par champ (disproportionné pour un simple
  texte/sélecteur).
- **`SuccessOverlay`** (coche animée centrée) remplace le texte "Profil
  mis à jour"/"Mesure enregistrée" — plus visible et intuitif.
- **Terminer/annuler une séance renvoie à la liste des Workouts**
  (callbacks `onComplete`/`onCancel` sur `SessionScreen`) — pas de
  changement d'architecture de navigation nécessaire pour ce point.
- **Écran de démarrage** (`SplashScreen`) : "GYMIO" + slogan inventé,
  fade in → pause → fade out latéral, avant que le reste de l'app
  n'apparaisse en fondu depuis le bas (`App.tsx`).

## 14. Privacy (étape 11) : décisions

Sections 51-53 et 78 de Besoin.txt. Le module `com.gymio.privacy`
existait déjà partiellement (entité `Consent` + migration
`009-consent.yaml`, posées lors d'une étape antérieure) mais sans
repository/service/controller — cette étape complète le module.

- **Pas de types de consentement figés côté backend** — `consentType`
  reste une chaîne libre (cohérent avec le commentaire déjà présent sur
  `Consent`, section 78 : ne pas construire de finalité de "vente de
  données" sans la définir). Le frontend affiche pour l'instant deux
  types indicatifs (`ANALYTICS`, `MARKETING`) mais rien n'empêche d'en
  ajouter d'autres plus tard sans migration.
- **Suppression de compte = `userRepository.delete(user)`** — aucune
  migration supplémentaire nécessaire : toutes les tables qui
  référencent `users(id)` (`workouts`, `workout_sessions`,
  `body_measurements`, `exercises.owner_user_id`, `subscriptions`,
  `consents`, `user_preferences`) ont déjà `deleteCascade: true` posé
  aux étapes précédentes. Vérifié manuellement : après suppression, les
  lignes liées disparaissent, les autres utilisateurs ne sont pas
  affectés, et `login` échoue ensuite (401).
- **Confirmation par mot de passe obligatoire** avant suppression
  (`DeleteAccountRequest.password`, vérifié via le même
  `PasswordEncoder` que `AuthService`) — la suppression de compte est
  irréversible, une simple confirmation UI ne suffit pas.
- **Export de données** (`GET /api/privacy/export`) réutilise les
  méthodes `list(...)` déjà existantes de `UserService`,
  `WorkoutService` et `WorkoutSessionService` (via `Pageable.unpaged()`)
  plutôt que de dupliquer des DTOs ou d'ajouter des requêtes
  spécifiques — le format est un unique JSON composite ; Besoin.txt
  section 52 laisse volontairement le format exact du MVP ouvert
  (CSV pourra être ajouté plus tard sans changer le contrat de
  l'endpoint côté client, seul le format de sortie évoluerait).
- **Frontend** : `ProfilePrivacyScreen` (consentements en toggle +
  bouton d'export partageant le JSON via l'API `Share` native — pas de
  nouvelle dépendance), et une "zone de danger" dans
  `ProfileAccountScreen` avec confirmation par mot de passe en deux
  temps pour la suppression de compte.

- **Consentement `BODY_DATA` (KAN-106)** : seul type de consentement
  vérifié côté backend (constantes dans `com.gymio.privacy.ConsentTypes`).
  Poids + taille = donnée de santé par croisement (RGPD art. 9), donc
  `POST /api/users/me/body-measurements` et l'inscription avec
  `weightKg`/`heightCm` renvoient 422 `privacy.body-data-consent-required`
  tant que `BODY_DATA` n'est pas accordé (l'inscription l'accorde si
  `bodyDataConsent: true`). Le poids/la taille du profil sont lus depuis
  la dernière mensuration, il n'y a donc pas d'autre point d'écriture.
  Les lectures restent ouvertes : les mesures déjà en base restent
  visibles après un retrait. La suppression n'est jamais implicite :
  le client propose `DELETE /api/users/me/body-measurements` après un
  retrait. Le compte démo reçoit le consentement via
  `033-demo-account-body-data-consent.yaml` (contexte dev).

## 15. Subscription (étape 12) : décisions

Sections 49-50. `com.gymio.subscription` avait déjà l'entité
`Subscription` + sa migration (`002-subscription.yaml`, avec un index
unique partiel `uk_subscriptions_active_per_user` garantissant une
seule ligne `end_date IS NULL` par utilisateur) mais sans
repository/service/controller — même situation que `privacy` avant
l'étape précédente.

- **Pas de logique de gating** — section 49 dit explicitement que Free
  et Premium ont les mêmes fonctionnalités (pas de publicité implémentée
  actuellement, pas de paiement à cette étape). L'abonnement est un
  statut consultable/modifiable avec historique, rien de plus.
- **Provisionnement paresseux** — `SubscriptionService.getCurrent`
  crée une ligne `FREE` au premier accès plutôt que de modifier
  `AuthService.register` ; évite de coupler un module métier à
  l'inscription.
- **Bug réel trouvé et corrigé pendant la vérification manuelle** :
  `changeSubscription` faisait `save(oldRow)` puis `save(newRow)`, mais
  l'ordre de flush par défaut d'Hibernate exécute les `INSERT` avant les
  `UPDATE` (regroupement par type d'action, pas par ordre d'appel) — au
  moment de l'insertion de la nouvelle ligne active, l'ancienne avait
  encore `end_date IS NULL` en base, violant l'index unique partiel.
  Corrigé avec `saveAndFlush` sur la clôture de l'ancienne ligne avant
  de créer la nouvelle, pour forcer l'ordre réel des requêtes SQL.
  Détecté uniquement par la vérification manuelle via `curl` (aucun
  test unitaire mocké n'aurait pu le révéler, puisque Mockito ne
  simule pas l'ordre de flush réel d'Hibernate) — argument de plus en
  faveur de toujours vérifier manuellement contre une vraie base tant
  que Testcontainers reste indisponible ici.

## 16. Workout Builder (étape 13) : décisions

Sections 37-40. Nouveau module `com.gymio.recommendation` (nom indiqué
section 71). L'ordre de développement (section 73) sépare explicitement
Workout Builder (13) de Rules Engine (14) et Ollama/IA (15) : cette
étape livre donc un filtrage/scoring **déterministe et testable**
(section 39) sans aucune IA — l'IA ne doit jamais être la seule source
de vérité (section 40), et le diagramme section 38 la place après le
Rules Engine/Scoring, à une étape ultérieure.

- **`RulesEngine`** (classe package-private, pure, sans Spring/DB) :
  score = 2 par muscle demandé matché `PRIMARY`, 1 par `SECONDARY`
  (bonus naturel aux exercices composés), tri déterministe (score desc
  puis nom asc pour un tie-break reproductible), avertissement explicite
  (`no-candidates-for-muscle:<code>`) quand un muscle demandé n'a aucun
  exercice candidat plutôt que d'échouer silencieusement. Testée par
  `RulesEngineTest` (4 tests, sans Spring/DB, comme
  `EpleyOneRepMaxEstimatorTest`).
- **Limitation de schéma documentée plutôt que contournée** : `Exercise`
  n'a pas de champ "niveau" ni "équipement" aujourd'hui. Ces critères
  sont acceptés dans `WorkoutBuilderRequest` (passthrough, pour usage
  futur aux étapes 14/15) mais ne filtrent pas le catalogue — cohérent
  avec "équipement disponible **lorsque cette information est
  disponible**" (section 37) plutôt que de simuler une donnée absente.
- **Aucune persistance côté builder** — le diagramme section 38
  ("Workout proposé → Validation Backend → Utilisateur") se traduit par
  la réutilisation de l'endpoint `POST /api/workouts` déjà existant :
  l'utilisateur valide une proposition de séance, le frontend appelle
  `workoutService.create(...)` avec les `exerciseId` proposés — aucune
  logique de création dupliquée.
- **Réutilisation de `ExerciseService.search`** (déjà existant, gère
  déjà la visibilité utilisateur système/personnalisé) pour obtenir les
  candidats par muscle plutôt que d'ajouter des requêtes spécifiques au
  module recommendation.

## 17. Rules Engine (étape 14) : formalisation

Besoin.txt section 39 liste ce que le Rules Engine doit filtrer :
muscles, niveau, durée, équipement, historique, performances,
contraintes, exercices disponibles, fréquence, autres règles métier.
Muscles et durée étaient déjà couverts à l'étape 13. Cette étape ajoute
les deux critères pour lesquels des données réelles existent déjà en
base — **historique** et **fréquence** — sans rien inventer côté
schéma (niveau/équipement restent non filtrables, `Exercise` n'a
toujours pas ces champs ; contraintes restent en passthrough, section
41 impose la prudence sur les données sensibles).

- **Historique** : `WorkoutBuilderService` réutilise
  `SessionExerciseRepository.findBySession_UserId` +
  `SetRepository.findBySessionExerciseIdIn` (tous deux déjà existants,
  utilisés ailleurs pour les statistiques musculaires) pour déterminer
  quels exercices ont été **réellement réalisés** (au moins une `Set`,
  jamais juste planifiés — respecte la règle "prévu ≠ réalisé") dans
  les 14 derniers jours. `RulesEngine.rankCandidates` reçoit ce
  `Set<UUID>` et trie désormais par score desc → déjà-récemment-réalisé
  (faux avant vrai) → nom asc. Remplace la rotation purement mécanique
  de l'étape 13 par un signal réel d'historique.
- **Fréquence** : `RulesEngine.checkMuscleFrequencyWarnings` avertit
  (`high-frequency-muscle:<code>`) au-delà de 4 séances/semaine sur un
  muscle ciblé (repère ~48h de récupération par groupe musculaire) —
  un avertissement, jamais un blocage : la décision finale reste à
  l'utilisateur.
- **Aucun changement de contrat frontend** — les avertissements de
  fréquence arrivent dans le même tableau `warnings` que ceux de
  muscle-sans-candidat, déjà affiché par `WorkoutBuilderScreen.tsx`.

## 18. Ollama / IA (étape 15) : décisions

Besoin.txt sections 40, 43, 44. Le module `com.gymio.ai` n'existait
qu'en squelette (`package-info.java`, posé à l'étape 1) — cette étape
le construit réellement. Ollama n'est pas installé sur cette machine :
`OllamaAIService` est donc conçu, dès le départ, pour un environnement
où l'IA est indisponible par défaut — exactement ce que section 40
exige de toute façon (le pipeline doit rester correct sans IA).

- **`AIService`** (interface, `isAvailable()` + `selectPreferredOrder`)
  — le reste de l'app ne dépend jamais directement d'Ollama (section
  43). Contrat strict : l'IA ne peut que réordonner les candidats déjà
  validés par le Rules Engine (étape 14), jamais en ajouter, retirer,
  ou substituer un.
- **`NoOpAIService` par défaut** (`gymio.ai.enabled=false`) +
  `OllamaAIService` activable (`AIConfig`, `@ConditionalOnProperty` /
  `@ConditionalOnMissingBean` — même bascule que `JwtProperties`) —
  `AIService` est toujours injectable, jamais nul, conforme à "le
  modèle doit pouvoir être remplacé".
- **Dégradation systématique sur erreur** : `isAvailable()` capture
  toute exception (connexion refusée, timeout, DNS) et retourne
  `false` ; `selectPreferredOrder` capture toute exception ou réponse
  JSON invalide et retourne l'ordre d'entrée inchangé. Aucune panne
  Ollama ne peut jamais faire échouer une requête `POST
  /api/recommendations/workout-builder`.
- **Validation défensive côté appelant** — `WorkoutBuilderService`
  ne fait pas confiance à `OllamaAIService` pour respecter seul le
  contrat "même ensemble d'IDs, juste réordonné" : il revérifie
  lui-même (taille identique + même ensemble d'IDs) avant d'appliquer
  la réponse, et ignore silencieusement toute réponse invalide.
- **Section 44 (séparation données opérationnelles / dataset
  d'entraînement)** — respectée par absence à cette étape : aucune
  fonctionnalité d'entraînement/fine-tuning n'est construite, seulement
  de l'inférence à la demande ; rien n'est persisté côté prompts ou
  réponses Ollama.
- **Tests** : `OllamaAIServiceTest` (6 tests, `MockRestServiceServer`
  liée à un `RestClient` déjà construit — `OllamaAIService` prend un
  `RestClient` tout fait, pas un `Builder`, précisément pour rester
  testable sans que sa propre configuration de timeout n'entre en
  conflit avec le binding du mock) ; `WorkoutBuilderServiceTest`
  (4 tests, premier test unitaire dédié à ce service) couvrant IA
  indisponible, réponse valide appliquée, réponse avec ID inconnu
  ignorée, réponse de taille incorrecte ignorée.

## 19. Achievements, compte démo, palette N&B, restructuration Performance

Demande explicite de l'utilisateur (9 points, 3 captures d'écran comme
inspiration de *patterns* uniquement). Décisions :

- **Achievements calculés, jamais stockés** — cohérent avec
  performance/statistics (rien de matérialisé). Nouveau module
  `com.gymio.achievement` : `AchievementCatalog` (100 définitions
  fixes en mémoire, 5 catégories `WORKOUT_COUNT`/`STREAK_WEEKS`/
  `EXERCISE_VARIETY`/`BODY_TRACKING`/`STRENGTH_VOLUME` × 20 seuils
  croissants), `AchievementService` (calcule la valeur courante par
  catégorie en réutilisant les repositories existants — aucune
  nouvelle table). **5 médailles = 5 paliers de prestige réutilisés à
  travers toutes les catégories** (pas une médaille dédiée par
  catégorie) — interprétation retenue de la demande "max 5 médailles,
  une médaille par tier".
- **`STREAK_WEEKS`** : semaines ISO consécutives (lundi-dimanche) avec
  ≥1 séance `COMPLETED`, ancrée sur la semaine la plus récente
  éligible (celle-ci ou la précédente) — méthode statique pure
  `AchievementService.computeStreakWeeks(sessions, today)`, testée
  indépendamment de `Instant.now()`.
- **Compte démo** (`admin@gymio.app` / `GymioDemo2026!`) — migration
  `012-demo-account-seed.yaml` scoped au **contexte Liquibase `dev`**
  (`spring.liquibase.contexts: dev` ajouté à `application-dev.yml` —
  absent avant, donc aucun contexte n'était actif ; ce changeset ne
  tourne donc jamais en prod/test). ~60 séances réelles sur 6 mois
  générées via `generate_series` (pas des centaines de lignes
  manuscrites) — toutes les séances/séries insérées sont sur des
  exercices `WEIGHTED_REPS`-compatibles uniquement, pour ne jamais
  violer la règle NULL-vs-0 (reps+charge partout, jamais de durée
  fantôme sur un exercice mesuré en temps).
- **Palette noir/blanc/gris** — seules les *valeurs* de `accent`/
  `success` changent dans `theme/tokens.ts` (noms de tokens inchangés,
  donc boutons/tabs/chips/segmented control/coche héritent
  automatiquement). Bug réel corrigé au passage : `onAccent` était
  codé en dur `#FFFFFF` dans les deux modes — en dark mode avec un
  `accent` désormais quasi-blanc, ça rendait le texte illisible ;
  corrigé à `#000000` en dark. `Button`'s variante `destructive`
  découplée de `onAccent` (elle reste rouge dans les deux modes, donc
  son texte reste blanc en dur, indépendant du token qui a changé de
  sens). `error`/`warning` intentionnellement inchangés (convention de
  sécurité pour la suppression).
- **Graphique d'évolution** — revirement délibéré sur la décision
  section 12 ("pas de librairie de graphique") : la demande explicite
  d'une "charte graphique" prime. Nouveau composant maison
  `components/LineChart.tsx` (SVG via `react-native-svg`, nouvelle
  dépendance compatible Expo Go) plutôt qu'une librairie de charts
  lourde (`victory-native`, etc.) — pas de zoom/pan/tooltip, juste une
  ligne de tendance lisible.
- **Onglet Performance restructuré** en 3 sous-onglets locaux (My
  data/Activity/Evolution, `SegmentedControl`) : My data (achievements
  + poids + IMC — IMC calculé côté client, formule triviale, aucun
  endpoint backend nécessaire) ; Activity (bouton vers
  `AchievementsScreen` dédié + calendrier mensuel, nouveau endpoint
  léger `GET /api/workout-sessions/calendar?year=&month=`) ; Evolution
  (graphique poids par défaut, sélecteur d'exercice + métrique
  réutilisant l'endpoint `progression` déjà existant — durée/poids/
  reps/volume étaient déjà exactement ce que cet endpoint retourne).
  L'analyse musculaire existante est conservée en bas de l'onglet
  Evolution (non-régression).
- **`ProfileHeaderButton`** (icône avatar top-left, raccourci vers
  l'onglet Profil) ajoutée sur Accueil/Workouts/Exercices/Performance
  — l'onglet Profil reste aussi dans la barre du bas, ce n'est qu'un
  raccourci supplémentaire.
- **`TagRow`** (rectangle arrondi, barre verticale d'accent, titre +
  sous-titre, chevron) remplace la composition `Card`+`Text` des
  lignes de liste dans Workouts/Exercises — inspiré de la photo 3.
- **Valeurs par défaut de la roue crantée** — `ProfileMeasurementsScreen`
  calcule désormais `weightKg ?? defaultWeightKg` (dernière mesure
  connue, sinon moyenne indicative par sexe — pas une donnée médicale,
  documenté comme tel) au lieu de laisser `WheelPicker` retomber sur
  le minimum de la plage.
- **Accueil** (`HomeScreen`, était un stub) — salutation, série de
  semaines actives (réutilise `AchievementService`), séances cette
  semaine (dérivé du calendrier), dernier poids, raccourcis vers
  Workouts/Performance. Pas d'"objectif de visites" configurable
  (nécessiterait une nouvelle préférence persistée, hors périmètre —
  la demande disait "ce que tu veux").

## 20. Corrections rapides post-refonte

Quatre bugs signalés après coup, corrigés directement (pas de plan
nécessaire, périmètre trivial et bien défini) :

- **Icône profil qui chevauchait la barre du haut** — la marge réservée
  (`spacing.xxl`) était inférieure à l'espace réel occupé par le
  bouton (décalage + taille d'icône). Remplacé par une constante
  exportée `PROFILE_HEADER_BUTTON_CLEARANCE` (calculée dans
  `ProfileHeaderButton.tsx` à partir des mêmes valeurs que le bouton
  lui-même), appliquée partout où le bouton apparaît — une seule
  source de vérité au lieu de quatre marges magiques dupliquées.
- **Bordure résiduelle du sélecteur ovale en dark mode** —
  `@react-native-segmented-control/segmented-control` (iOS) a son
  propre rendu clair/sombre basé sur le thème **du système**,
  indépendant du thème choisi **dans l'app**. Corrigé en forçant
  `appearance={mode}` (le mode réel de l'app) sur le composant.
- **Noms d'achievement bruts affichés** (`BODY_TRACKING`,
  `STRENGTH_VOLUME`) — `PerformanceScreen`'s `MyDataTab` affichait
  `achievement.category` (l'enum backend) au lieu de le traduire.
  La table de traduction par catégorie a été mutualisée
  (`ACHIEVEMENT_CATEGORY_LABEL_KEYS` dans `achievementService.ts`,
  auparavant dupliquée localement dans `AchievementsScreen.tsx`) pour
  éviter que ce genre d'oubli se reproduise à un autre endroit.
- **Graphique d'évolution** — courbe lissée (interpolation
  Catmull-Rom → Bézier cubique dans `LineChart.tsx`, au lieu de
  segments droits), description explicative sous chaque métrique de
  progression (nouvelles clés `metric*Description`), labels de dates
  sous l'axe des abscisses (première/dernière valeur) en plus des
  unités déjà affichées sur l'axe des ordonnées.

## 21. Sélecteur musculaire 2D (silhouette avant/arrière)

Alternative validée par l'utilisateur à un modèle 3D pivotable (hors
de portée sans asset 3D humain segmenté par muscle ni pipeline
three.js dans cette session). Le schéma `Muscle` avait déjà des champs
`frontPositionX/Y`/`backPositionX/Y` (posés à l'étape 1, jamais
remplis) — exactement le mécanisme prévu pour ça.

- **6 muscles manquants ajoutés par une nouvelle migration**
  (`013-body-map-muscles.yaml`, jamais en éditant 010/011 déjà
  appliquées ailleurs) : `FOREARMS`, `ADDUCTORS`, `ABS`, `LATS`,
  `UPPER_BACK`, `LOWER_BACK`. `BACK` (générique) reste en base pour ne
  pas perdre le sens des `exercise_muscles` déjà seedées, mais
  n'apparaît plus dans la silhouette — remplacé par les 3 groupes
  granulaires demandés, qui reçoivent en plus de vraies associations
  sur les exercices déjà seedés (`PULL_UP`→`LATS`, `DEADLIFT`→
  `LOWER_BACK`, `FARMER_WALK`→`UPPER_BACK`, `PLANK`→`ABS`) — jamais
  fabriquées pour un groupe qui n'a réellement aucun exercice
  (`ADDUCTORS` reste vide, honnête).
- **Coordonnées front/back** remplies pour les 14 muscles de la
  silhouette dans un espace `0-100 × 0-200`, exactement le `viewBox`
  du SVG dessiné à la main côté frontend (`components/BodyMap.tsx`,
  même esprit que `LineChart.tsx` — pas d'asset externe) — backend et
  frontend restent cohérents par construction, sans fichier d'assets
  à synchroniser.
- **Classement par groupe musculaire** — nouvelle classe pure
  `com.gymio.exercise.MuscleMatchRanking` (déterministe, testée comme
  `RulesEngine`/`MuscleMatchRanking`) : un tap = "principal" (intention
  `PRIMARY`), un second tap sur le même muscle = "secondaire"
  (intention `SECONDARY`), cycle vers "aucun" au tap suivant — même
  sémantique que `cycleMuscleRole` déjà existant dans
  `CreateExerciseForm`. 5 paliers de correspondance (exact →
  sous-groupe seul, voir Javadoc de la classe), 0 = exclu. Nouvel
  endpoint `GET /api/exercises/by-muscles?main=...&sub=...`.
- **`ExercisesScreen`** : la silhouette devient la vue par défaut de
  l'onglet (remplace la rangée de `Chip` de muscles) ; un bouton
  "Rechercher par nom" ouvre une `Modal` transparente centrée (pas
  plein écran) contenant l'ancienne recherche texte + filtres de
  profil de mesure, extraite dans `NameSearchModal`.

## 22. Étape 16 — Fonctionnalités BETA (comparaison statistique + estimation inter-exercices)

Besoin.txt sections 45-47. Active pour la première fois `UserPreference`
(entité + migration 008 existaient mais aucun repository/service/contrôleur
n'y touchait — code mort depuis l'étape 1) et donne à `BetaBadge.tsx` (créé
mais jamais utilisé) son premier vrai usage.

- **Portée volontairement réduite, autorisée explicitement par le spec**
  ("au lancement, les données internes peuvent être insuffisantes... conçu
  pour supporter ultérieurement plusieurs sources") :
  - Comparaison statistique : segmentation par sexe uniquement (repli sur
    "tous les utilisateurs" si <3 pairs du même sexe, refus honnête
    `sufficientData=false` si <3 au total) — âge/poids/taille/expérience
    laissés pour une itération future.
  - Estimation inter-exercices : exercices sources = ceux réellement
    pratiqués par l'utilisateur partageant ≥1 muscle avec la cible (proxy
    pour "biomécaniquement proche", pas une modélisation précise des
    différences de machine/amplitude). Résultat = le **minimum** des
    estimations par source, jamais la moyenne — pour respecter
    littéralement "estimation de performance minimale réaliste".
  - Aucune donnée individuelle d'un autre utilisateur n'est jamais exposée,
    seulement des agrégats (moyenne, ratio moyen, tailles d'échantillon).
- **Nouveau module `com.gymio.beta`** — contient la seule requête
  délibérément cross-utilisateur de tout le backend
  (`SessionExerciseRepository.findByExercise_Id`, sans filtre `userId`),
  isolée à ce module avec un contrat Javadoc explicite : jamais de ligne
  brute identifiable en sortie, uniquement des agrégats anonymisés.
  `BetaAccessGuard` fait de la défense en profondeur côté serveur
  (`UserPreference.betaFeaturesEnabled`, erreur `beta.disabled` en 422)
  même si le frontend cache aussi l'entrée UI.
- **`UserPreference` activée** via `014-beta-toggle.yaml` (nouvelle colonne
  `beta_features_enabled`, pas de modification des migrations déjà
  appliquées) + provisionnement paresseux (`UserService.requirePreferences`,
  même pattern que `SubscriptionService.getCurrent`) : `GET`/`PUT
  /api/users/me/preferences`.
- **Bug réel trouvé en vérification manuelle** (pas par les tests Mockito à
  fixtures propres) : `Collectors.toMap(User::getId, User::getSex)` lève une
  NPE dès qu'un `sex` est `null` (champ légitimement optionnel) — masquée en
  un 401 trompeur côté client (même famille de symptôme que le bug de flush
  Hibernate de l'abonnement, étape précédente). Corrigé avec une simple
  `HashMap` remplie par boucle (`.put()` tolère les valeurs nulles),
  régression couverte par
  `ComparisonServiceTest.compare_toleratesOtherUsersWithNoSexSetWithoutThrowing`.
- **Frontend** : `Switch` BETA dans `ProfileAccountScreen.tsx` ; section
  comparaison/estimation dans `PerformanceScreen.tsx` (`EvolutionTab`),
  visible seulement quand un exercice est sélectionné et que
  `betaFeaturesEnabled` est vrai, avec un texte de mise en garde fixe dans
  les deux cas ("ne représente jamais une vérité absolue" /
  "estimation minimale réaliste, pas une prédiction exacte").

## 23. UX auth — mémorisation de session, inscription en assistant, login par pseudo, saisie de date masquée

Quatre demandes utilisateur sur le flux d'authentification, hors numérotation
des étapes officielles (l'ordre de développement section 73 s'arrête à
l'étape 16, déjà terminée).

- **Session "mémorisée"** : le token était déjà stocké dans `SecureStore` et
  restauré au démarrage (`useAuthStore.restoreSession`), mais expirait au
  bout de 60 minutes (aucun refresh token) — l'utilisateur se retrouvait
  déconnecté après ce délai même avec le token toujours en mémoire. Corrigé
  en allongeant `gymio.jwt.expiration-minutes` à 129600 (90 jours) plutôt
  que de construire un mécanisme de refresh token, hors de proportion pour
  une app mobile "rester connecté".
- **Inscription en assistant** : `RegisterScreen.tsx` devient un wizard local
  à 6 écrans (email/mot de passe → prénom/nom → genre → date de naissance →
  pseudo → taille/poids), avec `Button` "Suivant" et "Passer" sur les étapes
  optionnelles. Les écrans genre/date de naissance/mesures restent
  skippables — cohérent avec la règle déjà en place que `sex`/`birthDate`/
  `declaredLevel` ne doivent jamais être obligatoires (section 7 du besoin,
  déjà respectée par `UpdateProfileRequest`).
- **Nouveaux champs `User.firstName`/`lastName`** (migration
  `015-user-identity.yaml`, nullable comme `birthDate`/`sex` — pas de
  backfill nécessaire). `displayName` reste conceptuellement le pseudo
  (déjà labellisé "Pseudonyme" côté i18n avant même ce changement) : aucun
  renommage de colonne, juste deux colonnes ajoutées à côté.
- **Login par pseudo ou email** : `LoginRequest.email` renommé en
  `identifier` ; `AuthService.login` cherche par email normalisé puis, si
  absent, par pseudo (`findByDisplayNameIgnoreCase`). Unicité du pseudo
  vérifiée en service au moment de l'inscription
  (`existsByDisplayNameIgnoreCase`, erreur `auth.username-already-used`) —
  volontairement pas de contrainte `UNIQUE` en base, pour ne pas risquer de
  casser la migration sur des comptes de test déjà en doublon dans la base
  de dev locale (même logique de précaution que pour `beta.settingsSection`
  à l'étape 16).
- **Saisie de date masquée** : nouveau composant réutilisable
  `components/DateInput.tsx` — clavier numérique, ne garde que les chiffres
  tapés (max 8), affiche `jj/mm/aaaa` au fur et à mesure, ne remonte une
  date ISO au parent qu'une fois les 8 chiffres saisis. Remplace le
  `TextInput` brut `AAAA-MM-JJ` dans `ProfileIdentityScreen.tsx` (c'est là
  que le problème avait été signalé) et sert aussi à l'étape "date de
  naissance" du nouvel assistant. Piège évité : resynchroniser l'état
  interne depuis la prop `value` à chaque frappe aurait effacé les chiffres
  tapés dès qu'une date incomplète renvoie `null` au parent — la
  resynchronisation n'a lieu que si `value` est une date externe complète
  et différente de ce que le champ a lui-même produit.
- **`AuthService` dépend maintenant de `UserService`** (nouveau paramètre
  constructeur) pour réutiliser `recordBodyMeasurement` telle quelle après
  l'inscription si `weightKg`/`heightCm` sont fournis — pas de duplication
  de la logique de mesure entre les deux services.

## 24. KAN-60 : enregistrement des séries hors ligne, décisions

La file locale côté app (`sessions/offlineSetQueue.ts`, `network/useNetworkStatus.ts`)
existait déjà (commit 08a689b). Ce ticket rend le backend sûr face au rejeu de cette
file, sans changer le contrat pour les clients existants.

- **Idempotence par `clientRequestId`** : `CreateSetRequest` accepte un UUID
  optionnel généré par l'app au moment de la saisie. Nouvelle colonne
  `sets.client_request_id` (migration 027) avec contrainte unique
  `(session_exercise_id, client_request_id)`. Si la même valeur revient, le
  backend renvoie la série existante (HTTP 200) au lieu d'en créer une
  deuxième (HTTP 201 sinon). Cas couvert : la requête arrive au serveur mais
  la réponse est perdue, la file la rejoue à la reconnexion.
- **Le rejeu est vérifié avant le statut de la séance** : une série déjà
  enregistrée reste renvoyée même si la séance a été terminée entre-temps,
  sinon la file resterait bloquée sur un 422 pour une donnée déjà sauvée.
- **`performedAt` fourni par l'app** (optionnel, création uniquement) : une
  série saisie hors ligne garde l'heure où elle a été faite et non l'heure de
  synchronisation. Bornes : entre le début de la séance et maintenant, avec
  5 minutes de tolérance pour l'horloge du téléphone (valeur ramenée à la
  borne). Au-delà : `set.performed-at-in-future` ou
  `set.performed-at-before-session` (422). Sans valeur : `Instant.now()`
  comme avant. Une modification de série ne change jamais `performedAt`.
- **Rétrocompatibilité** : les deux champs sont nullables ; l'ancien
  constructeur à 4 champs de `CreateSetRequest` est conservé.
- **Côté app** : chaque création mise en file reçoit un `clientRequestId` et
  un `performedAt` figés, conservés si la série est modifiée avant la synchro
  (les anciennes entrées persistées sont complétées au chargement). Une
  action refusée définitivement par le backend (4xx hors 401/408/429) ne
  bloque plus toute la file : elle est retirée de la file active et gardée
  dans une liste `rejected` persistée, pour ne pas perdre la saisie.
- **Limite connue** : deux rejeux strictement simultanés du même
  `clientRequestId` violeraient la contrainte unique (500). La file rejoue en
  série, ce cas ne se produit pas en pratique.

## 25. KAN-107 : protection des médias utilisateur, décisions

- **Constat** : `/api/media/files/**` était en `permitAll`. Les noms de fichiers
  étaient déjà des UUID aléatoires (`MediaStorageService.store`), donc pas de
  faille immédiate par énumération, mais une URL qui fuit restait lisible par
  n'importe qui, sans limite de temps.
- **Option retenue : B, URLs signées à durée limitée.** Justification :
  - L'app affiche les médias via `<Image>` et `expo-video` (`useVideoPlayer`).
    Le web Expo ne transmet pas de headers sur `<img>`, et les headers du
    lecteur vidéo dépendent de la plateforme : l'option A (route JWT) aurait
    demandé de gérer le token dans chaque composant média et de casser le web.
  - Avec B, l'URL reste une URL simple : aucun composant d'affichage ne change,
    le cache image du téléphone (clé = URL) continue de marcher, donc le mode
    hors ligne n'est pas dégradé.
  - Le contrôle d'appartenance est implicite : le backend ne génère une URL
    signée que dans les réponses destinées au propriétaire (réponse d'upload,
    `GET/PUT /api/users/me*`, exercices visibles par l'utilisateur, les
    exercices perso n'étant visibles que par leur créateur).
- **Format** : `/api/media/files/<uuid>.<ext>?exp=<epoch>&sig=<hmac>` avec
  `hmac = HMAC-SHA256(secret, "gymio-media-v1:" + fichier + ":" + exp)`
  (base64url sans padding), comparaison en temps constant (`MediaUrlSigner`).
  Sans signature, signature fausse, fichier différent ou URL expirée : 403. Le
  JWT ne remplace pas la signature.
- **Expiration par fenêtre** : `exp` = fin de la fenêtre courante (1 jour) +
  TTL (7 jours). Une même image garde exactement la même URL pendant toute la
  journée, ce qui évite de re-télécharger à chaque appel. Une image déjà en
  cache sur l'appareil reste affichable hors ligne même après expiration ;
  seule une nouvelle requête réseau est refusée, et l'app reçoit alors une URL
  fraîche via l'API. Réglages : `gymio.media.url-ttl`, `gymio.media.url-window`.
- **Secret** : `GYMIO_MEDIA_SIGNING_SECRET`, à définir en prod. Par défaut le
  secret JWT est réutilisé (préfixe de domaine différent dans la donnée
  signée), pour que dev et tests n'aient rien à configurer.
- **Stockage canonique** : la base ne contient que
  `/api/media/files/<uuid>.<ext>` (sans origine ni signature). L'app renvoie
  l'URL signée absolue qu'elle a reçue, `MediaUrls.canonicalize` la réduit
  avant enregistrement (avatar, exercice perso). La migration 028 nettoie les
  URL absolues déjà stockées. Les URLs externes (médias du catalogue openGym,
  contenu public) ne sont jamais signées ni modifiées.
- **Signature au niveau contrôleur** : `ExerciseController` et
  `UserController` signent après l'appel au service, donc les caches Redis
  (`exerciseDetail`, `exerciseMuscleSearch`) ne contiennent jamais d'URL
  signée périmée.
- **Cache HTTP** : `Cache-Control: private, max-age=31536000, immutable` (était
  `public`) : les caches partagés ne gardent plus les médias.
- **Côté app** : `exerciseService` et `userService` passent les champs média
  dans `resolveOptionalMediaUrl` (préfixe l'origine de l'API, garde la
  signature).
- **Limite connue** : un utilisateur qui connaîtrait l'UUID d'un média d'autrui
  pourrait le référencer comme son propre avatar et obtenir une URL signée.
  L'UUID n'est jamais exposé à un autre utilisateur, le risque est donc
  théorique ; une table de propriété des médias le fermerait complètement.

## 26. KAN-39 : niveau global calculé, décisions

- **Calculé à la volée, jamais stocké** (`CalculatedLevelService`, package
  `user`), cohérent avec "tout est calculé à la volée". La colonne
  `users.calculated_level` existe toujours mais n'est ni lue ni écrite ; pas
  de migration Liquibase.
- **Jamais accepté en entrée** : toujours absent de `UpdateProfileRequest`,
  le niveau déclaré reste un champ séparé que le calcul ne touche pas
  (section 8 du besoin).
- **Règle v1 (historique d'entraînement)** sur les séances `COMPLETED`
  uniquement (une séance exclue des stats ou supprimée sort du calcul) :
  - moins de 6 séances : `null` (pas assez de données, l'app affiche
    "Pas encore assez de séances") ;
  - `ADVANCED` : au moins 150 séances ET au moins 365 jours entre la
    première et la dernière ;
  - `INTERMEDIATE` : au moins 36 séances ET au moins 84 jours ;
  - sinon `BEGINNER`.
  Les deux critères sont requis pour qu'un rattrapage intensif sur quelques
  semaines ne suffise pas. Seuils en constantes dans le service, à ajuster
  après retour produit.
- **Évolution prévue** : quand le niveau par exercice existera (KAN-40,
  section 9), il pourra alimenter ce calcul sans changer le contrat
  (`ExperienceLevel` ou `null` dans `GET /api/users/me`).
- **Côté app** : ligne en lecture seule "Niveau calculé" sous le niveau
  déclaré dans l'onglet Identité, avec une phrase qui rappelle qu'il ne
  remplace pas le niveau déclaré.
## 27. KAN-40 : niveau par exercice, décisions

- **Calculé à la lecture, jamais stocké** (section 10 : pas de table pour une
  donnée calculable). Aucune migration Liquibase. `ExerciseLevelService`
  lit les séries, `ExerciseLevelCalculator` (pur, testé sans Spring) fait le
  calcul.
- **Endpoints** : `GET /api/performance/exercises/{id}/level` (un exercice,
  404 si l'exercice n'est pas visible) et `GET /api/performance/exercises/levels`
  (tous les exercices avec au moins une série, triés par nom). Réponse :
  `level` (`ExperienceLevel` ou null), `basis`, `value`, `nextLevelThreshold`,
  `sessionCount`, `unavailableReason` (`NO_DATA` / `BODY_WEIGHT_REQUIRED`,
  codes traduits côté app).
- **Base de calcul = meilleure performance enregistrée** (le niveau ne baisse
  pas après une séance plus légère). Trois bases :
  `RELATIVE_STRENGTH` (meilleur 1RM Epley sur la charge externe / dernier poids
  mesuré), `MAX_REPETITIONS` (max de répétitions sur une série),
  `MAX_DURATION_SECONDS` (durée max sur une série).
- **Seuils centralisés dans `ExerciseLevelStandards`** : valeurs propres aux
  exercices de base (développé couché 0,75 / 1,25 × poids de corps, squat
  1,0 / 1,5, soulevé de terre 1,25 / 2,0, développé militaire 0,55 / 0,8,
  curl 0,4 / 0,6, tractions 5 / 12 reps, pompes 15 / 35, dips 8 / 20,
  planche 60 / 180 s). Les autres exercices (catalogue importé, exercices
  perso) prennent des seuils par défaut, première base pour laquelle il y a
  des données : ratio 0,5 / 1,0, puis 12 / 25 reps, puis 60 / 120 s. Ce sont
  des repères heuristiques, ajustables sans migration.
- **Séries au poids du corps exclues du ratio** (traction lestée, etc. :
  `bodyWeightAtSetKg` renseigné) : la charge externe n'y est qu'un lest, elles
  comptent en répétitions.
- **Séances CANCELLED ignorées** (abandonnées ou "exclues des stats"), comme
  les autres statistiques.
- **Niveau déclaré jamais modifié.** Le niveau global calculé
  (`User.calculatedLevel`) pourra s'appuyer sur `/levels` dans un ticket
  séparé.
- **App** : carte "Niveau sur cet exercice" dans l'onglet Évolution quand un
  exercice est choisi, toujours présentée comme une estimation.
## 28. KAN-62 : calories estimées, décisions

Besoin.txt section 28 (et 24/30) : calories par série, par exercice, par séance et sur une
période, toujours présentées comme une estimation.

- **Seule donnée source : `Exercise.estimatedCaloriesPerMinute`.** Aucune nouvelle colonne,
  aucune migration : tout est calculé à la volée (`com.gymio.session.CalorieEstimator`), comme
  le reste des statistiques (règle 77, une série supprimée ne compte plus).
- **Série** : `kcal/min × durée / 60`. Série en répétitions sans durée : temps d'effort supposé
  de 3 s par répétition (`CalorieEstimator.SECONDS_PER_REPETITION`). Arrondi à 0,1 kcal.
- **Pas de valeur inventée** (règle 76) : exercice sans kcal/min (ex. exercice perso) ou série
  vide → `estimatedCalories = null`, jamais `0`. Les agrégats somment les valeurs non nulles et
  valent `null` si aucune série n'est estimable.
- **API** : `estimatedCalories` ajouté à `SetResponse`, `SessionExerciseResponse` et
  `SessionDetailResponse` ; `GET /api/statistics/calories?from=yyyy-MM-dd&to=yyyy-MM-dd`
  (bornes incluses, jours UTC, séances `COMPLETED` seulement comme le calendrier d'activité,
  366 jours max, sinon `errorCode=statistics.invalid-period`).
- **Frontend** : affichage arrondi au kcal avec "≈" et "(estimation)" (clés i18n), dans
  l'en-tête de la séance, le détail d'une séance (Performance › Activité) et la carte "Ce
  mois-ci".
## 29. KAN-76 : contraintes physiques, décisions

BESOIN.md section 41. Remplace le "passthrough" de la section 17 pour les
contraintes : elles filtrent désormais réellement les exercices.

- **Collecte minimale** : table `user_physical_constraints` (migration 028),
  une ligne par zone du corps, code fermé `BodyArea` (ANKLE, KNEE, HIP,
  LOWER_BACK, SHOULDER, ELBOW, WRIST, NECK). Pas de texte libre, pas de
  gravité, pas de vocabulaire médical.
- **Consentement** : type `PHYSICAL_CONSTRAINTS` (système `consentType`
  existant, pas de nouvelle table). `PUT /api/users/me/physical-constraints`
  est refusé sans consentement (422, `errorCode`
  `privacy.physicalConstraintsConsentRequired`). Le retrait du consentement
  supprime les contraintes dans la même transaction ; l'app demande une
  confirmation avant, ce n'est jamais une suppression silencieuse.
  `activeBodyAreas` renvoie vide sans consentement (double garde).
- **Suppression** : `DELETE /api/users/me/physical-constraints`, cascade à la
  suppression du compte. **Export** : champ `physicalConstraints` dans
  `GET /api/privacy/export`.
- **Rules Engine** : `RulesEngine.excludeIncompatibleWithConstraints` retire,
  avant le scoring, tout exercice qui travaille (PRIMARY ou SECONDARY) un
  muscle chargé par une zone déclarée (`BodyArea.loadedMuscleCodes`). C'est
  un filtre dur, l'IA ne voit que ce qui reste. Avertissement
  `physical-constraint-filtered:<ZONE>` pour chaque zone qui a retiré
  quelque chose.
- **Heuristique à valider** : le catalogue ne connaît que les muscles (pas de
  posture, d'équipement ni d'articulation), donc la correspondance zone vers
  muscles est volontairement prudente (elle filtre trop plutôt que pas
  assez). Les "exercices assis" de l'exemple de BESOIN.md ne peuvent pas être
  favorisés tant que `Exercise` n'a pas de champ posture.
- **Pas de diagnostic** : l'app affiche un avis "GymIo ne pose aucun
  diagnostic médical". Les contraintes stockées ne sont pas envoyées à l'IA.
## 30. KAN-77 : séparation du dataset d'entraînement IA, décisions

Besoin section 44 (et 78 pour le consentement). Avant ce ticket la section 44 était
"respectée par absence" (section 18). Ce ticket pose l'architecture du dataset séparé sans
construire d'entraînement ni d'export.

- **Stockage séparé** : table `ai_training_samples` (migration `028`), entité
  `com.gymio.ai.dataset.TrainingSample`. Aucune clé étrangère vers `users`,
  `workout_sessions` ou `exercises` : un échantillon est une copie, jamais une vue sur les
  tables métier. Le code opérationnel ne lit jamais cette table.
- **Pseudonymisation** : `contributor_key` = HMAC-SHA256(`gymio.ai-dataset.pseudonymization-secret`,
  id utilisateur). Sans le secret, le dataset ne peut pas être rejoint à `users`. Changer le
  secret casse la purge des anciens échantillons : purger la table avant toute rotation.
- **Minimisation** : la charge utile (`payload`, JSON versionné par `format_version`) ne
  contient que la durée en minutes, les codes d'exercices du catalogue (`CUSTOM` pour un
  exercice créé par l'utilisateur), l'ordre, le repos prévu, et par série répétitions /
  durée / charge externe. Ni id, ni nom de workout, ni notes, ni poids de corps, ni horodatage
  exact (`collected_on` au jour près).
- **Consentement** : code `AI_TRAINING` dans la table `consents` existante (pas de nouvelle
  table). Collecte seulement si `gymio.ai-dataset.enabled=true` **et** secret configuré
  **et** consentement accordé. Désactivé par défaut.
- **Découplage par événements** : `WorkoutSessionService.complete` publie
  `SessionCompletedEvent` ; `TrainingDatasetListener` collecte en `AFTER_COMMIT`, dans sa
  propre transaction (`REQUIRES_NEW`), et avale toute erreur : une panne du dataset ne peut
  jamais faire échouer la fin d'une séance. `PrivacyService` publie `ConsentRevokedEvent`
  (retrait d'un consentement accordé) et `AccountDeletionEvent` (avant `delete(user)`),
  traités de façon synchrone : le retrait de `AI_TRAINING` ou la suppression du compte purge
  tous les échantillons de l'utilisateur dans la même transaction.
- **Frontend** : toggle "Amélioration de l'IA" (`AI_TRAINING`) dans `PrivacyTab`, textes en
  i18n.
- **Non couvert ici** : export du dataset pour un entraînement, suppression d'un échantillon
  quand la séance source est supprimée ou exclue des statistiques (la copie reste tant que le
  consentement est actif), durée de conservation. Décisions produit à prendre avant d'activer
  la collecte en production.

## 31. KAN-75 : programme multi-jours, décisions

BESOIN.md section 42 : l'utilisateur peut accepter, modifier, régénérer et
sauvegarder le programme proposé par le Workout Builder.

- **Un jour = un workout normal.** Nouveau module `com.gymio.program`
  (tables `programs` et `program_days`, migration `035-programs.yaml`).
  `ProgramService.create` crée chaque jour via `WorkoutService.create`, qui
  vérifie déjà la visibilité des exercices : rien n'est dupliqué, et chaque
  jour se lance, se modifie et apparaît dans la liste des workouts comme
  les autres. Création transactionnelle : un exercice invalide annule tout
  le programme. Nom d'un jour par défaut : `<programme> · Jour N`.
- **Suppression** : supprimer un programme garde ses workouts (ils peuvent
  déjà avoir des séances). Supprimer le workout d'un jour retire seulement
  ce jour (`ON DELETE CASCADE` sur `program_days.workout_id`).
- **Régénérer** : `WorkoutBuilderRequest.variationSeed` (0 ou absent =
  proposition de base). Chaque incrément décale tout le programme d'un bloc
  d'exercices dans la liste classée par le Rules Engine. Les candidats
  restent ceux validés par le Rules Engine (contraintes physiques
  comprises), l'IA ne fait toujours que réordonner.
- **Modifier** : la réponse du builder expose `alternatives` (les 40
  premiers candidats classés). Le frontend édite une copie locale
  (`workouts/programDraft.ts`, fonctions pures testées) : retirer, monter,
  descendre, remplacer, ajouter un exercice, supprimer un jour. Pas d'appel
  serveur avant la sauvegarde.
- **Accepter** = sauvegarder la proposition telle quelle. Les jours vides
  sont ignorés à la sauvegarde.
- Endpoints : `GET/POST /api/programs`, `GET/DELETE /api/programs/{id}`.
## 32. KAN-71 : modèle musculaire 3D, décisions

- **Modèle fait dans Blender** (`tools/body-model/`) : un script Blender
  construit une silhouette stylisée, un objet par groupe musculaire nommé
  par son code métier (les 14 muscles de la silhouette 2D + `CORE` pour
  les obliques), `BODY` pour le reste. Le `.blend` est versionné pour être
  retouché à la main, le script sait réexporter depuis le `.blend`.
- **Format app** : `bodyModelData.ts` généré (positions Float32 et indices
  Uint16 en base64, normales recalculées côté app). Pas de chargement de
  fichier ni de GLTFLoader : fonctionne pareil sur iOS, Android et web,
  sans `TextDecoder` ni lecture d'asset.
- **Rendu** : `expo-gl` + `three` (`components/body3d/Body3DView.tsx`).
  Rendu à la demande uniquement (rotation, changement de couleur), aucune
  boucle continue. Glisser = rotation (inclinaison limitée), tap =
  sélection par raycast. Logique pure testée dans `bodyModel.ts`.
- **Intégration** : dans Performance, la vignette "Analyse musculaire"
  ouvre une modale 3D colorée par volume pondéré sur 30 jours (même
  échelle que les jauges), un tap sur un muscle affiche séances, séries et
  volume. La silhouette 2D reste le sélecteur principal (Exercices,
  Workout Builder).
- `expo-gl` est un module natif : il faut un nouveau build de développement
  (comme pour `expo-notifications`).

## 33. KAN-99 : Apple Santé (HealthKit) et config EAS ramenées de `main`

Code repris de `main` (commits `eb79b44` et `d31d907`, cherry-pick) sur `vfg`.
L'écran `ProfileHealthScreen` est accessible depuis une icône coeur dans l'en-tête
du profil, uniquement sur iOS. L'import du poids respecte le consentement
`BODY_DATA` (KAN-106) : sans accord, la même carte de consentement que dans
Mensurations s'affiche, l'import n'est jamais un accord implicite.


- **Package** `@kingstinct/react-native-healthkit` (MIT, TypeScript,
  moteur Nitro Modules) + son plugin de config Expo — choisi plutôt que
  l'alternative plus ancienne `react-native-health` car son plugin
  s'intègre nativement à `app.json` (`ios.bundleIdentifier` +
  entitlement `com.apple.developer.healthkit` posés automatiquement).
  Toutes les fonctions HealthKit (`healthKitService.ts`) ne s'exécutent
  que sur iOS (`Platform.OS === "ios"`) et via `import()` dynamique
  seulement — jamais d'import statique — pour ne jamais toucher le
  module natif sur Android.
- **⚠️ Conséquence majeure pour la suite du développement** : dès
  qu'un module natif hors du socle fixe d'Expo Go est ajouté au projet,
  **toute l'app** doit désormais tourner via un dev client (`expo-dev-
  client`, déjà ajouté aux dépendances) plutôt que dans l'app Expo Go —
  pas seulement pour tester Apple Santé, pour tout développement futur.
  `eas.json` (profils `development`/`preview`/`production`) a été créé
  en conséquence.
- **⚠️ Cette machine est sous Windows** : aucune compilation iOS locale
  possible (pas de Xcode/macOS). Seul le service cloud EAS Build
  (`eas build --platform ios`) peut produire un build iOS depuis cette
  machine — nécessite un compte Expo (`eas login`) et un compte Apple
  Developer Program (obligatoire pour l'entitlement HealthKit).
- **⚠️ Données réelles = iPhone physique requis** : le simulateur iOS a
  une appli Santé qui ne contient jamais de vraies données utilisateur.
  Tester une vraie synchronisation nécessite un build installé sur un
  iPhone physique.
- **Lecture seule** : seuls le nombre de pas
  (`HKQuantityTypeIdentifierStepCount`) et le poids
  (`HKQuantityTypeIdentifierBodyMass`) sont lus ; l'app n'écrit jamais
  dans Apple Santé (`NSHealthUpdateUsageDescription` volontairement
  désactivée dans le plugin de config, `background: false` — pas de
  livraison en arrière-plan, non utilisée).
- **Import du poids** réutilise `BodyMeasurementRequest.measuredAt`
  (`Instant` optionnel, déjà présent côté backend mais jamais exposé
  côté frontend avant ce changement) pour enregistrer la vraie date de
  la mesure Apple Santé plutôt que "maintenant".
- **Consentement réutilisé, pas dupliqué** : le type de consentement
  générique `HEALTH_DATA` existait déjà (aujourd'hui dans `tabs/PrivacyTab.tsx`,
  textes i18n déjà présents avant cette session) sans jamais être
  déclenché nulle part. Autoriser l'accès HealthKit sur le nouvel écran
  `ProfileHealthScreen` enregistre aussi ce consentement — le retirer
  reste possible uniquement depuis Profil > Confidentialité, pas de
  deuxième bascule créée pour ce cas précis.
- **Honnêteté sur la vie privée** : HealthKit ne permet jamais à une
  application de savoir si l'accès en LECTURE a été accordé ou refusé,
  seulement que la demande a été faite (`AuthorizationRequestStatus`).
  `ProfileHealthScreen` le dit explicitement plutôt que d'afficher un
  faux badge "connecté", et renvoie vers Réglages > Confidentialité et
  sécurité > Santé si rien ne s'affiche.

## 34. KAN-108 : purge des comptes inactifs, décisions

- **Activité** : nouvelle colonne `users.last_active_at` (migration 036, valeur de
  départ = date de la migration pour les comptes existants). Elle est mise à jour à
  l'inscription, à la connexion et sur `GET /api/auth/me`, que l'app appelle à
  chaque démarrage. La connexion seule ne suffit pas : les tokens durent 90 jours.
  `UserActivityService` écrit au plus une fois par jour et par utilisateur, dans sa
  propre transaction, et n'échoue jamais (une panne ne bloque pas une connexion).
- **Cycle** (`InactiveAccountPurgeService`, job quotidien à 03:30 UTC) :
  1. inactif depuis `retention - notice-period` et pas encore prévenu : prévenance
     envoyée une seule fois, date stockée dans `inactivity_notice_sent_at` ;
  2. inactif depuis `retention` ET prévenu depuis au moins `notice-period` :
     suppression par le même chemin que la suppression demandée par l'utilisateur
     (`PrivacyService.deleteInactiveAccount`, événement `AccountDeletionEvent` puis
     cascades). Un compte jamais prévenu n'est jamais supprimé.
  Toute activité remet `inactivity_notice_sent_at` à NULL : le cycle repart à zéro.
- **Config** `gymio.privacy.inactive-accounts` : `enabled` (défaut true),
  `retention` (défaut 1095d), `notice-period` (défaut 30d), `cron`,
  `excluded-emails` (compte démo `admin@gymio.app`). Durées à confirmer côté
  produit, la politique de confidentialité doit reprendre les mêmes valeurs.
- **E-mail** : derrière l'interface `NotificationSender`, implémentée par
  `EmailNotificationSender` qui passe par l'`EmailSender` de l'app (Resend ; seulement
  loggé sans `RESEND_API_KEY`). Textes `mail.inactivity.*` dans `messages_fr.properties`.

## 35. KAN-109 : export complet des données, décisions

- `GET /api/privacy/export` passe en `formatVersion` 2 et est construit par
  `DataExportService` (sorti de `PrivacyService`). Ajouts :
  - `sessionDetails` : chaque séance avec ses exercices et séries (charge,
    répétitions, durée, distance, matériel, calories estimées), du plus ancien au
    plus récent. Les noms d'exercices sont chargés une seule fois pour tout
    l'export ;
  - `customExercises` : les exercices créés par l'utilisateur, au format du
    détail d'exercice ;
  - `media` : avatar, photos et vidéos des exercices perso, avec nom de fichier,
    usage, type, taille, date du fichier et URL de téléchargement. Jamais le
    binaire. Les URL sont signées pour le demandeur seulement (KAN-107), l'app les
    rend absolues avant de partager le JSON. Les médias externes du catalogue ne
    sont pas listés.
- `sessions` garde les résumés de la version 1 pour ne rien casser.
- **Abonnement** : aucune donnée d'abonnement n'existe sur `vfg` (module sur `v2`),
  donc pas de section. À ajouter au merge de `v2` (KAN-82).

## 36. Seuils de niveau par exercice sur les codes openGym (suite de KAN-40)

Les seuils de KAN-40 étaient rangés par code des exercices seedés à la main
(`BENCH_PRESS`, `SQUAT`...). Depuis la migration 020, ces exercices n'existent plus
hors dev : le catalogue réel est celui d'openGym (`OG_<id>_<slug>`), qui retombait
donc toujours sur les seuils par défaut. `ExerciseLevelStandards.BY_CODE` associe
maintenant les équivalents exacts openGym aux mêmes seuils (développé couché barre,
squat complet barre, soulevé de terre classique et sumo, développé militaire barre
assis et debout, curl barre et barre EZ, tractions, chin-up, pompes, dips). Les
variantes (haltères, assisté, incliné...) gardent les seuils par défaut. Aucun
exercice openGym n'est un gainage simple : `PLANK` reste uniquement pour l'ancien
code. Un test vérifie que chaque code associé existe bien dans l'import 017.

## 37. Connexion Apple + Google natif : décisions

- **Apple** (`com.gymio.auth.apple`), mêmes règles que Google (KAN-30) : compte retrouvé par
  `apple_subject`, sinon lié à un compte existant de même e-mail vérifié, sinon créé avec un mot
  de passe aléatoire. L'ID token est vérifié localement contre le JWKS d'Apple (audience =
  bundle id `com.gymio.app`, issuer `https://appleid.apple.com`). Apple n'envoie le nom et
  l'e-mail qu'à la première autorisation : l'app transmet le nom tout de suite, le backend le
  garde à la création.
- **Révocation à la suppression du compte** (guideline App Store 5.1.1(v)) : à la première
  connexion, le code d'autorisation est échangé contre un refresh token (`apple_refresh_token`),
  révoqué par `AppleAccountDeletionListener` sur `AccountDeletionEvent` (suppression par
  l'utilisateur et purge des inactifs). Best effort : un échec côté Apple ne bloque jamais la
  suppression. Nécessite la clé `.p8` dans `APPLE_PRIVATE_KEY` (Render) ; sans elle la
  connexion marche, seule la révocation est sautée. Team ID et Key ID ne sont pas secrets et ont
  une valeur par défaut dans `application.yml`.
- **Google natif** : `@react-native-google-signin/google-signin` (version gratuite). Le
  `webClientId` vient du backend (`/auth/google/config`), donc l'audience de l'ID token reste
  le client Web déjà vérifié par `JwksGoogleIdTokenVerifier` : aucun changement backend. Sur iOS
  il faut en plus un client OAuth iOS (`EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`) ; `app.config.js`
  n'ajoute le plugin Google qu'avec cette variable, sinon le prebuild échouerait. Sans config,
  le bouton garde l'avis "bientôt disponible".
- **Suppression d'un compte Google/Apple** : leur mot de passe est aléatoire, donc inconnu de
  l'utilisateur, qui ne pouvait pas supprimer son compte. `DeleteAccountRequest` accepte
  maintenant `confirmation = "SUPPRIMER"` à la place du mot de passe quand le compte est lié à
  Google ou Apple (`UserSummaryResponse.socialLogin`, utilisé par l'app pour changer le champ).
- `SocialDisplayNames` : génération du pseudo par défaut extraite de `GoogleAuthService`,
  partagée avec Apple.

## 38. iOS uniquement : liens des e-mails en deep links

Décision (nov. 2026) : la version web est abandonnée, GymIo cible iOS. Le backend reste sur
Render, la web app Vercel n'est plus nécessaire.

- Les liens des e-mails (confirmation d'adresse, mot de passe oublié, avis d'inactivité)
  pointaient vers des pages de la web app. Ils ouvrent maintenant l'app iOS par son URL scheme :
  `gymio://app/verify-email?token=...` et `gymio://app/reset-password?token=...`
  (`GYMIO_APP_BASE_URL=gymio://app`, valeur par défaut, `"scheme": "gymio"` dans `app.json`).
- Côté app, `subscribeToAccountLinks` (`auth/accountLink.ts`) lit le lien au démarrage
  (`Linking.getInitialURL`) et pendant l'exécution (événement `url`), puis réutilise l'écran
  `AccountLinkScreen` déjà existant pour le web : aucun nouvel écran.
- Parsing d'URL fait à la main : les polyfills `URL` / `URLSearchParams` de React Native sont
  incomplets.
- Limite connue : un scheme custom n'est pas cliquable dans tous les clients mail (Apple Mail
  oui, certains webmails non). Le lien est aussi écrit en clair dans le mail. La solution propre
  est les Universal Links (`https://<domaine>/verify-email?...` + fichier
  `apple-app-site-association` servi par ce domaine), qui demandent un nom de domaine. Le
  parseur accepte déjà les liens https avec les mêmes chemins.
- Le code web (`.web.tsx`, `vercel.json`, bouton Google web) n'est pas supprimé : il ne gêne
  pas le build iOS.
