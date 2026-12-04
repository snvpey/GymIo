# Textes juridiques GymIo (KAN-90)

Statut : **BROUILLON**, version `2026-10-draft-1`. Rien ici n'est validé juridiquement.
BESOIN.md section 54 : "Les textes juridiques définitifs devront être validés avant mise en production."

## Fichiers

| Fichier | Contenu |
|---|---|
| [CGU.md](CGU.md) | Conditions générales d'utilisation (inclut les mentions légales LCEN) |
| [POLITIQUE_CONFIDENTIALITE.md](POLITIQUE_CONFIDENTIALITE.md) | Politique de confidentialité : données, finalités, bases légales, durées, droits RGPD, données sensibles |

Les deux textes sont écrits à partir de ce que le code fait réellement sur la branche `vfg`
(entités `User`, `BodyMeasurement`, `Workout`, `WorkoutSession`, `Consent`, `Subscription`,
module `privacy`, `MediaStorageService`, générateur `WorkoutBuilderService`). Si le code change, ces
textes doivent suivre. Le 04/12/2026, tout ce qui touchait à l'IA a été retiré du code (réordonnancement
Ollama, jeu de données d'entraînement et consentement `AI_TRAINING`) : les textes disent maintenant que
GymIo n'utilise pas d'IA.

## Sous-traitants ajoutés depuis le brouillon initial (KAN-115)

Le déploiement web et les nouvelles fonctions ont ajouté des prestataires, déjà listés en section 6
de la politique : Render, Supabase, Vercel, Resend (e-mails), Twilio (SMS) et Google (connexion).
Pour chacun : signer ou accepter le DPA, vérifier la région d'hébergement et la garantie de
transfert hors UE, puis retirer les `[[...]]` correspondants.

## Décisions prises le 06/11 (KAN-115)

- Éditeur : **particulier anonyme** (LCEN art. 6, III, 2), contact gymio.health@gmail.com. Pas de
  SIRET. Point d'attention : le RGPD (art. 13) demande l'identité du responsable du traitement. La
  politique indique qu'elle est donnée sur simple demande ; c'est un compromis, à revoir si un
  relecteur ou un store le demande (les stores exigent de toute façon un nom de développeur). Avant de rendre Premium payant, il faudra une structure (micro-entreprise ou
  société) et un médiateur de la consommation.
- Âge minimum : **15 ans**. Durée avant suppression d'un compte inactif : **3 ans**, avec une
  prévenance 30 jours avant (déjà la valeur configurée).
- Données de santé : app **bien-être**, consentement explicite, pas d'hébergeur HDS (texte ajouté en
  section 3 de la politique).
- Hébergeurs : Render (Francfort), Supabase (eu-central-1, Francfort), Vercel. Les médias sont sur le
  serveur Render.
- Fonctionnalités BETA : pas dans les versions store (KAN-81), donc la ligne « comparaison
  statistique (bêta) » est retirée de la politique.

Adresses des hébergeurs reprises de leurs conditions générales (06/11/2026) : Render
(render.com/terms, adresse et téléphone du bloc DMCA), Supabase (supabase.com/terms, section 1.j,
pas de téléphone publié), Vercel (vercel.com/legal/terms, section 23, pas de téléphone publié).

Reste à remplir : garanties de transfert UE/US, date de mise à jour, puis relecture et passage de
`GYMIO_POLICY_VERSION` à une version non brouillon.

## Points à compléter ou à trancher avant production

Les valeurs entre `[[...]]` dans les textes sont des trous à remplir.

1. **Identité de l'éditeur** : nom ou raison sociale, statut (particulier, micro-entreprise, société),
   adresse, SIRET éventuel, e-mail de contact, directeur de la publication.
2. **Hébergeur** : nom, adresse et téléphone de l'hébergeur du backend, de la base PostgreSQL et des médias
   (obligatoire LCEN art. 6). Pays d'hébergement (UE de préférence pour éviter les transferts hors UE).
