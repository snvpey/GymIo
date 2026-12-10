# Lancer GymIo en local

Ce guide fait tourner toute la stack sur ta machine : Postgres et Redis dans Docker, l'API Spring
Boot, puis l'app sur un iPhone. Compte environ 15 minutes la première fois.

## 1. Prérequis

| Outil | Version | Pour quoi |
|---|---|---|
| Docker Desktop | récent | Postgres et Redis |
| Java (JDK) | 17 | l'API Spring Boot |
| Node.js | 20 ou plus | l'app Expo |
| Compte Expo | gratuit | builder l'app de développement |
| iPhone | iOS récent | lancer l'app (Expo Go ne suffit pas) |

Maven n'a pas besoin d'être installé : le repo fournit `mvnw` / `mvnw.cmd`.

## 2. Récupérer le code

```bash
git clone https://github.com/snvpey/GymIo.git
cd GymIo
```

## 3. Base de données et cache

```bash
docker compose up -d
```

- Postgres 16 sur le port **5433** (utilisateur `gymio`, mot de passe `gymio`, base `gymio`).
  Le port 5433 évite un conflit avec un Postgres déjà installé sur 5432.
- Redis 7 sur le port 6379.
- Les données restent dans des volumes Docker entre deux redémarrages.

## 4. API (backend)

```bash
cd backend
cp .env.example .env
```

Dans `.env`, remplis au moins `GYMIO_JWT_SECRET` (une chaîne d'au moins 32 caractères). Le reste
peut rester vide en local.

Lancer l'API :

```bash
# macOS / Linux
export $(grep -v '^#' .env | xargs)
./mvnw spring-boot:run
```

```powershell
# Windows (PowerShell)
Get-Content .env | Where-Object { $_ -match '^[A-Z]' } | ForEach-Object {
  $name, $value = $_ -split '=', 2
  if ($value) { Set-Item "env:$name" $value }
}
.\mvnw.cmd spring-boot:run
```

Au démarrage, Liquibase crée le schéma et charge le catalogue d'exercices. Le profil `dev` (par
défaut) ajoute un compte de démo avec des séances déjà enregistrées.

Vérifier que l'API répond :

- `http://localhost:8080/api/privacy/policy-version` doit renvoyer une version
- Swagger : `http://localhost:8080/docs`

## 5. App (frontend)

```bash
cd frontend
npm install
cp .env.example .env
```

Dans `frontend/.env`, mets l'IP de ta machine sur le Wi-Fi (le téléphone doit être sur le même
réseau) :

```
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.10:8080/api
```

Pour trouver l'IP : `ipconfig` sous Windows (ligne « Adresse IPv4 »), `ipconfig getifaddr en0` sur macOS.

### Première fois : build de développement

L'app utilise des modules natifs (Apple Santé, Sign in with Apple, Google Sign-In), donc il faut
un build de développement installé sur l'iPhone :

```bash
npx eas login
npx eas device:create                       # enregistre ton iPhone, une seule fois
npx eas build -p ios --profile development  # build dans le cloud, ~15 min
```

Installe le build depuis le lien que donne EAS.

### Ensuite, à chaque fois

```bash
npx expo start --dev-client
```

Scanne le QR code avec l'iPhone. Les changements de code se rechargent directement. Un nouveau
build n'est nécessaire que si un module natif ou `app.json` change.

## 6. Vérifier que tout marche

| Commande | Où | Ce que ça vérifie |
|---|---|---|
| `npm run typecheck` | `frontend/` | types TypeScript |
| `npm test` | `frontend/` | tests unitaires (Jest) |
| `npm run e2e` | `frontend/` | parcours complets sur la version web (voir `frontend/e2e/README.md`) |
| `./mvnw test` | `backend/` | tests backend (Docker doit tourner : les tests d'intégration lancent leur propre Postgres avec Testcontainers) |

## Problèmes fréquents

| Symptôme | Cause probable | Solution |
|---|---|---|
| L'API ne démarre pas : `GYMIO_JWT_SECRET` | variable absente | la définir dans `.env` et la charger dans le terminal |
| `Connection refused` sur 5433 | Docker pas lancé | `docker compose up -d` |
| L'app tourne en boucle au chargement | mauvaise IP dans `frontend/.env` | mettre l'IP Wi-Fi de la machine, même réseau que l'iPhone |
| L'iPhone n'atteint pas l'API | pare-feu Windows | autoriser Java sur les réseaux privés |
| « Accès bloqué » avec Google | client Google pas configuré | laisser `GOOGLE_CLIENT_ID` vide en local, utiliser Apple ou le compte démo |
| Les e-mails n'arrivent pas | normal en local | sans `RESEND_API_KEY`, ils sont écrits dans les logs de l'API |

## Arrêter

```bash
docker compose down        # garde les données
docker compose down -v     # efface aussi les données
```
