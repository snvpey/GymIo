# PROJET — Application mobile de tracking de performance en salle

## 0. INSTRUCTIONS GÉNÉRALES À L'AGENT

Tu dois construire une application mobile de tracking de performance sportive.

Ce document constitue la spécification fonctionnelle et technique de référence.

### Règles importantes

1. Ne pas inventer de règles métier importantes qui ne sont pas définies.
2. Lorsqu'une décision est nécessaire et qu'elle impacte le modèle de données ou le comportement fonctionnel, l'identifier explicitement avant de l'implémenter.
3. Ne pas déplacer les règles métier dans le frontend.
4. Le backend doit être la source de vérité.
5. L'application doit être conçue pour évoluer.
6. L'internationalisation doit être prévue dès le départ, même si seule la langue française est disponible en V1.
7. Les fonctionnalités expérimentales doivent être clairement identifiées comme BETA.
8. Une donnée non réalisée ne doit jamais être enregistrée artificiellement avec une valeur `0`.
9. Toutes les suppressions/modifications doivent correctement impacter les statistiques.
10. L'IA ne doit jamais être la source de vérité des règles métier.
11. Le système doit être testable sans dépendre de l'IA.

---

# 1. VISION DU PRODUIT

Créer une application mobile permettant de suivre sa progression en salle de sport.

L'application doit être adaptée à :

* débutants ;
* utilisateurs occasionnels ;
* intermédiaires ;
* utilisateurs avancés.

Principe UX fondamental :

> Simple pendant l'entraînement, puissant après accumulation de données.

Un débutant doit pouvoir :

1. choisir un workout ;
2. réaliser ses exercices ;
3. enregistrer ses séries ;
4. consulter son historique.

Un utilisateur avancé doit pouvoir :

* analyser ses performances ;
* consulter des graphiques ;
* analyser les muscles travaillés ;
* suivre ses records ;
* suivre son poids ;
* obtenir des recommandations ;
* utiliser le Workout Builder ;
* bénéficier ultérieurement de comparaisons statistiques.

---

# 2. STACK TECHNIQUE

## Backend

* Java
* Spring Boot
* Spring Security
* Hibernate / JPA
* Liquibase
* API REST
* architecture modulaire

## Base de données

Utiliser une base relationnelle SQL.

Liquibase est obligatoire pour gérer les migrations.

Hibernate/JPA est utilisé pour la persistence.

## Frontend

* React
* architecture mobile-first
* responsive
* application pensée prioritairement pour smartphone

## IA

* Ollama
* modèle open source
* abstraction `AIService`

L'application ne doit pas être couplée directement à un modèle particulier.

Prévoir la possibilité de remplacer le modèle ultérieurement.

---

# 3. ARCHITECTURE GÉNÉRALE

Architecture cible :

```text
React Mobile UI
      ↓
REST API
      ↓
Spring Boot
      ↓
┌─────────────────────────────┐
│ Domain / Business Rules     │
│ Workout Engine              │
│ Performance Engine          │
│ Recommendation Engine       │
│ Statistics Engine           │
└─────────────────────────────┘
      ↓
┌───────────────┬───────────────┐
│ PostgreSQL    │ AI Service    │
│ + Liquibase   │ → Ollama      │
└───────────────┴───────────────┘
```

Le frontend ne doit pas contenir les règles métier critiques.

---

# 4. INTERNATIONALISATION

L'application V1 est uniquement disponible en français.

Cependant, l'architecture doit être internationalisée dès le départ.

Ne jamais utiliser un texte français comme identifiant métier.

Mauvais :

```text
muscle = "Pectoraux"
```

Préférer :

```text
muscleCode = CHEST
```

Puis utiliser un système de traduction :

```text
CHEST
├── fr-FR → Pectoraux
└── en-US → Chest
```

Prévoir cette logique pour :

* muscles ;
* exercices système ;
* catégories ;
* types de séries ;
* messages ;
* boutons ;
* erreurs ;
* notifications ;
* onboarding ;
* abonnement ;
* textes UI.

La V1 ne doit exposer que `fr-FR`.

Prévoir néanmoins l'ajout ultérieur de `en-US` sans modification du modèle métier.

Les exercices créés par les utilisateurs sont différents :

```text
isSystemExercise = false
```

Le nom utilisateur est une donnée utilisateur et n'a pas besoin d'être traduit automatiquement.

---

# 5. NAVIGATION PRINCIPALE

L'application comporte cinq onglets :

1. Accueil
2. Workouts
3. Exercices
4. Performance
5. Profil

---

# 6. AUTHENTIFICATION

Prévoir :

* inscription ;
* connexion ;
* déconnexion ;
* gestion de session ;
* hash sécurisé des mots de passe ;
* Spring Security ;
* contrôle des permissions.

Prévoir une architecture compatible ultérieurement avec :

* OAuth ;
* Google ;
* Apple ;
* autres fournisseurs.

Ne pas nécessairement implémenter ces fournisseurs dans le MVP.

---

# 7. MODÈLE UTILISATEUR

Créer une entité `User`.

Informations possibles :

* id ;
* email ;
* passwordHash ;
* prénom/pseudonyme ;
* date de naissance ;
* sexe ;
* taille ;
* poids ;
* niveau déclaré ;
* niveau calculé ;
* préférences ;
* paramètres de confidentialité ;
* abonnement.

Les informations personnelles suivantes sont facultatives :

* date de naissance ;
* sexe ;
* taille ;
* poids.

L'utilisateur ne doit jamais être bloqué s'il refuse de renseigner ces informations.

