# Politique de confidentialité de GymIo

> BROUILLON `2026-10-draft-1`, non validé juridiquement. Ne pas publier en l'état.
> Les éléments entre `[[...]]` sont à compléter (voir `docs/legal/README.md`).

Dernière mise à jour : [[date]]

## 1. Qui traite vos données

Le responsable du traitement est l'éditeur de GymIo, un particulier (l'"éditeur"), dont
l'identité est communiquée sur simple demande à l'adresse ci-dessous et aux autorités.
Pour toute question ou demande sur vos données : gymio.health@gmail.com.
Aucun délégué à la protection des données (DPO) n'est désigné : ce n'est pas obligatoire pour un
éditeur de cette taille, et l'éditeur répond lui-même aux demandes.

## 2. Principes

- GymIo collecte uniquement ce qui sert à faire fonctionner le suivi d'entraînement.
- Beaucoup d'informations de profil sont **facultatives** (date de naissance, sexe, taille, poids).
- GymIo **ne vend pas** vos données personnelles.
- Les données de santé ou assimilées ne sont traitées qu'avec votre **consentement explicite**,
  que vous pouvez retirer à tout moment.
- Vos données d'entraînement ne sont **jamais versées automatiquement** dans un jeu de données
  d'entraînement d'IA.

## 3. Données collectées

