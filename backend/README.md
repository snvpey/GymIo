# GymIo : API (backend)

API REST de GymIo, en Java 17 et Spring Boot 3.3. C'est la source de vérité de l'app : toutes les
règles métier (calculs de volume, records, niveaux, consentements) vivent ici, pas dans le front.

Pour tout lancer en local (base, API et app), voir [../LANCER_EN_LOCAL.md](../LANCER_EN_LOCAL.md).

## Stack

| Brique | Rôle |
|---|---|
| Spring Web | API REST sous `/api` |
| Spring Security + JJWT | authentification par JWT (connexion Apple et Google) |
| Spring Data JPA (Hibernate) | accès aux données, `ddl-auto: validate` |
| Liquibase | toutes les évolutions du schéma et les données de départ |
| PostgreSQL | base de données |
| Redis (Spring Cache) | cache des exercices et des muscles |
| springdoc-openapi | Swagger sur `/docs` |
| JUnit 5 + Testcontainers | tests, avec un vrai Postgres dans Docker |

## Organisation du code

Le code est rangé par module métier (`src/main/java/com/gymio/`). Chaque module contient son
contrôleur, son service, ses entités, ses repositories et ses DTO.

| Module | Contenu |
|---|---|
| `auth` | connexion Apple et Google, JWT, sécurité, vérification du compte |
| `user` | profil, mensurations, niveau déclaré |
| `muscle` | groupes musculaires (codes `CHEST`, `BICEPS`...) |
| `exercise` | catalogue d'exercices, traductions, médias, profils de mesure |
| `workout` | workouts de l'utilisateur et leurs exercices |
| `session` | séances, séries (enregistrement hors ligne côté app avec `clientRequestId`) |
| `performance` | historique, records, progression, niveau par exercice |
| `statistics` | stats globales (fréquence, volume, activité) |
| `achievement` | paliers et succès |
| `program` | programmes multi-jours |
| `recommendation` | générateur de programme (Workout Builder) : règles fixes et score sur le catalogue, sans IA |
| `constraint` | contraintes physiques (zones à ménager), soumises à consentement |
| `privacy` | consentements, export des données, suppression du compte, purge des comptes inactifs |
| `media` | photos et vidéos, stockage Supabase en prod, URL signées |
| `notification` | e-mails (Resend) et codes SMS (Twilio, non activé en prod), avec un repli qui écrit dans les logs |
| `common` | gestion des erreurs, cache, enums partagés |

Les messages d'erreur traduits sont dans `src/main/resources/i18n/` (`messages_fr.properties`).

## Configuration

| Fichier | Profil | Utilisation |
|---|---|---|
| `application.yml` | tous | valeurs communes, lues depuis les variables d'environnement |
| `application-dev.yml` | `dev` (par défaut) | Postgres de `docker compose` sur 5433, compte de démo |
| `application-test.yml` | `test` | tests, cache désactivé |
| `application-prod.yml` | `prod` | Render : base, Redis et secrets uniquement par variables d'environnement |

Toutes les variables sont listées et expliquées dans [`.env.example`](.env.example). Aucun secret
n'est écrit dans le code : en local seul `GYMIO_JWT_SECRET` est obligatoire.

## Base de données et migrations

- Le schéma est géré uniquement par Liquibase : `src/main/resources/db/changelog/db.changelog-master.yaml`
  inclut les fichiers numérotés de `db/changelog/modules/`.
- Une migration déjà appliquée ne se modifie jamais (Liquibase vérifie leur checksum au démarrage).
  Pour changer quelque chose, ajoute un nouveau fichier avec le numéro suivant et inclus-le dans le master.
- Les données du profil `dev` (compte de démo, séances d'exemple) sont dans des changesets avec
  `context: dev` : elles ne sont jamais chargées en prod.

## Commandes

```bash
./mvnw spring-boot:run          # lancer l'API (profil dev)
./mvnw test                     # tests (Docker doit tourner pour Testcontainers)
./mvnw package -DskipTests      # construire le jar
```

Sous Windows, remplacer `./mvnw` par `.\mvnw.cmd`.

## Déploiement

L'image est construite depuis [`Dockerfile`](Dockerfile) (build Maven puis JRE 17 allégé). En prod,
Liquibase applique les nouvelles migrations au démarrage, puis le service attend que
`GET /api/privacy/policy-version` réponde.