---

# 8. NIVEAU UTILISATEUR

Conserver deux concepts différents :

### Niveau déclaré

Choisi par l'utilisateur :

```text
BEGINNER
INTERMEDIATE
ADVANCED
```

### Niveau calculé

Déterminé progressivement par le système.

Le niveau calculé ne doit pas écraser le niveau déclaré.

---

# 9. NIVEAU PAR EXERCICE

Le système doit également pouvoir calculer un niveau par exercice.

Exemple :

```text
Bench Press → INTERMEDIATE
Pull Up → ADVANCED
Squat → BEGINNER
```

Un niveau global peut ensuite être calculé à partir de ces différentes performances.

Ne jamais considérer qu'un utilisateur possède nécessairement le même niveau dans tous les exercices.

---

# 10. EXERCICES

Créer une entité `Exercise`.

Un exercice contient notamment :

* id ;
* code ;
* nom ;
* description ;
* système/utilisateur ;
* type de mouvement ;
* profil de mesure ;
* muscles principaux ;
* muscles secondaires ;
* calories estimées ;
* instructions éventuelles ;
* média éventuel.

Le catalogue initial doit contenir un ensemble représentatif d'exercices de musculation et de poids du corps.

L'utilisateur doit pouvoir créer ses propres exercices.

---

# 11. MUSCLES

Créer une entité/référentiel `Muscle`.

Chaque muscle possède :

* code stable ;
* nom traduit ;
* zone corporelle ;
* position sur la silhouette ;
* éventuellement groupe musculaire parent.

Prévoir une hiérarchie permettant par exemple :

```text
UPPER_BODY
├── CHEST
├── BACK
├── SHOULDERS
├── BICEPS
└── TRICEPS
```

et :

```text
LOWER_BODY
├── QUADRICEPS
├── HAMSTRINGS
├── GLUTES
└── CALVES
```

La structure exacte peut évoluer.

---

# 12. MUSCLES PRINCIPAUX ET SECONDAIRES

Un exercice peut cibler plusieurs muscles.

Chaque association doit pouvoir indiquer son importance.

Exemple :

```text
Bench Press

CHEST      → PRIMARY
TRICEPS    → SECONDARY
FRONT_DELTS → SECONDARY
```

Cette distinction sera utilisée par le moteur d'analyse musculaire.

---

# 13. PROFIL DE MESURE DES EXERCICES

Chaque exercice doit définir précisément quelles combinaisons de données sont autorisées.

Ne jamais laisser le frontend décider arbitrairement du type de série.

Créer un système de profils de mesure.

Exemples :

```text
BODYWEIGHT_REPS
WEIGHTED_REPS
TIME
WEIGHTED_TIME
```

Un exercice définit explicitement son ou ses profils autorisés.

Exemple :

```text
Pull Up
→ BODYWEIGHT_REPS
→ WEIGHTED_REPS
```

```text
Plank
→ TIME
→ WEIGHTED_TIME
```

```text
Chest Press
→ WEIGHTED_REPS
```

```text
Farmer Walk
→ WEIGHTED_TIME
```

Le backend doit valider chaque série par rapport au profil autorisé de l'exercice.

---

# 14. WORKOUT

Créer une entité `Workout`.

Un workout contient :

* id ;
* nom ;
* description ;
* propriétaire ;
* exercices ;
* ordre des exercices ;
* temps de repos ;
* muscles ciblés ;
* durée estimée ;
* date de création ;
* date de modification.

Un workout peut contenir plusieurs exercices.

---

# 15. WORKOUT EXERCISE

Créer une relation dédiée entre `Workout` et `Exercise`.

Elle permet notamment de stocker :

* workout ;
* exercice ;
* ordre ;
* temps de repos ;
* paramètres éventuels ;
* objectif éventuel.

---

# 16. EXERCICE NON EFFECTUÉ

Point métier critique.

Un workout peut contenir :

```text
Bench Press
Squat
Pull Up
```

Pendant la séance, l'utilisateur peut ne pas avoir le temps de faire Pull Up.

Il est alors parfaitement valide que :

```text
Pull Up → 0 série réalisée
```

Mais il ne faut PAS créer :

```text
Pull Up → 1 série → 0 reps
```

Une série avec `0 reps` signifie quelque chose de différent.

Le système doit distinguer :

```text
exercice prévu
≠
exercice réalisé
≠
série réalisée
```

---

# 17. WORKOUT SESSION

Créer une entité `WorkoutSession`.

Elle représente une séance réelle.

Elle contient :

* id ;
* user ;
* workout ;
* début ;
* fin ;
* statut ;
* exercices réalisés ;
* séries réalisées.

Statuts possibles :

```text
IN_PROGRESS
COMPLETED
CANCELLED
```

La séance doit conserver son historique indépendamment du workout original.

Si un workout est modifié ultérieurement, les anciennes séances ne doivent pas être modifiées rétroactivement.

---

# 18. SÉRIES

Créer une entité `Set`.

Une série réelle peut contenir :

* repetitions ;
* duration ;
* externalLoad ;
* bodyWeightAtSet ;
* estimatedTotalLoad ;
* ordre ;
* timestamp ;
* notes éventuelles.

Les champs non applicables sont `NULL`, pas `0`.

Exemple :

```text
Plank
duration = 60
repetitions = NULL
```

et non :

```text
duration = 60
repetitions = 0
```

---

# 19. POIDS CORPOREL ET CHARGE

Pour les exercices au poids du corps, stocker le poids corporel au moment de la série.

Exemple :

Utilisateur :

