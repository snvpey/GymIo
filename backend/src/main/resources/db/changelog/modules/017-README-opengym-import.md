# Import openGym / hasaneyldrm/exercises-dataset → schéma réel Gymio

Ce changeset (`017-opengym-exercise-import.yaml`, exécuté après `016-add-cardio-muscle.yaml`) importe le catalogue de 1 324
exercices dans le vrai schéma (`exercises`, `exercise_translations`,
`exercise_measurement_profiles`, `exercise_muscles`), en respectant les
contraintes existantes (UUID, CHECK sur `profile` et `role`, unicité). Il ne
touche à rien d'existant (les 11 exercices seedés en `011`/`013` restent
inchangés, aucune collision possible : tous les codes importés sont préfixés
`OG_<id source>_<slug>`).

## Choix faits et limites — à relire avant de merger

Ce ne sont pas des détails d'implémentation : ce sont des décisions qui
affectent des colonnes que l'app affiche ou utilise pour calculer des séries.

- **Noms en français (`exercise_translations.name`)** : le dataset source n'a
  qu'un nom en anglais (les instructions, elles, existent déjà en 10 langues
  dont le français). J'ai donc généré une traduction **mécanique** par
  substitution de vocabulaire (dictionnaire "barbell"→"barre",
  "press"→"développé", etc.). C'est correct pour la plupart des noms simples
  ("Barbell Bench Press" → "Barre développé couché"-like), mais **pas une
  traduction professionnelle** — la grammaire/l'ordre des mots ne sera pas
  toujours idiomatique. À relire avant de considérer ça comme définitif,
  surtout si l'app est destinée à un vrai public.
