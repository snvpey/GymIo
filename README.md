# GymIo

App iPhone de suivi de musculation, pensée d'abord pour les débutants en salle.

On choisit ou on crée un workout, on enregistre ses séries pendant la séance, puis on retrouve
son historique, ses records, son poids et les muscles qu'on a travaillés.

Deux choses la différencient des autres apps de suivi :

- **Comprendre ce que tu travailles.** Un corps en 3D affiche chaque groupe musculaire (muscle
  principal en rouge, secondaire en orange). On s'en sert pour chercher un exercice, composer un
  workout et analyser ses performances.
- **Respect des données.** Les données personnelles ne servent qu'à faire marcher l'app, avec un
  consentement explicite par finalité. Export complet et suppression du compte depuis l'app.

L'app est en français et sort d'abord sur iOS.

## Fonctionnalités

- Connexion avec Apple ou Google
- Workouts personnels et exemples prêts à l'emploi
- Séance en cours : séries, répétitions, charge, chrono, reprise d'une séance interrompue,
  enregistrement hors ligne
- Catalogue d'environ 1 300 exercices, avec recherche par nom ou par muscle sur le modèle 3D
- Historique des séances et de chaque exercice
- Performance : records, volume, évolution du poids, mensurations, achievements
- Intégration Apple Santé (lecture du poids)
- Thèmes clair et sombre
- Confidentialité : consentements, export des données, suppression du compte

## Stack

| Partie | Technos |
|---|---|
| App | Expo / React Native, TypeScript, React Navigation, TanStack Query, Zustand, three.js via expo-gl |
| API | Java 17, Spring Boot, Spring Security (JWT), Spring Data JPA, Liquibase |
| Données | PostgreSQL, Redis (cache), stockage objet compatible Supabase Storage pour les médias |
| E-mails | Resend (préavis de suppression des comptes inactifs) |
| Modèle 3D | Blender (base MakeHuman CC0), voir `tools/body-model/` |

## Structure du repo

```
backend/        API Spring Boot (code par module métier, migrations Liquibase)
frontend/       App Expo / React Native
  src/          Écrans et logique, rangés par domaine (auth, workouts, sessions, performance...)
  e2e/          Tests Playwright sur la version web d'Expo
docs/legal/     CGU et politique de confidentialité
tools/          Script et fichiers du modèle 3D du corps
docker-compose.yml   Postgres et Redis pour le développement local
```

## Lancer le projet en local

Guide complet, avec Windows et les problèmes fréquents : [LANCER_EN_LOCAL.md](LANCER_EN_LOCAL.md).
Détails par partie : [backend/README.md](backend/README.md) et [frontend/README.md](frontend/README.md).

### Prérequis

- Docker
- Java 17
- Node.js 20 ou plus récent
- Un compte Expo (gratuit) pour builder l'app de développement

### 1. Base de données et cache

```bash
docker compose up -d
```

Postgres écoute sur le port **5433** (utilisateur, mot de passe et base : `gymio`), Redis sur le
port 6379.

### 2. API

```bash
cd backend
cp .env.example .env           # puis remplir au moins GYMIO_JWT_SECRET
export $(grep -v '^#' .env | xargs)
./mvnw spring-boot:run         # profil "dev" par défaut
```

Sous Windows : `.\mvnw.cmd spring-boot:run`, avec les variables définies dans le terminal.

- API : `http://localhost:8080/api`
- Swagger : `http://localhost:8080/docs`
- Le profil `dev` charge un compte de démo et le catalogue d'exercices.
- Sans `RESEND_API_KEY`, les e-mails sont seulement écrits dans les logs. Le seul e-mail envoyé est le préavis de suppression des comptes inactifs : la connexion se fait uniquement avec Apple ou Google, donc plus de confirmation d'adresse ni de mot de passe oublié.
- Sans `GOOGLE_CLIENT_ID`, la connexion Google est désactivée.

Tests : `./mvnw test` (Docker doit tourner : les tests d'intégration démarrent leur propre Postgres avec Testcontainers).

### 3. App

```bash
cd frontend
npm install
cp .env.example .env           # EXPO_PUBLIC_API_BASE_URL = IP de ta machine sur le Wi-Fi
```

L'app utilise des modules natifs (Apple Santé, Sign in with Apple, Google Sign-In) : Expo Go ne
suffit pas. Il faut un build de développement, installé une fois sur l'iPhone :

```bash
npx eas build -p ios --profile development
npx expo start --dev-client
```

Ensuite, les changements de code se rechargent directement sur le téléphone.

Vérifications :

```bash
npm run typecheck
npm test
```

## Variables d'environnement

Les fichiers `backend/.env.example` et `frontend/.env.example` listent toutes les variables avec
une courte explication. Aucune vraie valeur n'est dans le repo : les fichiers `.env` sont ignorés
par git.

## Contribuer

Les issues et les pull requests sont les bienvenues. Pour un changement important, ouvre d'abord
une issue pour en discuter. Avant d'envoyer une PR : `npm run typecheck`, `npm test` et
`./mvnw test` doivent passer.

## Contact

gymio.app.support@gmail.com

## Licence

À définir.
