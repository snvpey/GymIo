# Politique de confidentialité de GymIo

Version `2026-12-v2`. Dernière mise à jour : 26 décembre 2026.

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
- GymIo **n'utilise pas d'intelligence artificielle** et ne transmet vos données à aucun service d'IA.

## 3. Données collectées

| Catégorie | Données | Obligatoire ? |
|---|---|---|
| Compte | e-mail, pseudonyme, identifiant de votre compte Apple ou Google (GymIo ne gère aucun mot de passe) | Oui |
| Identité | prénom, nom, téléphone, photo de profil | Non |
| Profil sportif | niveau déclaré, niveau calculé | Niveau calculé : produit par l'app |
| Profil physique | date de naissance, sexe du corps (sert à afficher le bon bonhomme et à ajuster certains calculs) | Non |
| Mensurations | poids, taille, tours (taille, bras...), avec leur date | Non |
| Contraintes physiques | zones du corps à ménager (ex. "cheville") | Non, consentement explicite |
| Apple Santé | nombre de pas et poids, lus si vous l'autorisez (rien n'est écrit dans Apple Santé) | Non, consentement explicite |
| Entraînement | workouts, séances, exercices réalisés ou non, séries (charge, répétitions, durée, distance), records, statistiques | Produit par votre usage |
| Contenu créé | exercices personnalisés, photos et vidéos d'exercice | Non |
| Profil social | bio, notes et articles, abonnements et abonnés, bravos, commentaires, repartages, messages, comptes bloqués, réglages de visibilité | Non |
| Consentements | type, accordé ou refusé, date d'accord, date de retrait, version du texte accepté | Oui (preuve légale) |
| Abonnement | formule (Free / Premium), dates de début et de fin, historique, quand l'offre Premium sera ouverte | Oui |
| Technique | jeton de session, journaux serveur (date, route appelée, code d'erreur, adresse IP), jeton Apple conservé uniquement pour révoquer l'accès à la suppression du compte (si vous utilisez « Continuer avec Apple ») | Oui |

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
| Personnaliser les recommandations (`PERSONALIZATION`) | profil sportif, entraînement, et mensurations / contraintes seulement si vous y avez consenti | Consentement (art. 6.1.a) |
| Statistiques d'usage anonymisées (`ANALYTICS`) | données d'usage agrégées | Consentement (art. 6.1.a) |
| Envoyer des nouveautés par e-mail (`MARKETING`) | e-mail | Consentement (art. 6.1.a) |
| Gérer l'abonnement Premium | abonnement | Exécution du contrat (art. 6.1.b) |
| Conserver la preuve de vos consentements, répondre aux autorités | consentements, technique | Obligation légale (art. 6.1.c) |
| Sécuriser le service, détecter les abus | technique | Intérêt légitime (art. 6.1.f) |

Refuser ou retirer un consentement facultatif ne bloque pas l'accès au reste de l'Application.
Le retrait ne remet pas en cause ce qui a été fait avant.

## 5. Génération de programmes

Les programmes proposés par le générateur sont calculés par des **règles fixes** (muscles choisis,
contraintes physiques déclarées, exercices faits récemment). Aucune intelligence artificielle ni
modèle de langage n'intervient, et aucune donnée n'est envoyée à un service d'IA. Si une fonction
d'IA est ajoutée un jour, elle fera l'objet d'une mise à jour de cette politique et, si elle utilise
vos données, d'un consentement séparé.

## 6. Qui accède à vos données

- L'éditeur, pour faire fonctionner et maintenir le service.
- Les autres utilisateurs de GymIo, selon vos réglages de visibilité :
  - à l'inscription, l'écran « Ton profil est public » vous demande si votre profil est public,
    l'interrupteur étant déjà activé ; vous pouvez le désactiver à ce moment-là ou plus tard,
    à tout moment, dans Réglages, Confidentialité ;
  - profil public : tout utilisateur de GymIo voit votre pseudonyme, votre photo, votre bio, vos
    notes et articles publics, et ce que vous choisissez d'afficher (nombre de séances et
    évolution, records, muscles travaillés sur 30 jours) ; vos séances terminées sont partagées
    dans le fil de vos abonnés si l'option est activée (elle l'est par défaut pour un compte créé
    à partir du 26 décembre 2026) ;
  - profil privé : les autres utilisateurs voient seulement votre pseudonyme et votre photo, vos
    abonnés acceptés voient le reste ;
  - votre poids, votre taille, vos mensurations, votre IMC, vos calories et vos consentements ne
    sont jamais visibles par un autre utilisateur, quel que soit le réglage ;
  - les comptes créés avant le 26 décembre 2026 gardent les réglages qu'ils avaient choisis.