```text
bodyWeight = 70 kg
```

Tractions :

```text
repetitions = 10
bodyWeightAtSet = 70 kg
externalLoad = 0 kg
estimatedTotalLoad = 70 kg
```

Tractions lestées :

```text
repetitions = 10
bodyWeightAtSet = 70 kg
externalLoad = 10 kg
estimatedTotalLoad = 80 kg
```

Le système conserve donc :

* poids corporel ;
* charge externe ;
* charge totale estimée.

Ne pas confondre ces valeurs.

---

# 20. MATÉRIEL

Le modèle doit permettre de représenter le contexte de charge.

Exemple :

Curl avec haltère :

```text
load = 20 kg
equipment = DUMBBELL
equipmentCount = 1
```

Si nécessaire :

```text
equipmentCount = 2
```

Le système doit pouvoir distinguer ultérieurement :

* barre ;
* haltère ;
* machine ;
* poids corporel ;
* lest ;
* câble ;
* autre équipement.

Ne pas imposer inutilement ces champs dans le MVP si aucune fonctionnalité ne les exploite encore, mais prévoir une architecture extensible.

---

# 21. ENREGISTREMENT DES SÉRIES

Pendant un workout, l'utilisateur peut ajouter librement des séries.

Après une série, il peut renseigner/modifier :

* répétitions ;
* durée ;
* poids.

La série doit être sauvegardée immédiatement.

Ne pas attendre la fin du workout.

---

# 22. MODIFICATION DES SÉRIES

Une série peut être modifiée après son enregistrement.

Exemple :

```text
10 reps
```

puis correction :

```text
12 reps
```

Le backend doit mettre à jour les statistiques concernées.

---

# 23. SUPPRESSION DES SÉRIES

L'utilisateur peut supprimer une série.

Après suppression :

* la série disparaît de l'historique ;
* les statistiques sont recalculées ;
* les records éventuellement associés sont recalculés si nécessaire.

Ne jamais conserver une série supprimée comme donnée de performance active.

---

# 24. HISTORIQUE DES SÉANCES

Depuis Performance, l'utilisateur peut consulter son historique.

Une séance affiche :

* date ;
* workout ;
* durée ;
* exercices réalisés ;
* séries ;
* poids ;
* répétitions ;
* durée ;
* volume ;
* calories estimées.

L'utilisateur peut ouvrir une séance.

---

# 25. SUPPRESSION D'UNE SÉANCE

L'utilisateur peut supprimer une séance entière.

Cette suppression doit entraîner la mise à jour de :

* graphiques ;
* records ;
* volumes ;
* statistiques musculaires ;
* statistiques de fréquence ;
* autres métriques dérivées.

Les statistiques doivent être dérivées des données réellement existantes.

---

# 26. HISTORIQUE DE PERFORMANCE D'UN EXERCICE

Lorsqu'un utilisateur commence un exercice, afficher sa dernière performance pertinente.

Exemple :

```text
Dernière séance
50 kg × 10
```

Pour une traction :

```text
70 kg BW + 10 kg external
× 8 reps
```

Cela permet à l'utilisateur de se repérer immédiatement pendant sa séance.

---

# 27. TIMER DE REPOS

Après une série, l'utilisateur peut démarrer un timer.

Le timer :

* ne bloque pas l'application ;
* ne bloque pas la navigation ;
* peut fonctionner en arrière-plan ;
* envoie une notification lorsque le temps est écoulé.

Le timer doit être indépendant du composant visuel actuellement affiché.

---

# 28. CALORIES

Chaque exercice possède une estimation de calories.

Les calories sont des estimations.

Ne jamais présenter cette donnée comme une mesure exacte.

Prévoir la possibilité de calculer :

* calories par série ;
* calories par exercice ;
* calories par séance ;
* calories sur une période.

---

# 29. PERFORMANCE

L'onglet Performance contient :

* poids corporel ;
* performances ;
* graphiques ;
* historique ;
* statistiques ;
* analyse musculaire.

---

# 30. PRIORITÉ DES MÉTRIQUES

Pour éviter de surcharger l'utilisateur :

La vue Performance principale affiche prioritairement :

> Poids corporel

L'utilisateur peut ensuite changer de métrique.

Métriques disponibles :

* poids corporel ;
* poids utilisé ;
* répétitions ;
* durée ;
* volume ;
* nombre de séries ;
* fréquence ;
* calories estimées ;
* 1RM estimé lorsque pertinent.

---

# 31. GRAPHIQUES

Permettre d'afficher la progression d'un exercice.

Exemples :

```text
Bench Press
→ poids maximal dans le temps
```

```text
Pull Up
→ charge totale estimée dans le temps
```

```text
Plank
→ durée maximale dans le temps
```

Périodes :

* 7 jours ;
* 30 jours ;
* 3 mois ;
* 6 mois ;
* 1 an ;
* tout l'historique.

---

# 32. VOLUME

Prévoir un calcul de volume lorsque pertinent.

Pour un exercice pondéré en répétitions, le volume peut être calculé à partir de la charge et des répétitions.

Cependant, le système doit clairement distinguer :

* charge externe ;
* poids corporel ;
* charge totale estimée.

Ne pas mélanger les différentes notions dans un même indicateur sans le préciser.

---

# 33. 1RM

Pour les exercices où cela est pertinent, calculer un 1RM estimé.

Le 1RM est une estimation mathématique.

Il doit être présenté comme tel.

Ne pas calculer de 1RM pour des exercices où la métrique n'a pas de sens.

Le moteur doit être extensible pour supporter plusieurs formules ultérieurement.