- **`instructions`** : texte français du dataset source directement (déjà de
  bonne qualité, ce n'est pas une traduction mécanique). Fallback sur
  l'anglais dans les rares cas où le français manquait côté source.
- **`exercise_measurement_profiles`** : le dataset n'a aucune notion
  équivalente. Déduit par heuristique à partir du champ `equipment` (ex.
  `body weight` → `BODYWEIGHT_REPS`, `barbell`/`dumbbell`/`cable`/… →
  `WEIGHTED_REPS`, machines cardio → `TIME`, noms contenant "plank"/"hold"/
  "wall sit" → `TIME`(+`WEIGHTED_TIME` si équipement lesté). **C'est une
  approximation** : certains exercices auront probablement le mauvais profil
  et devront être corrigés à la main après import.
- **`movement_type`** : laissé `NULL` pour les 1 324 exercices importés. Je
  n'ai pas voulu deviner PUSH/PULL/SQUAT/HINGE/CARRY/ISOMETRIC par heuristique
  sur un nom en anglais — le risque d'erreur silencieuse était trop élevé pour
  un champ qui n'a pas d'impact fonctionnel immédiat vu son côté nullable.
- **Muscles** : le dataset utilise 59 libellés différents (19 pour `target` +
  40 pour `muscle_group`/`secondary_muscles`, avec chevauchement partiel) alors
  que ton catalogue réel n'en a que 18 (`UPPER_BODY`, `CHEST`, `BACK`, `LATS`,
  `UPPER_BACK`, `LOWER_BACK`, `SHOULDERS`, `BICEPS`, `TRICEPS`, `FOREARMS`,
  `CORE`, `ABS`, `LOWER_BODY`, `QUADRICEPS`, `HAMSTRINGS`, `GLUTES`,
  `ADDUCTORS`, `CALVES`). J'ai tout fait rentrer dans ces 18 codes existants
  (donc rien à ajouter aux coordonnées de la body-map), avec des
  approximations assumées, par ex. : `trapezius`/`rhomboids`/`traps` →
  `UPPER_BACK` ; `rotator cuff`/`rear deltoids` → `SHOULDERS` ; `hip flexors`
  → `QUADRICEPS` ; `ankles`/`feet`/`abductors` → `LOWER_BODY` (aucun muscle
  fin équivalent dans ton catalogue). Le mapping complet est dans
  `import_map.py` (`MUSCLE_MAP`), livré séparément si tu veux l'ajuster
  toi-même et relancer l'export.
- **29 exercices "cardio"** (`target = "cardiovascular system"`, ex. vélo
  elliptique, stepper) sont maintenant liés en `PRIMARY` au nouveau muscle
  `CARDIO` (ajouté par `016-add-cardio-muscle.yaml`, catégorie non-anatomique
  sans coordonnées de body-map, au même niveau que `UPPER_BODY`/`LOWER_BODY`/
  `CORE`) plutôt que de n'avoir aucun lien du tout.
- **`is_system_exercise = true`, `owner_user_id = NULL`** pour les 1 324
  lignes (ce sont des exercices catalogue, pas des exercices utilisateur).
- **`estimated_calories_per_minute`** : laissé `NULL` partout — le dataset n'a
  aucune donnée de dépense calorique et je n'ai pas voulu en inventer.

## Volumétrie

- 1 324 exercices (contre 11 actuellement en base)
- 1 324 traductions `fr-FR`
- 1 331 lignes `exercise_measurement_profiles` (quelques exercices ont 2
  profils, ex. isométrique + lesté)
- 3 714 lignes `exercise_muscles`

## Vérifications faites avant livraison

Script Python (pas d'accès Postgres/Liquibase réel depuis cet environnement,
donc vérif au niveau des données plutôt que via un vrai `liquibase update`) :
codes uniques, couverture traduction 1:1, valeurs de `profile` et `role`
dans l'énumération autorisée par les `CHECK` réels, aucune paire dupliquée sur
les contraintes `UNIQUE`, tous les codes muscle référencés existent dans ton
catalogue actuel, longueurs de colonnes respectées (`varchar(100)` pour
`code`, `varchar(150)` pour `name`), échappement SQL des apostrophes
(`L'Épaule` etc.) vérifié pair. Tout est passé.

## Installer

1. Les fichiers `016-add-cardio-muscle.yaml` et `017-opengym-exercise-import.yaml` doivent être copiés dans
   `backend/src/main/resources/db/changelog/modules/`.
2. Ajouter dans `db.changelog-master.yaml` (dans cet ordre - le muscle CARDIO
   doit exister avant l'import) :
   ```yaml
   - include:
       file: db/changelog/modules/016-add-cardio-muscle.yaml
   - include:
       file: db/changelog/modules/017-opengym-exercise-import.yaml
   ```
3. Lancer Liquibase comme d'habitude.

## Licence

Données/texte du dataset source : MIT (hasaneyldrm/exercises-dataset).

## Médias (photo/GIF) — voir 018-exercise-media.yaml

Les images/GIFs, eux, ne sont **pas** MIT : ils appartiennent à Gym visual
(https://gymvisual.com/) et sont redistribués par le dépôt
hasaneyldrm/exercises-dataset sous permission, avec deux conditions précises
(voir le `NOTICE.md` de ce dépôt) : résolution 180×180 uniquement (ne jamais
zoomer/upscaler), et mention « © Gym visual — https://gymvisual.com/ »
obligatoire partout où le média est affiché.

`018-exercise-media.yaml` ajoute `photo_url`/`video_url`/`media_attribution`
sur `exercises` et les remplit pour les 1 324 exercices importés en
**pointant directement vers les fichiers hébergés sur le dépôt GitHub
source** (raw.githubusercontent.com), plutôt que de les télécharger et de
les réhéberger sur l'infra de Gymio — republier ces fichiers ailleurs serait
un acte de redistribution plus fort que le simple lien, non couvert
explicitement par la permission accordée au dépôt. Conséquence assumée : ces
URLs pointent vers un dépôt tiers que Gymio ne contrôle pas et qui peut
changer sans préavis.

Côté app, l'attribution est stockée par exercice dans `media_attribution` et
doit être affichée à chaque fois que `photo_url`/`video_url` est utilisé
(le frontend le fait dans l'écran de détail d'un exercice).