| Catégorie | Données | Obligatoire ? |
|---|---|---|
| Compte | e-mail, mot de passe (stocké uniquement sous forme de hash), pseudonyme | Oui |
| Identité | prénom, nom, téléphone, photo de profil | Non |
| Profil sportif | niveau déclaré, niveau calculé | Niveau calculé : produit par l'app |
| Profil physique | date de naissance, sexe | Non |
| Mensurations | poids, taille, tours (taille, bras...), avec leur date | Non |
| Contraintes physiques | zones du corps à ménager (ex. "cheville"), quand la fonction sera disponible | Non, consentement explicite |
| Activité Apple Santé | pas et activité, si vous activez la synchronisation | Non, consentement explicite |
| Entraînement | workouts, séances, exercices réalisés ou non, séries (charge, répétitions, durée, distance), records, statistiques | Produit par votre usage |
| Contenu créé | exercices personnalisés, photos et vidéos d'exercice | Non |
| Consentements | type, accordé ou refusé, date d'accord, date de retrait, version du texte accepté | Oui (preuve légale) |
| Abonnement | formule (Free / Premium), dates de début et de fin, historique | Oui |
| Technique | jeton de session, journaux serveur (date, route appelée, code d'erreur, adresse IP) | Oui |

Les **mensurations** (poids associé à la taille) et les **contraintes physiques** peuvent être des
données de santé au sens de l'article 9 du RGPD. Elles sont traitées uniquement sur la base de votre
consentement explicite, servent uniquement aux fonctions décrites ci-dessous, et vous pouvez les
supprimer à tout moment. GymIo ne pose pas de diagnostic médical.

GymIo est une application de bien-être et de suivi sportif, utilisée en dehors de tout parcours de
soins : aucun professionnel de santé n'accède à ces données et elles ne servent ni au diagnostic ni
au suivi médical. Elles ne sont donc pas hébergées chez un hébergeur certifié « données de santé »
(HDS), qui n'est exigé que pour les données collectées dans un cadre de soins.

## 4. Pourquoi et sur quelle base

| Finalité | Données | Base légale (RGPD) |
|---|---|---|
| Créer et sécuriser votre compte | compte, technique | Exécution du contrat (art. 6.1.b) |
| Suivre vos entraînements, calculer statistiques, records et niveau | entraînement, profil sportif | Exécution du contrat (art. 6.1.b) |
| Suivre votre évolution physique | mensurations | Consentement explicite (art. 9.2.a) |
| Filtrer les exercices incompatibles avec une contrainte | contraintes physiques | Consentement explicite (art. 9.2.a) |
| Synchroniser l'activité Apple Santé (`HEALTH_DATA`) | activité Apple Santé | Consentement explicite (art. 9.2.a) |
| Personnaliser les recommandations, y compris par IA (`PERSONALIZATION`) | profil sportif, entraînement, et mensurations / contraintes seulement si vous y avez consenti | Consentement (art. 6.1.a) |
| Statistiques d'usage anonymisées (`ANALYTICS`) | données d'usage agrégées | Consentement (art. 6.1.a) |
| Envoyer des nouveautés par e-mail (`MARKETING`) | e-mail | Consentement (art. 6.1.a) |
| Gérer l'abonnement Premium | abonnement | Exécution du contrat (art. 6.1.b) |
| Conserver la preuve de vos consentements, répondre aux autorités | consentements, technique | Obligation légale (art. 6.1.c) |
| Sécuriser le service, détecter les abus | technique | Intérêt légitime (art. 6.1.f) |

Refuser ou retirer un consentement facultatif ne bloque pas l'accès au reste de l'Application.
Le retrait ne remet pas en cause ce qui a été fait avant.

## 5. Intelligence artificielle

Les recommandations par IA sont produites par un modèle de langage **hébergé par l'éditeur**
(Ollama), et non par un fournisseur d'IA externe. Vos données envoyées au modèle ne quittent donc
pas l'infrastructure de l'éditeur. Elles ne servent pas à entraîner un modèle. Si un jour un
entraînement de modèle sur des données d'utilisateurs est envisagé, il fera l'objet d'un
consentement séparé, sur des données isolées des données de fonctionnement.

## 6. Qui accède à vos données

- L'éditeur, pour faire fonctionner et maintenir le service.
- Les prestataires techniques qui hébergent ou font fonctionner le service, chacun pour sa seule
  mission (liste à confirmer avec les contrats et les régions choisies, voir `README.md`) :
  - Render (États-Unis, région Francfort) : serveur de l'API et cache ;
  - Supabase (région eu-central-1, Francfort, Allemagne) : base de données PostgreSQL et fichiers
    des médias ;
  - Vercel (États-Unis) : diffusion de l'application web, sans accès aux données de compte ;
  - Resend (États-Unis) : envoi des e-mails de service (confirmation d'adresse, mot de passe
    oublié, prévenance avant suppression), qui reçoit votre adresse e-mail et votre prénom ;
  - Twilio (États-Unis) : envoi du code SMS quand vous vérifiez votre numéro de téléphone, qui
    reçoit ce numéro ;
  - Google, uniquement si vous choisissez « Continuer avec Google » : Google nous transmet votre
    identifiant Google, votre adresse e-mail et votre nom ; nous ne recevons pas votre mot de passe.
  - Les médias (photo de profil, photos et vidéos d'exercice) sont stockés chez Supabase
    (stockage privé, même région que la base, Francfort).
- Apple (HealthKit), uniquement si vous activez la synchronisation Apple Santé ; la lecture se fait
  sur votre appareil selon les autorisations que vous accordez dans iOS.
- [[Prestataire de paiement, quand Premium sera payant.]]
- Les autorités, sur demande légale.

Aucune donnée n'est vendue ni cédée à des annonceurs. L'Application n'affiche pas de publicité à ce
jour. Si de la publicité était introduite dans l'offre Free, aucun traceur publicitaire ne serait
déposé sans votre consentement préalable, et cette politique serait mise à jour avant.

Transferts hors Union européenne : plusieurs prestataires ci-dessus sont des sociétés américaines.
[[Préciser pour chacun la garantie : adhésion au Data Privacy Framework UE-États-Unis ou clauses
contractuelles types, à vérifier dans leurs DPA.]]

## 7. Durées de conservation

| Données | Durée |
|---|---|
| Compte et données d'entraînement | Tant que le compte est actif. Supprimées à la suppression du compte. |
| Compte inactif | Supprimé après 3 ans sans connexion, après un e-mail de prévenance 30 jours avant. |
| Mensurations, contraintes physiques | Jusqu'à leur suppression par vous, le retrait du consentement ou la suppression du compte. |
| Médias (photo de profil, photos et vidéos d'exercice) | Jusqu'à leur remplacement ou la suppression du compte. |
| Preuve des consentements | Durée du compte, puis [[5 ans]] (prescription), sous forme minimale (type, date, version). |
| Journaux techniques | [[12 mois]] maximum. |
| Sauvegardes | Effacées par rotation en [[30 jours]] maximum. Une donnée supprimée peut donc subsister jusqu'à ce délai dans une sauvegarde, sans être utilisée. |
| Données hors ligne sur votre téléphone | Jusqu'à la synchronisation, la déconnexion ou la désinstallation de l'Application. |
| Session | Le jeton de connexion expire au bout de 90 jours. |

## 8. Vos droits

Vous disposez des droits suivants (RGPD art. 15 à 22) :

- **Accès** et **portabilité** : Profil > Confidentialité > Exporter (fichier JSON).
- **Rectification** : directement dans Profil.
- **Effacement** : supprimer une mensuration, une séance, une série ou tout le compte
  (Profil > Compte, avec confirmation par mot de passe). La suppression du compte est définitive.
- **Retrait du consentement** : Profil > Confidentialité, à tout moment, aussi simplement que vous
  l'avez donné. L'historique de vos choix y est consultable.
- **Opposition** et **limitation** : par e-mail à gymio.health@gmail.com.
- **Directives post-mortem** : vous pouvez indiquer ce que deviennent vos données après votre décès
  (loi Informatique et Libertés, art. 85).

Une réponse est apportée dans un délai d'**un mois**, prolongeable de deux mois si la demande est
complexe. Une pièce d'identité peut être demandée en cas de doute raisonnable sur votre identité.

Si vous pensez que vos droits ne sont pas respectés, vous pouvez saisir la **CNIL**
(www.cnil.fr, 3 place de Fontenoy, TSA 80715, 75334 Paris Cedex 07).

## 9. Sécurité

- Mots de passe stockés uniquement sous forme de hash.
- Échanges chiffrés (HTTPS) entre l'Application et le serveur.
- Chaque utilisateur n'accède qu'à ses propres données (contrôle côté serveur).
- Médias (photos, vidéos) accessibles uniquement via une adresse non devinable, jamais listés publiquement.
- Base de données chiffrée au repos par l'hébergeur (Supabase).

En cas de violation de données présentant un risque pour vous, la CNIL est notifiée sous 72 heures
et vous êtes informé si le risque est élevé.

## 10. Mineurs

GymIo est réservé aux personnes de 15 ans et plus. Si vous avez moins de 15 ans, ne créez
pas de compte. Si nous apprenons qu'un compte appartient à une personne trop jeune, il est supprimé.

## 11. Modifications

Cette politique peut évoluer. En cas de changement important (nouvelle finalité, nouveau
destinataire, publicité), vous serez informé dans l'Application et, si un consentement est requis,
il vous sera redemandé. La version que vous avez acceptée est enregistrée avec la date.