---

# 34. MENSURATIONS

L'utilisateur peut enregistrer :

* poids ;
* taille ;
* tour de bras ;
* tour de taille ;
* autres mensurations futures.

Le poids est la métrique prioritaire dans l'interface.

Les autres métriques sont accessibles dans une vue secondaire.

---

# 35. ANALYSE MUSCULAIRE

Le système doit calculer à partir des séries réellement effectuées :

* fréquence par muscle ;
* nombre de séries par muscle ;
* volume par muscle lorsque pertinent ;
* répartition des séances ;
* muscles les plus travaillés ;
* muscles les moins travaillés.

Un exercice présent dans un workout mais sans série réalisée ne doit pas être comptabilisé comme exercice effectivement réalisé.

Les muscles principaux et secondaires peuvent être pondérés différemment.

La pondération doit être centralisée dans le backend.

---

# 36. SILHOUETTE CORPORELLE

Créer une interface permettant de sélectionner les muscles via une silhouette humaine.

Prévoir :

* vue avant ;
* vue arrière ;
* sélection tactile ;
* sélection multiple.

L'utilisateur peut toucher directement les zones musculaires.

La silhouette doit utiliser les codes de muscles du backend et non des noms français hardcodés.

---

# 37. WORKOUT BUILDER

Créer un Workout Builder.

L'utilisateur peut renseigner :

* muscles ciblés ;
* nombre de séances par semaine ;
* durée moyenne ;
* niveau ;
* préférence de variété ;
* objectifs ;
* contraintes ;
* équipement disponible lorsque cette information est disponible.

Exemple :

```text
Haut du corps
3 séances/semaine
45 minutes
Faible intensité
```

Le système peut générer un programme sur plusieurs jours.

---

# 38. ARCHITECTURE DU WORKOUT BUILDER

Le système doit suivre cette architecture :

```text
Utilisateur
      ↓
Contraintes
      ↓
Rules Engine
      ↓
Exercices compatibles
      ↓
Scoring / Ranking
      ↓
IA
      ↓
Workout proposé
      ↓
Validation Backend
      ↓
Utilisateur
```

---

# 39. RULES ENGINE

Le Rules Engine est responsable de déterminer ce qui est autorisé.

Il filtre notamment :

* muscles ;
* niveau ;
* durée ;
* équipement ;
* historique ;
* performances ;
* contraintes ;
* exercices disponibles ;
* fréquence ;
* autres règles métier.

Le Rules Engine doit être déterministe et testable.

---

# 40. IA

L'IA ne doit pas décider seule de ce qui est valide.

Elle choisit parmi les options déjà validées.

Exemple :

L'utilisateur souhaite travailler le dos.

Le Rules Engine détermine :

```text
Pull Up
Lat Pulldown
Seated Row
Cable Row
```

L'IA peut ensuite déterminer lequel est le plus adapté.

Exemple :

Utilisateur débutant :

```text
Lat Pulldown
```

peut être sélectionné plutôt qu'une traction lestée.

L'IA doit pouvoir utiliser :

* niveau ;
* performances ;
* historique ;
* préférences ;
* contraintes ;
* objectifs.

---

# 41. CONTRAINTES PHYSIQUES

L'utilisateur peut renseigner des contraintes.

Exemple :

```text
Cheville : contrainte
```

Le système doit filtrer les exercices incompatibles.

Exemple :

* exercices assis ;
* exercices limitant la charge sur la cheville.

IMPORTANT :

Les informations concernant les blessures/contraintes physiques peuvent constituer des données sensibles.

L'architecture doit donc prévoir :

* collecte minimale ;
* contrôle utilisateur ;
* confidentialité ;
* suppression ;
* consentement lorsque nécessaire.

Le système ne doit pas prétendre fournir un diagnostic médical.

---

# 42. GÉNÉRATION DE PROGRAMME

L'utilisateur peut demander :

```text
Haut du corps
3 fois/semaine
45 minutes
Faible intensité
```

Le système doit produire par exemple :

```text
Jour 1
...

Jour 2
...

Jour 3
...
```

L'utilisateur peut :

* accepter ;
* modifier ;
* régénérer ;
* sauvegarder.

---

# 43. IA ET OLLAMA

Créer une abstraction :

```text
AIService
```

avec une implémentation :

```text
OllamaAIService
```

Le reste de l'application ne doit pas dépendre directement des API Ollama.

Le modèle doit pouvoir être remplacé.

Prévoir à terme :

* changement de modèle ;
* fine-tuning ;
* nouveaux prompts ;
* nouveaux outils ;
* nouveaux contextes.

Le fine-tuning éventuel sera traité séparément de l'application.

---

# 44. DONNÉES D'ENTRAÎNEMENT IA

Ne jamais mélanger automatiquement :

```text
données opérationnelles utilisateur
```

et :

```text
dataset d'entraînement IA
```

Créer une architecture permettant ultérieurement de constituer un dataset séparé.

Toute utilisation de données utilisateur à des fins d'entraînement devra respecter les règles de confidentialité et les choix de consentement applicables.

---

# 45. COMPARAISON STATISTIQUE — BETA

Cette fonctionnalité est BETA.

Elle peut être désactivée.

Elle pourra comparer une performance avec des références en fonction notamment de :

* sexe ;
* âge ;
* poids ;
* taille ;
* expérience ;
* exercice ;
* performance.

Au lancement, les données internes peuvent être insuffisantes.

Le système doit donc être conçu pour supporter ultérieurement :

1. données internes agrégées/anonymisées ;
2. base externe ;
3. plusieurs sources.

