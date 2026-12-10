# GymIo : app (frontend)

App iPhone de GymIo, en Expo / React Native et TypeScript. Elle affiche et saisit les données ;
les règles métier et les calculs restent dans l'API (voir [../backend/README.md](../backend/README.md)).

Pour tout lancer en local (base, API et app), voir [../LANCER_EN_LOCAL.md](../LANCER_EN_LOCAL.md).

## Stack

| Brique | Rôle |
|---|---|
| Expo SDK 58 / React Native | app iOS (build avec EAS) |
| TypeScript | tout le code |
| React Navigation | onglets et piles d'écrans |
| TanStack Query | appels API, cache, persistance du cache sur le téléphone |
| Zustand | état local (session de connexion, séance en cours, file hors ligne) |
| i18next | textes, français uniquement pour l'instant (`fr-FR`) |
| three.js + expo-gl | modèle 3D des muscles |
| Jest | tests unitaires |
| Playwright | tests de parcours sur la version web d'Expo |

## Organisation du code

Le code est rangé par domaine dans `src/` :

| Dossier | Contenu |
|---|---|
| `auth/` | accueil, connexion Apple et Google, inscription, CGU |
| `home/` | onglet Accueil (activité, séries de jours, records) |
| `workouts/` | onglet Workouts : liste, exemples, création, fiche avant de lancer |
| `sessions/` | séance en cours, enregistrement des séries, file d'attente hors ligne |
| `exercises/` | onglet Exercices : recherche par nom ou par muscle, fiche exercice |
| `performance/` | onglet Performance : stats, évolution, records, succès |
| `profile/` | onglet Profil : identité, mensurations, réglages, confidentialité |
| `components/` | composants partagés (boutons, cartes, contrôle segmenté, graphiques) |
| `components/body3d/` | modèle 3D des muscles et ses données (`bodyModelData.ts`, généré depuis `tools/body-model/`) |
| `components/motion/` | animations réutilisables |
| `services/` | un fichier par ressource de l'API (`apiClient.ts` gère le JWT et les erreurs) |
| `theme/` | `tokens.ts` (couleurs, rayons, espacements, typographie) et le thème clair / sombre |
| `i18n/` | `fr-FR.ts`, tous les textes de l'app |
| `utils/`, `hooks/`, `network/` | formatage des nombres et dates, hooks partagés, état du réseau |

## Conventions

- Couleurs, rayons, espacements et tailles de texte viennent de `theme/tokens.ts`, jamais de
  valeurs en dur.
- Tous les textes passent par `fr-FR.ts`, au tutoiement. Un test échoue si « vous », « votre »
  ou « vos » apparaissent hors des textes légaux.
- Une donnée qui n'existe pas encore ne s'affiche jamais comme un 0 : on affiche un état vide
  avec une action.
- Les nombres et les dates s'affichent au format français via `utils/format.ts`.
- Plus de temps de repos dans la séance (décision du 04/12/2026) : `useRestTimerStore` et `RestTimerCard` ne sont plus jamais démarrés, ils peuvent être supprimés.

## Variables d'environnement

Copier [`.env.example`](.env.example) en `.env` :

| Variable | Rôle |
|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | URL de l'API (en local : IP de ta machine sur le Wi-Fi) |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | client Google iOS ; vide = la connexion Google affiche « bientôt disponible » |

Les builds EAS (`eas.json`) définissent ces variables eux-mêmes et pointent sur l'API de prod.

## Commandes

```bash
npm install
npx expo start --dev-client   # lancer l'app sur l'iPhone (build de développement requis)
npm run typecheck             # vérifier les types
npm test                      # tests unitaires
npm run e2e                   # tests de parcours (voir e2e/README.md)
```

## Builds

| Profil `eas.json` | Pour quoi |
|---|---|
| `development` | build de développement, à installer une fois sur l'iPhone |
| `preview` | build interne installable sans store |
| `production` | build pour TestFlight et l'App Store, toujours depuis `main` |

```bash
npx eas build -p ios --profile development
npx eas build -p ios --profile production --auto-submit
```

Un nouveau build n'est nécessaire que si un module natif ou `app.json` change ; le reste se
recharge directement.