3. **Hébergement de données de santé** : si poids + taille, contraintes physiques ou données Apple Santé
   sont stockés, vérifier si un hébergeur certifié HDS est requis (CNIL : requis quand un prestataire
   externe héberge des données de santé collectées dans un cadre de soins ; à confirmer pour une app
   de bien-être grand public).
4. **Âge minimum** : brouillon à 15 ans (âge du consentement numérique en France, loi Informatique et
   Libertés art. 45). Décider si on accepte les 15-17 ans ou si on fixe 18 ans pour simplifier.
5. **Durées de conservation** proposées dans la politique (compte inactif 3 ans, logs 12 mois,
   sauvegardes 30 jours, preuve de consentement 5 ans après fin du compte) : à valider, et à implémenter
   pour celles qui demandent un job (voir plus bas).
6. **Publicité (offre Free)** : BESOIN.md section 49 l'autorise. Aucune pub n'existe aujourd'hui, le texte
   le dit. Si une régie est ajoutée : nouveau consentement, mise à jour de la politique, liste des tiers.
7. **Paiement Premium** : prestataire non choisi (Stripe, App Store, Google Play). À ajouter dans la liste
   des destinataires quand il sera intégré.
8. **Droit applicable / médiateur de la consommation** : obligatoire si l'éditeur est un professionnel
   qui vend un abonnement à des consommateurs (Code de la consommation L612-1).

## Écarts constatés entre le code et les textes (à traiter dans d'autres tickets)

- ~~`Consent.policyVersion` jamais renseigné~~ : traité par KAN-105. La version courante est la
  propriété `gymio.legal.current-policy-version` (variable `GYMIO_POLICY_VERSION`, défaut
  `2026-10-draft-1`), exposée publiquement par `GET /api/privacy/policy-version` et enregistrée sur
  chaque consentement accordé. `TermsGate` réaffiche l'écran CGU si la version acceptée diffère.
  **Quand le texte change de façon importante, il faut incrémenter cette version.**
- Les **mensurations** (poids, taille, tour de taille...) sont des données de santé par croisement
  selon la CNIL (poids associé à la taille). Elles sont aujourd'hui saisies sans consentement explicite
  dédié. Proposition : un consentement `BODY_DATA` demandé au premier ajout de mensuration, refusable
  sans perdre le reste de l'app.
- Les **contraintes physiques** (BESOIN.md section 41) ne sont pas encore implémentées. Quand elles le
  seront : consentement explicite `PHYSICAL_CONSTRAINTS` avant la première saisie, suppression possible
  à tout moment.
- La **purge des comptes inactifs** (3 ans) n'existe pas : prévoir un job planifié + e-mail de prévenance.
- Le texte court `terms.bodyText` (i18n `fr-FR.ts`) et l'écran `TermsGate` devraient pointer vers les
  textes complets (Profil > CGU / Politique de confidentialité, BESOIN.md section 54).
- L'export (`GET /api/privacy/export`) renvoie des résumés (`WorkoutSummaryResponse`,
  `SessionSummaryResponse`) et pas les exercices personnalisés ni les médias. À vérifier et compléter
  (séries détaillées, exercices perso, abonnement) pour couvrir pleinement le droit d'accès / portabilité.

- `/api/media/files/**` : traité par KAN-107. Noms de fichiers en UUID et accès uniquement via une URL
  signée à durée limitée, remise au seul propriétaire (ARCHITECTURE.md section 25). La politique peut
  préciser "adresse non devinable et à durée limitée".

## Sources utilisées

- RGPD (règlement UE 2016/679), notamment art. 6, 7, 9, 12 à 22, 77.
- Loi Informatique et Libertés, art. 45 (âge du consentement numérique : 15 ans).
- LCEN, art. 6 (mentions légales éditeur / hébergeur).
- CNIL, "Dans quels cas et à quelles conditions des données de santé peuvent-elles être collectées sur
  les sportifs ?" : https://cnil.fr/fr/sportifs-quels-cas-et-conditions-collecte-des-donnees-de-sante