Ne pas supposer qu'une base externe est fiable sans vérification.

Cette fonctionnalité ne doit jamais présenter une comparaison comme une vérité absolue.

---

# 46. ESTIMATION INTER-EXERCICES — BETA

Cette fonctionnalité est BETA.

Elle doit utiliser plusieurs performances de l'utilisateur afin de construire progressivement un modèle personnalisé.

Exemple :

```text
Pull Up
70 kg bodyweight
+10 kg external
8 reps
```

peut contribuer à une estimation concernant :

```text
Lat Pulldown
```

Le système doit produire une estimation de performance minimale réaliste.

Il ne doit pas prétendre prédire exactement la performance.

Les différences entre :

* machines ;
* amplitudes ;
* techniques ;
* équipements ;
* morphologies ;

doivent être prises en compte.

Plus l'utilisateur accumule de données, plus le modèle personnalisé peut évoluer.

---

# 47. BETA

Les fonctionnalités suivantes doivent être clairement marquées :

```text
BETA
```

* comparaison statistique ;
* estimation inter-exercices ;
* fonctionnalités expérimentales de niveau ;
* recommandations avancées lorsque nécessaire.

Prévoir un système permettant de désactiver ces fonctionnalités.

---

# 48. PROFIL

Le profil permet :

* consulter les informations ;
* modifier les informations ;
* niveau déclaré ;
* niveau calculé ;
* poids ;
* taille ;
* données personnelles ;
* confidentialité ;
* abonnement ;
* export des données ;
* suppression du compte ;
* déconnexion.

---

# 49. ABONNEMENT

Deux offres :

## FREE

L'utilisateur utilise gratuitement l'application.

Les fonctionnalités sont les mêmes que Premium.

La version gratuite peut comporter de la publicité.

Certaines données peuvent être utilisées pour des finalités précises conformément :

* à la politique de confidentialité ;
* aux choix de consentement ;
* aux obligations légales applicables.

Ne jamais implémenter arbitrairement une « vente des données ».

Les finalités exactes devront être définies séparément.

---

## PREMIUM

Le Premium fournit :

* aucune publicité ;
* aucune utilisation commerciale des données personnelles.

Les fonctionnalités restent identiques au Free.

Le prix sera défini ultérieurement.

Prévoir une architecture compatible avec un fournisseur de paiement.

---

# 50. CHANGEMENT D'ABONNEMENT

L'utilisateur peut changer de formule.

Prévoir :

* Free → Premium ;
* Premium → Free ;
* gestion du statut ;
* date de début ;
* date de fin ;
* historique éventuel.

Le fournisseur de paiement sera intégré ultérieurement si nécessaire.

---

# 51. CONFIDENTIALITÉ

Prévoir dès l'architecture :

* consultation des données ;
* modification ;
* export ;
* suppression ;
* gestion des consentements ;
* préférences de confidentialité ;
* politique de confidentialité.

L'utilisateur doit pouvoir demander la suppression de son compte.

---

# 52. EXPORT DES DONNÉES

L'utilisateur doit pouvoir demander un export de ses données.

Prévoir une architecture permettant ultérieurement plusieurs formats.

Exemple :

```text
JSON
CSV
```

Le format exact du MVP peut être défini ultérieurement.

---

# 53. SUPPRESSION DU COMPTE

L'utilisateur peut demander la suppression de son compte.

Le système doit gérer :

* données utilisateur ;
* séances ;
* séries ;
* workouts ;
* mensurations ;
* préférences ;
* données associées.

Respecter les éventuelles obligations légales de conservation.

---

# 54. CONDITIONS GÉNÉRALES

Créer une section Profil permettant d'accéder à :

* Conditions Générales d'Utilisation ;
* Politique de confidentialité ;
* informations abonnement ;
* gestion des données.

Les textes juridiques définitifs devront être validés avant mise en production.

---

# 55. ACCUEIL

L'accueil doit fournir une vue synthétique.

Afficher selon les données disponibles :

* prochain workout ;
* dernier workout ;
* progression récente ;
* poids actuel ;
* statistiques récentes ;
* record récent ;
* recommandations éventuelles.

Ne pas surcharger l'écran.

L'utilisateur débutant doit comprendre immédiatement quoi faire.

---

# 56. EXERCICES

L'onglet Exercices permet :

* recherche ;
* filtres ;
* consultation ;
* muscles ;
* type de mesure ;
* création d'exercice personnalisé.

Prévoir ultérieurement :

* vidéo ;
* images ;
* instructions ;
* variantes.

---

# 57. UX MOBILE

L'application doit être pensée pour une utilisation en salle.

Contraintes :

* gros boutons ;
* interactions rapides ;
* lisibilité ;
* peu de texte pendant les séances ;
* navigation simple ;
* feedback immédiat ;
* fonctionnement robuste avec une connexion réseau imparfaite lorsque possible.

L'enregistrement d'une série doit demander le minimum d'interactions possible.

---

# 58. MODÈLE DE DONNÉES MINIMAL

Prévoir au minimum :

```text
User
Subscription
Exercise
ExerciseTranslation
Muscle
MuscleTranslation
ExerciseMuscle
Workout
WorkoutExercise
WorkoutSession
Set
BodyMeasurement
UserPreference
Consent
```

Prévoir également les structures nécessaires à :

```text
Performance
Statistics
Recommendation
WorkoutGeneration
```

si leur persistance devient nécessaire.

Éviter de créer inutilement des tables pour des données pouvant être calculées.

---

# 59. ENUMS PRINCIPAUX