- Les prestataires techniques qui hébergent ou font fonctionner le service, chacun pour sa seule
  mission :
  - Render (États-Unis, région Francfort) : serveur de l'API et cache ;
  - Supabase (région eu-central-1, Francfort, Allemagne) : base de données PostgreSQL et fichiers
    des médias ;
  - Resend (États-Unis) : envoi de l'e-mail de prévenance avant la suppression d'un compte
    inactif, qui reçoit votre adresse e-mail et votre prénom ;
  - Twilio (États-Unis) : envoi du code SMS quand vous vérifiez votre numéro de téléphone, qui
    reçoit ce numéro (uniquement si vous lancez cette vérification) ;
  - Apple, si vous choisissez « Continuer avec Apple » : Apple nous transmet un identifiant, votre
    adresse e-mail (ou une adresse relais si vous choisissez de masquer la vôtre) et, à la première
    connexion, votre nom ; nous ne recevons pas votre mot de passe ;
  - Google, si vous choisissez « Continuer avec Google » : Google nous transmet votre
    identifiant Google, votre adresse e-mail et votre nom ; nous ne recevons pas votre mot de passe.
  - Les médias (photo de profil, photos et vidéos d'exercice) sont stockés chez Supabase
    (stockage privé, même région que la base, Francfort).
- Apple (HealthKit), uniquement si vous activez la synchronisation Apple Santé ; la lecture se fait
  sur votre appareil selon les autorisations que vous accordez dans iOS.
- Le prestataire de paiement, qui sera ajouté à cette liste avant l'ouverture de l'offre Premium payante.
- Les autorités, sur demande légale.

Aucune donnée n'est vendue ni cédée à des annonceurs. L'Application n'affiche pas de publicité à ce
jour. Si de la publicité était introduite dans l'offre Free, aucun traceur publicitaire ne serait
déposé sans votre consentement préalable, et cette politique serait mise à jour avant.

Transferts hors Union européenne : plusieurs prestataires ci-dessus sont des sociétés américaines.
La base de données, les médias et le serveur de l'API sont hébergés dans la région de Francfort
(Allemagne). Quand un prestataire peut accéder aux données depuis l'extérieur de l'Union
européenne, le transfert est encadré par les clauses contractuelles types de la Commission
européenne prévues dans son accord de traitement des données et, pour les prestataires qui y
adhèrent, par le cadre de protection des données UE-États-Unis (Data Privacy Framework).

## 7. Durées de conservation

| Données | Durée |
|---|---|
| Compte et données d'entraînement | Tant que le compte est actif. Supprimées à la suppression du compte. |
| Compte inactif | Supprimé après 3 ans sans connexion, après un e-mail de prévenance 30 jours avant. |
| Mensurations, contraintes physiques | Jusqu'à leur suppression par vous, le retrait du consentement ou la suppression du compte. |
| Médias (photo de profil, photos et vidéos d'exercice) | Jusqu'à leur remplacement ou la suppression du compte. |
| Preuve des consentements | Durée du compte, puis 5 ans (prescription), sous forme minimale (type, date, version). |
| Journaux techniques | 12 mois maximum. |
| Sauvegardes | Effacées par rotation en 30 jours maximum. Une donnée supprimée peut donc subsister jusqu'à ce délai dans une sauvegarde, sans être utilisée. |
| Données hors ligne sur votre téléphone | Jusqu'à la synchronisation, la déconnexion ou la désinstallation de l'Application. |
| Session | Le jeton de connexion expire au bout de 90 jours. |

## 8. Vos droits

Vous disposez des droits suivants (RGPD art. 15 à 22) :

- **Accès** et **portabilité** : Profil > Confidentialité > Exporter (fichier JSON).
- **Rectification** : directement dans Profil.
- **Effacement** : supprimer une mensuration, une séance, une série ou tout le compte
  (Profil > Compte, en tapant SUPPRIMER pour confirmer). La suppression du compte est définitive.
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

- Aucun mot de passe : la connexion passe uniquement par Apple ou Google, qui vérifient votre identité.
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
