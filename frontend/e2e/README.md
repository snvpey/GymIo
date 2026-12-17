# Tests E2E (Playwright, Expo web)

Parcours couverts, sur le build web de l'app (Chromium, viewport mobile) contre le vrai backend :

| Fichier | Parcours |
| --- | --- |
| `auth.spec.ts` | inscription complète par l'UI (7 étapes) + CGU + déconnexion ; e-mail déjà utilisé ; connexion via le compte démo (dev) |
| `session.spec.ts` | démarrer une séance ; ajouter / modifier / supprimer une série ; exercice non réalisé (aucune série, pas une série à 0) ; consultation Performance |
| `account.spec.ts` | export des données (Profil > Confidentialité) ; suppression du compte (Profil > Compte) |

Les données de départ (utilisateur, workout de 2 exercices du catalogue) sont créées par l'API
(`support/api.ts`), et chaque test vérifie dans le backend (source de vérité) ce qui a été
enregistré. Chaque test utilise un utilisateur neuf (`e2e.<suffixe>@gymio.test`).

## Lancer

```bash
# 1. Base + cache
docker compose up -d            # à la racine du repo

# 2. Backend (profil dev : seed du catalogue + compte démo admin@gymio.app)
cd backend && ./mvnw spring-boot:run

# 3. Tests (Playwright démarre lui-même `expo start --web` sur :8081)
cd frontend
npm ci
npx playwright install chromium   # une seule fois
npm run e2e                       # ou npm run e2e:ui
```

Variables utiles :

- `E2E_API_URL` (défaut `http://localhost:8080/api`) : doit correspondre à `EXPO_PUBLIC_API_BASE_URL`.
- `E2E_BASE_URL` (défaut `http://localhost:8081`) : URL du build web.
- `E2E_SKIP_DEMO_LOGIN=1` : saute le test du compte démo (base sans seed dev).

## Captures sur toutes les tailles d'iPhone (GYM-194)

`screens.spec.ts` ouvre chaque écran principal sur 7 tailles d'iPhone (SE, 13 mini, 14, 16, 17 Pro,
16 Plus, 17 Pro Max), en thème clair et sombre, et enregistre une capture par écran dans
`test-results/screens/<iPhone>-<thème>/`. Il vérifie aussi que rien ne dépasse en largeur et que
l'API simulée répond à tous les appels.

Pas besoin du backend : `support/mockApi.ts` répond à la place de l'API (compte neuf, profil rempli,
aucune séance).

```bash
cd frontend
npx playwright test --project=iphone-screens
```

Limite : c'est le rendu web (Chromium), pas iOS. Les polices, `adjustsFontSizeToFit` (ignoré sur le
web) et le clavier diffèrent un peu : un doute se vérifie sur le simulateur iOS ou un iPhone.

## Points techniques

- **CORS** : le build web (:8081) appelle l'API sur une autre origine (:8080) et le backend n'a pas
  de configuration CORS (il ne sert que l'app mobile). `support/corsBridge.ts` relaie les appels API
  depuis Playwright (`route.fetch()`, hors navigateur) et ajoute les en-têtes CORS. Rien n'est ouvert
  côté backend. Pour utiliser l'app web à la main, il faudra une config CORS limitée au profil dev.
- **Libellés** : les textes sont lus depuis `src/i18n/fr-FR.ts`, pas recopiés dans les tests.
- **Sélecteurs** : `testID` (rendu `data-testid` sur le web) seulement là où le texte ne suffit pas :
  onglets (`tab-<Route>`), lignes de série (`session-exercise-<code>`, `set-row-<n>`,
  `set-weight-input`, `set-value-input`, `set-check-button`), `profile-account-screen`,
  `performance-screen`.
- **Adaptations web de l'app** (sans effet sur iOS / Android) :
  - `src/utils/secureStorage(.web).ts` : `expo-secure-store` n'existe pas sur le web, le build web
    stocke le token dans `localStorage` (cible de dev / test uniquement).
  - `src/utils/alert(.web).ts` : `Alert.alert` de react-native-web ne fait rien, donc les
    confirmations (retirer un exercice, supprimer une séance) passent par `window.confirm` sur le web.

## Limites connues

- Pas de formulaire e-mail / mot de passe sur l'écran de connexion (Apple / Google / téléphone sont
  "bientôt disponibles") : la connexion par l'UI n'est testée qu'avec le bouton démo `__DEV__`.
- L'export appelle `Share.share`, non disponible dans Chromium headless : le test vérifie la réponse
  de `/privacy/export`, pas le partage.