Prévoir notamment :

```text
ExperienceLevel
  BEGINNER
  INTERMEDIATE
  ADVANCED
```

```text
SessionStatus
  IN_PROGRESS
  COMPLETED
  CANCELLED
```

```text
MeasurementProfile
  BODYWEIGHT_REPS
  WEIGHTED_REPS
  TIME
  WEIGHTED_TIME
```

```text
MuscleRole
  PRIMARY
  SECONDARY
```

```text
SubscriptionType
  FREE
  PREMIUM
```

Les enums doivent être centralisés et documentés.

---

# 60. API REST

Prévoir des endpoints organisés par domaine.

Exemple :

```text
/api/auth
/api/users
/api/exercises
/api/muscles
/api/workouts
/api/workout-sessions
/api/sets
/api/performance
/api/body-measurements
/api/statistics
/api/recommendations
/api/subscriptions
/api/privacy
/api/ai
```

Utiliser des DTOs.

Ne pas exposer directement les entités JPA.

Prévoir :

* validation ;
* erreurs standardisées ;
* pagination ;
* filtres ;
* tri lorsque pertinent.

---

# 61. SPRING SECURITY

Mettre en place :

* authentification ;
* autorisation ;
* protection des ressources ;
* hash des mots de passe ;
* gestion des rôles.

Un utilisateur ne doit jamais pouvoir accéder aux données d'un autre utilisateur.

Les données doivent être systématiquement filtrées par propriétaire côté backend.

Ne jamais se fier uniquement au frontend pour la sécurité.

---

# 62. LIQUIBASE

Toutes les modifications de schéma doivent être réalisées via Liquibase.

Ne pas modifier manuellement la base en production.

Les migrations doivent être :

* versionnées ;
* reproductibles ;
* testables.

---

# 63. STATISTIQUES

Les statistiques doivent être calculées à partir des données sources.

Éviter de dupliquer inutilement les données.

Lorsqu'une donnée source est supprimée ou modifiée, les statistiques dérivées doivent être cohérentes.

Identifier explicitement quelles statistiques peuvent être calculées à la volée et lesquelles nécessitent éventuellement une table matérialisée/cache.

---

# 64. RECORDS

Prévoir le concept de record personnel.

Exemples :

* poids maximal ;
* répétitions maximales ;
* durée maximale ;
* volume maximal ;
* 1RM estimé maximal.

Un record supprimé à la suite de la suppression de sa séance doit disparaître/revenir au record précédent.

---

# 65. TESTS BACKEND

Créer des tests pour :

* création de workout ;
* ajout d'exercice ;
* création de séance ;
* ajout de série ;
* validation des types de séries ;
* modification ;
* suppression ;
* exercice non réalisé ;
* calcul du volume ;
* calcul des records ;
* statistiques musculaires ;
* suppression d'une séance ;
* isolation des données entre utilisateurs ;
* authentification ;
* permissions.

---

# 66. TESTS CRITIQUES DE DONNÉES

Tester notamment :

### Cas 1

Workout :

```text
Bench
Squat
Pull Up
```

Séance :

```text
Bench → 3 séries
Squat → 3 séries
Pull Up → 0 série
```

Vérifier que Pull Up n'est pas comptabilisé comme performance.

### Cas 2

Tractions :

```text
bodyWeight = 70
externalLoad = 10
```

Vérifier :

```text
estimatedTotalLoad = 80
```

### Cas 3

Suppression d'une série.

Vérifier que les statistiques changent.

### Cas 4

Suppression de la seule séance contenant un record.

Vérifier que le record est recalculé.

### Cas 5

Utilisateur A tente d'accéder aux séances de B.

La requête doit être refusée.

---

# 67. FRONTEND

Structurer React par domaines fonctionnels plutôt que par une énorme structure de composants globale.

Prévoir notamment :

```text
auth
home
workouts
exercises
workout-session
performance
profile
subscription
settings
```

Les composants doivent être réutilisables.

Les textes ne doivent pas être hardcodés directement dans les composants.

---

# 68. DESIGN SYSTEM

Créer un design system cohérent.

Prévoir :

* typography ;
* spacing ;
* boutons ;
* inputs ;
* cards ;
* modals ;
* tabs ;
* charts ;
* notifications ;
* badges ;
* états loading/error/empty.

Prévoir notamment :

```text
BETA
```

comme badge réutilisable.

---

# 69. ÉTATS VIDES

L'application doit avoir des états vides utiles.

Exemple Performance sans données :

> Commence ton premier workout pour voir apparaître ta progression.

Ne pas afficher des graphiques artificiels ou des valeurs à zéro lorsque l'utilisateur n'a encore aucune donnée.

---

# 70. ONBOARDING

Lors de la première ouverture, demander progressivement les informations utiles.

Informations possibles :

* prénom ;
* date de naissance ;
* sexe ;
* taille ;
* poids ;
* niveau déclaré ;
* objectifs.

Aucune information optionnelle ne doit être obligatoire.

Le système doit expliquer pourquoi une information est demandée lorsque cela est pertinent.

---

# 71. ARCHITECTURE DU PROJET

Proposer une structure claire.

Backend :

```text
backend/
├── auth/
├── user/
├── exercise/
├── muscle/
├── workout/
├── session/
├── performance/
├── statistics/
├── recommendation/
├── subscription/
├── privacy/
├── ai/
└── common/
```

Frontend :

```text
frontend/
├── auth/
├── home/
├── workouts/
├── exercises/
├── sessions/
├── performance/
├── profile/
├── subscription/
├── settings/
├── components/
├── i18n/
└── services/
```

