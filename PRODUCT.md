# Product

<!-- impeccable:product-schema 1 -->

## Platform

ios

L'app sort uniquement sur iOS pour l'instant (iPhone en priorité, HIG, intégration Apple Santé). La version web est abandonnée. Une version Android est prévue plus tard : la branche `vanilla` garde tout le développement sans le spécifique Apple pour la préparer, et elle reprendra le même langage visuel, sans adaptation Material.

## Users

Utilisateur principal : le débutant en salle. Il découvre la musculation, ne sait pas encore quoi faire ni comment progresser, et utilise l'app sur son téléphone pendant la séance (debout, entre deux séries, souvent avec une connexion moyenne). Quand un arbitrage est nécessaire, c'est lui qui gagne : il doit comprendre immédiatement quoi faire.

L'app reste ouverte aux occasionnels, intermédiaires et avancés, qui profitent de la profondeur (graphiques, records, analyse musculaire, Workout Builder) une fois les données accumulées.

## Product Purpose

GymIo permet de suivre sa progression en salle : choisir ou créer un workout, réaliser ses exercices, enregistrer ses séries, consulter son historique, puis analyser ses performances, ses records, son poids et les muscles travaillés.

Réussite : un débutant enchaîne ses premières séances sans aide (choisir un workout, faire ses exercices, enregistrer ses séries, retrouver son historique), et voit apparaître sa progression à mesure qu'il s'entraîne.

## Positioning

Deux différences assumées face à Hevy, Strong ou Fitbod :

1. **Comprendre ce que tu travailles.** L'analyse musculaire est au centre : un corps 3D où chaque groupe musculaire (codes de la base, muscle principal en rouge, secondaire en orange) est visible et sélectionnable, dans la recherche d'exercices, la composition des workouts et l'analyse de performance.
2. **Respect des données.** La version gratuite a toutes les fonctionnalités ; le Premium retire la publicité et toute utilisation commerciale des données personnelles. Aucune « vente de données » sans finalité, consentement et durée définis.

## Operating Context

- Usage principal en salle, en pleine séance : gros boutons, interactions rapides, peu de texte, feedback immédiat, robustesse avec un réseau imparfait (file d'attente hors ligne des séries).
- Usage secondaire au calme, après la séance : historique, graphiques, records, analyse musculaire.
- Cinq onglets : Accueil, Workouts, Exercices, Performance, Profil.
- Langue : français uniquement en V1 (`fr-FR`), architecture i18n prête pour `en-US`. Les identifiants métier sont des codes (`CHEST`), jamais des libellés.

## Capabilities and Constraints

- Stack : Spring Boot (Spring Security, JPA, Liquibase) + PostgreSQL + Redis ; app Expo / React Native (TypeScript), modèle 3D Blender rendu avec expo-gl + three.js.
- Le backend est la source de vérité ; aucune règle métier critique dans le frontend.
- Une donnée non réalisée n'est jamais enregistrée à `0` ; pas de graphiques artificiels ni de valeurs à zéro quand il n'y a pas encore de données.
- Toute suppression ou modification se répercute sur les statistiques.
- L'IA (Ollama, modèle open source derrière une abstraction `AIService`) n'est jamais la source de vérité ; le système est testable sans elle.
- Les fonctionnalités expérimentales, l'IA et le service payant sont marqués **BETA** dans les versions publiées.
- Exercices : catalogue système d'environ 1 300 exercices + exercices personnalisés (non traduits). Profils de mesure : poids + répétitions, répétitions, temps, poids + temps.
- Feuille de route : V2 = Premium, V3 = fonctionnalités IA. Le modèle Free / Premium vit sur la branche `v2`. Le Premium est un achat unique (pas d'abonnement).
- Non décidé : prix du Premium, finalités précises d'usage des données en version gratuite.
- Abandonné : réseau social (feed façon BeReal).

## Brand Commitments

- Nom : **GymIo**.
- Voix : tutoiement, phrases courtes et concrètes (« Commence ton premier workout pour voir apparaître ta progression. »). Registre tranché (GYM-145) : tutoiement partout dans l'app ; seuls les textes légaux (CGU, politique) gardent le vouvoiement. Un test (src/i18n/__tests__/register.test.ts) échoue si « vous / votre / vos » réapparaît hors des textes légaux.
- Direction imposée : inspirée des principes de design d'Apple (simplicité, lisibilité, hiérarchie claire, animations sobres, espaces généreux, priorité au contenu, sensation premium) sans copier une interface Apple existante. Thèmes clair et sombre, le sombre en priorité, palette en niveaux de gris sans le bleu Apple ; le rouge et l'orange sont réservés aux états musculaires (et le rouge aux actions destructives).
- Principes à conserver même avec la future personnalisation Premium : lisibilité, simplicité, cohérence, accessibilité, performance, rapidité des interactions, hiérarchie visuelle.

## Evidence on Hand

- Spécification fonctionnelle : `BESOIN.md` ; architecture : `ARCHITECTURE.md` ; étapes : `ETAPES.md`.
- Médias d'exercices tiers (Gym visual, via hasaneyldrm/exercises-dataset) : l'attribution doit toujours être affichée avec le média (voir `018-exercise-media.yaml`).
- Modèle 3D du corps : base MakeHuman (CC0), script et fichiers dans `tools/body-model/v2/`.
- Maquettes Figma existantes pour plusieurs écrans.
- Aucun témoignage, chiffre d'utilisateurs, avis, prix ou partenariat : ne pas en inventer.

## Product Principles

1. **Le débutant d'abord.** Chaque écran doit dire quoi faire ensuite sans explication ; la profondeur s'ajoute, elle ne s'impose pas.
2. **Simple pendant la séance, puissant après.** En séance, le minimum d'interactions pour enregistrer une série ; l'analyse attend la fin.
3. **Des données vraies.** Ce qui s'affiche vient du backend et de ce que l'utilisateur a réellement fait ; un état vide utile vaut mieux qu'un chiffre inventé.
4. **Voir son corps travailler.** Les muscles sont un langage commun de l'app (recherche, composition, analyse), toujours avec les mêmes couleurs et les mêmes groupes.
5. **La confiance avant la monétisation.** Le gratuit n'est pas une version bridée ; ce qui touche aux données personnelles passe par un consentement explicite.

## Accessibility & Inclusion

- Usage en salle : cibles tactiles larges, lisibilité à distance de bras, peu de texte pendant la séance.
- Aucune information optionnelle n'est obligatoire à l'onboarding ; expliquer pourquoi une information est demandée quand c'est pertinent.
- Thèmes clair et sombre tous deux de première classe ; la personnalisation future ne doit jamais dégrader lisibilité ni accessibilité.