Cette structure est indicative et peut être améliorée si une meilleure architecture est justifiée.

---

# 72. ROADMAP

## MVP

Implémenter :

* authentification ;
* profil ;
* catalogue exercices ;
* muscles ;
* création de workouts ;
* modification/suppression ;
* démarrage de séance ;
* ajout libre de séries ;
* modification/suppression de séries ;
* historique ;
* poids corporel ;
* performances principales ;
* timer ;
* notifications ;
* confidentialité de base ;
* export ;
* suppression ;
* Free/Premium architecture.

---

## V1

Ajouter :

* graphiques avancés ;
* records ;
* statistiques musculaires ;
* niveau dynamique ;
* recommandations simples.

---

## V2

Ajouter :

* Workout Builder ;
* Rules Engine ;
* génération de programme ;
* personnalisation.

---

## V3

Ajouter :

* Ollama ;
* modèle open source ;
* sélection IA ;
* explication des recommandations.

---

## V4 — BETA

Ajouter :

* comparaison statistique ;
* estimation inter-exercices ;
* modèle personnalisé.

---

# 73. ORDRE DE DÉVELOPPEMENT

Ne pas construire tout le projet en une seule étape.

Procéder ainsi :

```text
1. Architecture
2. Base de données
3. Authentification
4. Users / Profile
5. Muscles / Exercises
6. Workouts
7. Workout Sessions
8. Sets
9. Performance
10. Statistics
11. Privacy
12. Subscription
13. Workout Builder
14. Rules Engine
15. Ollama
16. BETA features
```

Chaque phase doit être fonctionnelle avant de passer à la suivante.

---

# 74. APPROCHE DE DÉVELOPPEMENT

À chaque étape :

1. définir le modèle ;
2. créer les migrations Liquibase ;
3. créer les entités ;
4. créer les repositories ;
5. créer les services ;
6. créer les règles métier ;
7. créer les DTOs ;
8. créer les controllers ;
9. écrire les tests ;
10. créer le frontend ;
11. connecter frontend/backend ;
12. tester les cas limites.

Ne pas commencer par créer uniquement une UI fictive si la fonctionnalité nécessite de la persistence.

---

# 75. RÈGLE FONDAMENTALE CONCERNANT L'IA

L'IA est un composant de recommandation.

Elle ne doit jamais devenir la source de vérité.

Architecture :

```text
Rules Engine
      ↓
Allowed Options
      ↓
AI
      ↓
Candidate Workout
      ↓
Backend Validation
      ↓
Persist
```

Si l'IA retourne une proposition qui viole une règle métier :

```text
REJECT
```

et ne pas enregistrer le résultat.

---

# 76. RÈGLE FONDAMENTALE CONCERNANT LES DONNÉES

Ne jamais inventer une performance.

Ces deux situations sont différentes :

```text
pas effectué
```

et :

```text
effectué avec une valeur nulle
```

Le modèle de données doit préserver cette distinction.

Les champs non applicables doivent être `NULL`.

---

# 77. RÈGLE FONDAMENTALE CONCERNANT LES STATISTIQUES

Les statistiques doivent représenter les performances réellement enregistrées.

Un workout prévu n'est pas nécessairement un workout réalisé.

Un exercice prévu n'est pas nécessairement un exercice réalisé.

Une série supprimée ne doit plus contribuer aux statistiques.

Une séance supprimée ne doit plus contribuer aux statistiques.

---

# 78. RÈGLE FONDAMENTALE CONCERNANT LA CONFIDENTIALITÉ

Ne pas implémenter une fonctionnalité de « vente de données » sans définir :

* quelles données ;
* pour quelle finalité ;
* avec quel consentement ;
* sous quelle forme ;
* pendant combien de temps ;
* à quels tiers ;
* avec quelles possibilités de retrait.

Le produit doit utiliser une architecture permettant de préciser ces finalités ultérieurement.

---

# 79. LIVRABLES ATTENDUS DE L'AGENT

Avant le développement :

1. architecture globale ;
2. diagramme des entités ;
3. modèle de données ;
4. diagramme des relations ;
5. structure des modules ;
6. stratégie d'authentification ;
7. stratégie d'internationalisation ;
8. stratégie IA ;
9. roadmap technique.

Pendant le développement :

* code backend ;
* code frontend ;
* migrations Liquibase ;
* tests ;
* documentation API ;
* documentation architecture.

À la fin du MVP :

* application fonctionnelle ;
* backend fonctionnel ;
* frontend fonctionnel ;
* base de données ;
* authentification ;
* tests ;
* documentation permettant de lancer le projet localement.

---

# 80. COMPORTEMENT ATTENDU DE L'AGENT

Si une décision technique est nécessaire :

* proposer une solution ;
* expliquer brièvement le choix ;
* vérifier qu'elle respecte les règles métier ;
* ne pas modifier silencieusement le comportement fonctionnel.

Si une règle métier manque :

> demander une clarification plutôt que l'inventer.

Si une solution plus robuste est possible :

> la proposer avant de l'implémenter.

Le code doit privilégier :

* simplicité ;
* maintenabilité ;
* testabilité ;
* séparation des responsabilités ;
* extensibilité ;
* sécurité.

L'objectif n'est pas seulement de générer une application qui fonctionne aujourd'hui, mais de construire une base suffisamment propre pour permettre l'évolution future vers :

* internationalisation ;
* statistiques avancées ;
* IA ;
* recommandations personnalisées ;
* comparaison statistique ;
* modèle IA personnalisé ;
* abonnement ;
* croissance du nombre d'utilisateurs.

# 81. DÉCISIONS DE DESIGN — DESIGN SYSTEM

## Inspiration générale

L'interface de l'application doit être **inspirée des principes de design d'Apple** :

* simplicité ;
* élégance ;
* lisibilité ;
* hiérarchie visuelle claire ;
* animations sobres et fluides ;
* espaces généreux ;
* interactions tactiles naturelles ;
* composants cohérents ;
* priorité au contenu ;
* sensation de qualité premium.

L'objectif n'est pas de copier l'interface d'un produit Apple existant, mais de s'inspirer de ses principes de design et de son approche de l'expérience utilisateur.

L'agent peut utiliser ses compétences/design skills pour traduire cette direction artistique en un design system cohérent.

---

# 82. LIGHT MODE / DARK MODE

L'application doit supporter nativement deux thèmes :

```text
LIGHT
DARK
```

Le choix peut être :

* automatique selon le système ;
* forcé en Light ;
* forcé en Dark.

Prévoir dans les préférences utilisateur :

```text
Thème
○ Automatique
○ Clair
○ Sombre
```

Tous les composants doivent être compatibles avec les deux modes.

Ne pas coder des couleurs directement dans les composants.

Utiliser un système de design tokens :

```text
background
surface
surfaceSecondary
textPrimary
textSecondary
border
accent
success
warning
error
```

avec une valeur différente pour Light et Dark.

---

# 83. PERSONNALISATION VISUELLE — ÉVOLUTION PREMIUM

Une évolution future de l'abonnement permettra à l'utilisateur de personnaliser davantage l'apparence de l'application.

Cette fonctionnalité doit donc être anticipée dès la conception du design system.

Les utilisateurs Premium pourront ultérieurement modifier :

### Fond d'écran

Permettre de choisir parmi différents fonds d'écran proposés par l'application.

Exemples :

* fonds abstraits ;
* textures ;
* gradients ;
* illustrations ;
* thèmes sportifs ;
* fonds minimalistes.

Prévoir une architecture permettant éventuellement d'ajouter des fonds supplémentaires ultérieurement.

### Couleur principale

Permettre de sélectionner une couleur d'accent principale.

Exemple conceptuel :

```text
Accent
● Bleu
● Violet
● Vert
● Orange
● Rouge
...
```

La couleur choisie doit automatiquement être appliquée aux composants compatibles :

* boutons ;
* éléments sélectionnés ;
* graphiques ;
* indicateurs ;
* badges ;
* navigation ;
* éléments interactifs.

---

# 84. ARCHITECTURE DU THÈME

Ne jamais stocker directement les couleurs dans les composants.

Utiliser un système de tokens permettant de définir :

```text
Theme
├── mode
│   ├── LIGHT
│   └── DARK
│
├── accentColor
│
└── background
    └── backgroundId
```

Prévoir une structure extensible permettant ultérieurement :

```text
UserThemePreference
├── mode
├── accentColor
├── backgroundId
└── updatedAt
```

Le thème par défaut doit rester parfaitement fonctionnel sans personnalisation.

---

# 85. PREMIUM ET PERSONNALISATION

La personnalisation visuelle est une fonctionnalité Premium future.

Le système doit donc pouvoir déterminer :

```text
FREE
→ thème standard

PREMIUM
→ thème standard
→ personnalisation disponible
```

Ne pas mélanger la logique de personnalisation avec la logique métier du reste de l'application.

Créer une abstraction de type :

```text
ThemeService
```

ou équivalent côté frontend.

L'abonnement doit déterminer uniquement les fonctionnalités auxquelles l'utilisateur a accès.

Le design system reste indépendant du système d'abonnement.

---

# 86. EXTENSIBILITÉ DES THÈMES

L'architecture doit permettre d'ajouter ultérieurement :

* nouveaux fonds ;
* nouvelles palettes ;
* thèmes saisonniers ;
* thèmes événementiels ;
* thèmes premium ;
* éventuellement des thèmes personnalisés.

Éviter de faire dépendre l'interface d'une liste de couleurs codée en dur.

Exemple :

```text
ThemeDefinition
├── id
├── nameKey
├── preview
├── lightConfiguration
├── darkConfiguration
├── premium
└── active
```

Les noms et descriptions des thèmes doivent être internationalisables.

---

# 87. EXPÉRIENCE PREMIUM

La personnalisation ne doit pas dégrader la lisibilité ou l'accessibilité.

Même avec un fond personnalisé :

* le texte doit rester lisible ;
* les contrastes doivent être respectés ;
* les boutons doivent rester clairement identifiables ;
* les graphiques doivent rester compréhensibles ;
* les états d'erreur/succès doivent rester visibles.

Le système doit pouvoir appliquer automatiquement un overlay, une opacité ou une surface permettant de conserver une bonne lisibilité lorsque le fond choisi est visuellement chargé.

---

# 88. PRINCIPES DE DESIGN À CONSERVER

Même lorsque l'utilisateur personnalise l'application, les principes suivants restent prioritaires :

1. lisibilité ;
2. simplicité ;
3. cohérence ;
4. accessibilité ;
5. performance ;
6. rapidité des interactions ;
7. hiérarchie visuelle.

La personnalisation doit enrichir l'expérience sans transformer l'application en interface visuellement incohérente.


# 89. PROCHAINE VERSION

Faire un réseau social type be real avec un feed ou tu peux partager tes performance, graphiques, pump et instant a la salle
On peut follow des comptes publics et regarder leur workouts ou meme leur progressions
