# Recette d’interface pour ariane 1.0

## Critères

- Garder le texte au centre, conserver les repères du livre et rendre lisible la différence entre sélection, action et information.
- Contrôler le contenu, le clavier et le retour au point de départ. Sur fenêtre étroite, relever la position des commandes après stabilisation. Vérifier les thèmes, les libellés traduits, les mouvements réduits et les états secondaires.
- Distinguer une recette avec un projet fictif, un composant isolé alimenté par des données de test et un essai du bundle macOS. Les contrôles automatisés ne valent pas une validation des moteurs réels.

## Couverture

| Parcours | Vérifications effectuées | Portée |
| --- | --- | --- |
| Accueil, projet vide, création et reprise | Accueil, formulaire, catalogue, projet vide, premier texte, changement de projet et réouverture. | Navigateur et essais macOS. |
| Classeur, navigation et menus | Création au clavier, aperçu, préparation, sélection par plage, déplacement, corbeille et restauration. Menu du projet et arborescence aux flèches. | Navigateur, clavier et thèmes. |
| Capture et boîte de réception | Aperçu indisponible sur le Web. Fenêtre de capture, erreurs, origine, liste, recherche, rangement. | Saisie, enregistrement et lecture sur macOS. Composants isolés pour les cas d’erreur et de rangement. |
| Écriture | Titre, polices, focus, réglages rapides, compteur, objectif, minuteur, sélection, formulation, blanc, repères et annotation. | Navigateur et essais macOS des annotations. |
| Dictée, lecture et prédiction | Raccourci, absence du moteur, enregistrement, copie après interruption, réglages, lecture d’une sélection. | Rendu sur données de test et tests automatiques. Aucun contrôle de la qualité audio ou linguistique. |
| Paramètres et profil | Six rubriques, raccourcis, conflit, modules, thème, identité, édition, annulation et calendrier. | Navigateur, sans téléchargement de modèle. |
| Recherche et sources | Commandes, sections, recherche simple et structurée, bibliothèque, fiches, lectures, occurrences, notes et historique latéral. | Navigateur, essais macOS des fiches et tests de composants. |
| Documents, entités et mémoire | PDF, sélection de zone, défilement, identification, relation, fiche, repères temporels, extraits, rapprochements, références et activité. | PDF de test lu par PDF.js et composants alimentés par des données fictives. |
| Smart-tags | Titre et étiquette en ligne, création, catégorie, propriété, affectation, annulation de fusion, filtre, tableau et saisie par ligne. | Navigateur, dont le passage d’une valeur saisie à la valeur héritée. |
| Versions et variantes | Chronologie, comparaison, palette, variante créée, saisie indépendante, relecture, choix de passage, retour au clavier et réouverture. | Navigateur et tests de fusion. Aucune fusion dans un projet réel. |
| Import et export | Aperçu d’import, liste, résultat, export Markdown du projet et d’une section, export PDF et contrôle du texte. | Import Markdown et export PDF sur macOS, export Web et composants d’import isolés. |
| Messages et erreurs | Récupération et indexation dans la capsule, actions de reprise et erreurs de capture. | États simulés des composants. Les tests de données traitent les erreurs du moteur. |

## Témoins de navigation et de capture

Le projet de test « Les oiseaux du large » a été créé vide. Cinq entrées ont été nommées dans le classeur. Après passage en corbeille et restauration de deux scènes ensemble, les cinq entrées étaient présentes. Maj + F10 puis Échap redonne le focus au titre de scène. À 390 px, les positions de l’ajout, de la capsule et du menu du projet sont identiques avant et après ouverture. Avec les mouvements réduits, le menu ne joue aucune animation.

La maquette de test isolée emploie les composants de capture du produit et des réponses synthétiques. Dans une fenêtre de 660 × 350 puis de 420 × 240, la zone de déplacement et les boutons sont distincts. Trois points par bouton ont été vérifiés, y compris pour Réessayer après une erreur. La lecture d’une capture courte n’hérite plus de la demi-hauteur de fenêtre réservée au bas du manuscrit. La destination, les champs et les commandes tiennent dans la fenêtre de 1280 × 800 du scénario. À 390 px, le formulaire se lit sur une colonne.

Dans la version macOS isolée, le projet « Les heures du quai » a été créé vide. La première scène « Le départ » contient 34 mots et une annotation sur « le port était désert ». Un redimensionnement pendant la saisie conserve le brouillon. Un clic au centre de « Terminer » ferme la capture rapide. Le texte complet est présent dans la boîte de réception et dans sa base de données. Le retour à l’éditeur conserve la scène.

Le sélecteur natif a ouvert « Lettres de la digue.md ». L’aperçu indique un texte, puis l’import ajoute cette scène de 25 mots. Les deux textes enregistrés en SQLite correspondent octet pour octet aux fichiers Markdown du projet. Le texte importé correspond aussi au fichier source. L’annotation reste séparée.

Après recompilation et relance, « Le départ » est de nouveau la scène active. Le chevron disparaît dans « Lettres de la digue » et revient avec « Le départ ». Il ouvre bien la note « Vérifier l’heure du premier départ. ». Un second clic sur « Annoter » laisse la modification provisoire dans le champ et le pointeur sur la commande ne masque plus « Annotations du manuscrit ». Échap restitue la sélection « le port était désert ». Le mode focus masque le chevron, puis le rend à la sortie. Après fermeture, la base contient la note d’origine sur ce seul passage. La boîte de réception contient une capture terminée et le brouillon vide suivant.

## Écriture, documents et retours au clavier

Le bouton d’essai de formulation garde ses coordonnées après ouverture à 1280, 390 et 320 px. Échap rend les 37 caractères sélectionnés à CodeMirror. Le retour à l’original après essai puis l’annulation de l’insertion d’un blanc avec indice rendent le texte initial. Le micro reste à la même place à 320 px, y compris quand son message prend deux lignes. Une transcription en attente se rouvre après Échap sans nouvelle demande de micro. Le test ajouté dans `voice-button.test.tsx` a reproduit la perte d’accès avant correction.

Le retour dans une scène pouvait faire disparaître son chevron d’annotation quand CodeMirror rechargeait ses libellés. Le test ajouté dans `writing-aids.test.ts` échouait avant correction. Dans l’éditeur isolé alimenté par les deux scènes de test, le chevron revient uniquement sur la bonne scène et disparaît en lecture seule. La commande ouverte ne superpose plus son infobulle au formulaire. Un second clic sur « Annoter » conserve le texte saisi et Échap restitue la sélection. À 320, 390 et 1280 px, le déplacement du déclencheur reste inférieur à un pixel CSS.

Dans les paramètres, le conflit entre les touches du classeur et du mode focus est signalé, puis une nouvelle combinaison peut être attribuée et réinitialisée. Le calendrier change de semaine au clavier. Échap annule l’édition du profil et rend le focus à la commande de modification.

Le tag « Traversée » reste à côté du titre. Le tableau présente les sept passages de la scène, y compris les lignes vides. Sur le premier, la valeur « La poste » remplace temporairement « La digue ». Rétablir la valeur héritée refait apparaître « La digue ». Le panneau de fusion rend la main à son bouton avec Échap. Les propriétés restent dans la largeur de la fiche à 320 et 390 px, ainsi qu’à 780 et 840 px avec classeur ouvert.

Le lecteur PDF isolé a ouvert un fichier produit par l’export natif. Flèche droite puis Maj + flèche bas déplacent et redimensionnent le cadre. Le choix de zone et la sélection persistent à 125 % après passage de 1280 à 390 px. Le rendu du rectangle est contrôlé à l’échelle de la page. Cet essai ne valide pas les permissions d’accès à un vault.

## Versions et changements de contexte

La variante « Le retour par la falaise » contient une phrase de plus. Le texte de 442 caractères et sa variante de 502 caractères ont été comparés intégralement après bascule. La relecture permet de retirer et de rétablir un passage. Échap revient à « Relire et intégrer ». À 390 px, la comparaison et ses commandes partagent le même défilement. Le menu du projet et l’historique latéral restent accessibles ensemble.

Les passages successifs entre « Les oiseaux du large » et le projet vide « Les jours de brume » rendent bien le texte attendu à chaque changement et après rechargement. Pour le projet vide, le contrôle exclut le texte indicatif de CodeMirror. La zone de contenu est vide et le compteur indique zéro mot.

## Intégration

La galerie locale rassemble 103 vues en 12 rubriques, dont 68 comparaisons avant/après. Chaque paire a les mêmes dimensions. Les écrans conditionnés par un moteur ou une erreur peuvent utiliser des données d’essai selon la couverture indiquée plus haut.

L’application de test s’appelle `ariane`. Son identifiant `fr.ariane.writer.synthetique-parcours-20261211` isole les données du profil habituel. La signature locale ad hoc est valide. Les noms des fichiers JavaScript d’entrée et des feuilles de style du paquet ont été comparés à ceux du build. Ce paquet de développement n’est pas notarié. La version déclarée reste 0.9.0.

`npm run verify` a contrôlé les ressources, les frontières d’architecture, 122 noms IPC, la compilation et Clippy. 27 tests Python, 507 tests TypeScript et 231 tests Rust ont réussi, soit 765 tests. La suite a ignoré 3 tests TypeScript et 12 tests Rust. Le build signale des fichiers JavaScript de plus de 500 ko après minification. Certains tests Node signalent un stockage local indisponible sans fichier dédié. Les mesures de performance, les téléchargements, les essais de modèles réels et une validation de distribution macOS demandent une campagne distincte.

## Dernière passe de lecture et de navigation

Les deux projets d’essai « Le port des brumes » et « À l’orée des dunes, les dernières lueurs du cap » ont servi à vérifier la reprise dans Chrome. Quatre changements de projet successifs puis un rechargement ont restitué le texte attendu. Le filtre `l'oree` a retrouvé le second livre. Le contenu des lignes de la première scène est identique aux 508 caractères du texte d’essai.

- Dans le classeur, Flèche bas sur le nom du livre ouvre les projets. Fin atteint la dernière commande et Échap rend le focus au titre. L’épilogue a été exclu puis réintégré au clavier. Le bord supérieur de l’aperçu suit la ligne survolée quand la hauteur disponible le permet. À 390 px, son bord inférieur est à 235 px et la liste commence à 243 px. La première scène et la dernière restent accessibles.
- Le titre long occupe deux lignes à 1 360 px et trois à 390 px, sans défilement interne. Après Entrée, le curseur est dans le manuscrit. La réouverture restitue le titre complet. Un retour collé au milieu du titre laisse une seule ligne logique. Un test DOM vérifie qu’Entrée en cours de composition ne valide pas le titre.
- Après ajout de `#Houle`, le tag reste près du titre. Le point hérité ne recouvre plus le premier mot du passage. En grand, le contrôle se termine à 357 px et le texte commence à 361 px. À 390 px, leurs bords se rejoignent à 44 px. Un clic au début du passage suivi de Maj et Flèche droite a sélectionné « À ».
- Avec « la », onze occurrences apparaissent, dont une seule entourée. Flèche haut depuis la première revient à la dernière. La croix retire les marques et garde le focus. Le déclencheur ne change pas de coordonnées à 320, 390, 768 et 1 360 px. La palette retrouve « Réglages » sans accent et la recherche de sections retrouve « L’île » avec « ile ». Échap après navigation a restitué les 37 caractères sélectionnés.
- En mouvement réduit, le passage de Textes à Sources puis Capture supprime la transition de la sélection, et l’aperçu apparaît sans animation. Le contrôle a été répété après réactivation des transitions.
- À 990 px, classeur ouvert, le nom « Le carnet des marées » tient en entier dans la capsule à côté du début du titre long. La répartition a été vérifiée à 320, 390, 520, 760, 800, 990 et 1 360 px. Avec un titre court, à 390 et 990 px, Entrée ouvre l’arborescence sans déplacer son bouton. Échap la ferme et rend le focus au bouton.
- La galerie locale complémentaire `output/playwright/interface-v1/lecture-et-classeur/comparatif.html` réunit 24 vues dont 16 comparaisons. Les 40 images ont été décodées et les dimensions de chaque paire contrôlées. Le titre long et la capsule sont comparés à leur état juste avant chacune de ces deux corrections. Les quatorze autres références proviennent de la passe précédente. Navigation aux flèches, taille réelle et retour par Échap ont été vérifiés à 390 px.

Le dernier passage de `npm run verify` a validé 27 tests Python, 510 tests TypeScript et 231 tests Rust, soit 768 réussites. La suite a ignoré 3 tests TypeScript et 12 tests Rust. Après le dernier ajustement CSS de la capsule, le contrôle d’architecture, le build et les 19 tests ciblés sur le titre, le dégagement du texte et la navigation dans la palette ont réussi.

Sur macOS, le profil isolé `fr.ariane.writer.synthetique-finitions-20261212` a servi à créer « Le carnet des marées » dans un répertoire d’essai, à saisir le titre long puis à écrire 23 mots. Avec « la », le cercle a suivi le passage du premier au deuxième résultat sur quatre et l’effacement a rendu le focus au champ. Après fermeture et réouverture avec la dernière correction, le titre complet, les deux paragraphes et les 23 mots sont revenus. À 990 × 700 points en thème sombre, classeur ouvert, la capsule affiche le nom entier du livre et le début du titre. Le titre du manuscrit tient sur deux lignes.

Le paquet de test se trouve dans `output/playwright/interface-v1/lecture-et-classeur/ariane.app`. La signature locale ad hoc est valide. Les fichiers d’entrée JavaScript et les feuilles de style correspondent au build vérifié. La version reste 0.9.0. Cette passe ne couvre ni les modèles réels, ni le microphone, ni la notarisation et la distribution.

## 12 décembre 2026 · Capsule et réglages d’écriture

Le déplacement du micro et de la loupe sur grand écran est intentionnel. La mesure antérieure du déclencheur à 1 360 px décrivait la version précédente. La nouvelle capsule doit garder un seul contour pendant le mouvement et laisser le clic atteindre sa cible. Le titre et le manuscrit restent montés. Les essais utilisent deux projets fictifs, « Les jardins de verre » et « Les granges blanches ».

### Dans Chrome

Après stabilisation, avec 84 mots, aucune note suggérée, un objectif de 250 mots et le minuteur à l’arrêt, les abscisses des bords gauches des boutons ont été arrondies au pixel. Le classeur est ouvert pour la mesure du compteur au-dessus de 760 px.

| Fenêtre | Micro au repos → déplié | Loupe au repos → dépliée | Largeur du formulaire |
| ---: | ---: | ---: | ---: |
| 1 360 | 578 → 422 | 750 → 906 | 527 |
| 1 101 | 449 → 292 | 620 → 777 | 527 |
| 1 100 | 420 → 420 | 648 → 648 | 352 |
| 990 | 365 → 365 | 593 → 593 | 352 |
| 768 | 301 → 301 | 508 → 508 | 352 |
| 761 | 301 → 301 | 501 → 501 | 352 |
| 760 | 250 → 250 | 478 → 478 | 352 |
| 390 | 70 → 70 | 270 → 270 | 352 |
| 320 | 70 → 70 | 200 → 200 | 296 |

- Aux neuf largeurs, le centre de chaque commande du compteur et du formulaire atteint la bonne cible. Le formulaire s’aligne sur le bord supérieur de la capsule à moins d’un pixel et ne dessine aucun fond ni ombre propre. La cible et **Aa** gardent leur position à l’ouverture de leurs réglages. La recherche et le message du micro se déploient également aux neuf largeurs. À 320 px, la hauteur du message s’adapte à son retour à la ligne.
- La lecture image par image a révélé du texte hors du contour pendant le déroulement et le repli. Après correction, la partie visible des commandes suit la forme. Un autre essai a montré un avertissement de boucle de redimensionnement en mouvement réduit. Le report de la mesure a supprimé l’avertissement lors du nouvel essai. À 390 px en mode focus, le compteur reste lisible et ses trois modes sont disponibles.
- La recherche parcourt les occurrences, la croix rend le focus au champ et Échap revient au manuscrit. La palette accepte les flèches. Une transcription synthétique en attente se rouvre après Échap et une recherche. Le bouton de fermeture explicite la retire. Ce parcours n’emploie aucun signal audio.
- Le compteur accepte un objectif de six phrases et signale qu’il est atteint. Rechargement, retrait et retour au bouton de la cible ont été vérifiés. **Aa** permet de parcourir les commandes de formatage avec les flèches et d’essayer l’interligne avant de le valider ou de l’annuler. Une mise en gras sur une sélection a été annulée, rétablie et annulée à nouveau. Dans Versions, les outils de comparaison ont remplacé les réglages d’écriture.
- Apparence a été contrôlée en français, anglais et espagnol à 320, 390, 761 et 1 360 px. La séance affiche son solde net et peut être terminée puis remise à zéro. Cinq bascules entre les projets puis un rechargement ont restitué le bon texte et le bon objectif. Une erreur de rechargement à chaud a été observée sur le serveur de développement pendant les modifications. Elle ne s’est pas reproduite après rechargement complet ni avec le build de production pendant ces parcours.

### Application macOS et limites

Le paquet local `output/playwright/interface-v1/atelier-ecriture/capsule/ariane.app` utilise le profil isolé `fr.ariane.writer.synthetique-capsule-20261212`. La signature locale ad hoc et la présence des fichiers d’entrée du build ont été contrôlées. Des gestes de glissement ont été envoyés à l’accueil et dans le projet. Un clic à la souris sur le titre a bien déplié la hiérarchie dans les deux cas. Le déplacement absolu de la fenêtre n’a pas été mesuré.

Dans un projet vide, Entrée passe du titre au manuscrit. Après insertion des 84 mots, l’objectif de 250 mots a été enregistré au clavier. Le minuteur a démarré, été mis en pause puis réinitialisé. La recherche de « le » est passée à la deuxième occurrence sur neuf. L’inspection en thème sombre montre le champ et le compteur dans un même contour. Après fermeture complète et réouverture, le titre, le texte intégral et l’objectif étaient présents. Une lecture de contrôle a retrouvé le même texte en SQLite et dans le miroir Markdown. Le contrôle SQLite `quick_check` a renvoyé `ok`.

La commande `RUST_TEST_THREADS=1 npm run verify` a réussi avec 521 tests TypeScript, 232 tests Rust et 27 tests Python. Trois tests TypeScript et douze tests Rust ont été ignorés. Les contrôles d’architecture, des ressources, du build et de Clippy ont réussi. Les avertissements de Vite sur la taille des fichiers et l’import de la fenêtre Tauri subsistent. La dictée sur microphone réel, les modèles vocaux et la notarisation restent hors de cette recette. La version est toujours 0.9.0.

La galerie autonome `output/playwright/interface-v1/atelier-ecriture/comparatif.html` comprend 24 vues, dont 15 comparaisons et la vidéo `capsule.mp4` de 15 secondes. Les 38 captures du navigateur sont intégrées. Les références de recherche et de dictée ont été prises juste avant l’unification du contour. Les autres précèdent la passe sur l’atelier d’écriture.

## 12 décembre 2026 · Gestes, lecture et confirmations

### Navigateur

Essais à la souris et au clavier sur des données synthétiques. Sur la version compilée dans Chrome, avec 84 mots, aucune note et sans objectif actif, les centres du micro et de la loupe ont été mesurés après stabilisation au repos puis à l’ouverture du compteur. Les abscisses sont en pixels CSS.

| Largeur | Micro | Loupe |
| ---: | ---: | ---: |
| 1 360 | 605 → 477 | 723 → 851 |
| 1 101 | 476 → 348 | 593 → 721 |
| 1 100 | 420 → 420 | 648 → 648 |
| 990 | 365 → 365 | 593 → 593 |
| 761 | 301 → 301 | 501 → 501 |
| 760 | 250 → 250 | 478 → 478 |
| 390 | 70 → 70 | 270 → 270 |
| 320 | 70 → 70 | 200 → 200 |

Le décalage sur grand écran libère la place pour les commandes dans un seul contour. Aux huit largeurs, les centres des commandes testées restent cliquables. **Aa** garde la même abscisse et le panneau s’ouvre sans débordement horizontal.

- La saisie directe a donné 22 px pour le texte, 13 px pour la marge, 790 px pour la colonne et 1,7 pour l’interligne. Le double-clic sur les curseurs a rétabli 26 px, 11 px, 750 px et 1,5. Le mode focus a conservé la sélection et le texte.
- Le minuteur a démarré, puis a été mis en pause et réinitialisé. Le compteur a signalé l’objectif atteint à 84 mots. Quatre changements rapides de scène et un rechargement ont restitué le texte et l’objectif.
- Après déplacement d’une scène et annulation depuis la capsule supérieure, les deux titres sont intacts. Le premier essai avait révélé une traduction de « La serre de novembre » en « La serre sur novembre ». La correction est couverte en français, en anglais et en espagnol.
- En thème sombre, la recherche a atteint la deuxième occurrence de « le » sur neuf. Depuis la mention de Jeanne, la fiche a mené au lecteur puis au passage signalé brièvement dans le manuscrit. Depuis la recherche, Échap a rendu la main au résultat puis au texte. En mouvement réduit, aucune animation active lors du contrôle et aucun mouvement du repère de reprise.
- La croix masque désormais la transcription en attente. Après un refus simulé du presse-papiers, le texte est resté disponible à la réouverture. La copie a ensuite abouti. Échap a annulé la demande de suppression et seule la confirmation a retiré le texte.

### macOS et limites

Le paquet local de débogage utilise l’identifiant isolé `fr.ariane.writer.synthetique-gestes-20261212`. À l’accueil puis dans le projet, un clic sur le titre a ouvert la hiérarchie après un geste de glissement. La position absolue de la fenêtre n’a pas été mesurée. Dans le projet vide « Le jardin SYNTHÉTIQUE », Entrée a transféré le focus du titre au manuscrit. Deux interruptions de la saisie automatisée ont conduit à reprendre l’essai par collage et par les menus natifs.

Le compteur a affiché dix mots. La saisie de 24 dans **Aa** a mis le curseur à 24 px. La fermeture du panneau a rendu le focus à son bouton. Après fermeture complète par le menu puis relance, le titre « Les lilas du matin », le texte intégral et le réglage de 24 px étaient présents. Le texte en SQLite et le miroir Markdown sont identiques. Le contrôle `quick_check` a renvoyé `ok`.

La commande `RUST_TEST_THREADS=1 npm run verify` a réussi. Le bilan est de 527 tests TypeScript, 232 tests Rust et 27 tests Python réussis, avec 3 tests TypeScript et 12 tests Rust ignorés. Les contrôles d’architecture, des ressources, du build et de Clippy ont réussi. Les avertissements de Vite sur la taille des fichiers et l’import de la fenêtre Tauri subsistent.

Le dossier local `output/playwright/interface-v1/finition-gestes/` contient la vidéo Chrome `gestes.mp4` de 19 secondes et `ariane.app` avec signature ad hoc vérifiée. Le microphone physique, les modèles vocaux et la notarisation restent hors de cette recette. La version reste 0.9.0.

## Reprise de l’écriture et comparaison · 12 décembre 2026

### Chrome

Le projet synthétique **La ligne des eaux** contient une scène de 101 mots. Le parcours filmé dans la version compilée montre l’ouverture du compteur, deux formulations de longueurs différentes, l’annulation d’un lien, la recherche de « lettre » et le retour depuis Versions.

- À 1 360 × 840, quatre clics successifs à la même position ont alterné entre les deux phrases. Le coin supérieur gauche du chevron est resté à 658,61 × 720,09 px. Les flèches ont également permis d’avancer et de revenir en mouvement réduit. Aucune animation n’était active aux points de contrôle de ce mode.
- Dans la fenêtre sombre de 820 × 680, la commande **Lien** est restée à 270,80 × 351,39 px quand le champ s’est déplié sous la dernière ligne. **Échap** a rendu le focus sans modifier le texte. La validation d’une adresse avec espace puis **⌘ Z** a rétabli le texte initial.
- Le retour depuis Versions laissait le classeur ouvert. Après correction, avec le classeur initialement replié à 820 × 680, le défilement mesuré est de 320 px avant et après. La dernière ligne est restée à 398,39 px du haut. Le manuscrit a retrouvé le focus.
- Une recherche infructueuse affiche une seule réponse pour le texte et les sources. La recherche de « lettre » puis **Occurrence suivante** a affiché la seconde des deux occurrences.
- La mise à la corbeille d’une scène temporaire puis **Annuler** a rétabli une seule ligne dans le classeur. La scène de départ est restée intacte.

Les abscisses suivantes sont celles des centres des commandes avant et après le survol du compteur, après stabilisation, sur la version compilée à 760 px de haut. Les trois centres répondaient au test de pointage dans les deux états.

| Largeur en px | Micro | Loupe | Compteur |
|---:|---:|---:|---:|
| 1 360 | 617 → 489 | 743 → 871 | 680 → 552 |
| 1 101 | 488 → 360 | 613 → 741 | 551 → 422 |
| 820 | 317 → 317 | 545 → 545 | 431 → 431 |
| 650 | 211 → 211 | 439 → 439 | 325 → 325 |
| 360 | 86 → 86 | 256 → 256 | 171 → 171 |

### macOS et contrôles du projet

La copie de développement `fr.ariane.writer.synthetique-reprise-20261212` a été ouverte avec un catalogue vide. Des gestes de glissement dans la barre de titre ont été suivis d’un clic sur le titre central à l’accueil puis dans le projet. Les deux menus se sont ouverts. Le déplacement absolu de la fenêtre n’a pas été mesuré.

Dans **Le phare SYNTHÉTIQUE**, une scène vide a reçu un titre et 18 mots. Depuis Versions, **Revenir au texte** a permis de poursuivre la même phrase sans clic dans l’éditeur. L’annulation d’un lien et la recherche de « bateau » ont conservé les 23 mots obtenus. Après fermeture complète et réouverture, le titre et le contenu étaient identiques. Une entrée et une sortie du mode focus ont également restitué le texte et les outils d’écriture.

La commande `RUST_TEST_THREADS=1 npm run verify` a réussi avec 531 tests TypeScript, 232 tests Rust et 27 tests Python. Trois tests TypeScript et douze tests Rust ont été ignorés. Les contrôles d’architecture, des ressources, de compilation et de Clippy ont réussi. Vite signale encore la taille de certains fichiers et l’import de la fenêtre Tauri. Node signale que le stockage local est indisponible dans certains processus de test.

Les fichiers locaux `reprise.mp4` (19 s), `ariane.app` et les journaux de contrôle sont dans `output/playwright/interface-v1/reprise/`. La signature ad hoc est vérifiée. Le microphone physique, les modèles vocaux réels et la notarisation ne sont pas couverts par cette passe. La version reste 0.9.0.

## Accueil et premiers écrans · 12 décembre 2026

### Tracé et navigation dans Chrome

Sur la version compilée à 1 360 × 840, les animations du fil gauche, des deux gestes du « a » puis du fil droit débutent à 0, 680, 1 100 et 1 580 ms. Le tracé se termine à 2 340 ms. La vidéo du parcours montre la progression du trait et le passage à l’écriture. Le formulaire s’ouvre aussi pendant le tracé. En mouvement réduit, les quatre chemins sont entièrement visibles dès le départ et le dépliage des détails est immédiat.

Les principaux écrans ont été contrôlés à la souris et au clavier, en clair et en sombre. Pour l’accueil et la création, les contrôles de largeur en français, anglais et espagnol ont couvert 320, 460, 561, 768 et 1 360 px. La feuille de style corrige notamment une troncature du titre central à 561 px. À 375 px, **Échap** replie les détails, puis retrouve le bouton de création. Le nom et le titre de la première scène sont conservés. Dans le catalogue, la croix ou **Échap** efface le filtre en conservant le focus. Un aller-retour entre Récents et Archives puis l’épinglage du projet ont conservé la teinte de sa couverture.

### Copie macOS isolée

Le paquet de développement `fr.ariane.writer.synthetique-accueil-20261212` a été lancé sans projet. Deux captures WebKit ont permis de voir le fil gauche partiellement dessiné avant la lettre, puis le rendu complet en mode sombre. Les durées précises ont été contrôlées dans Chrome. Des glissements dans le bandeau de l’accueil et du projet ont été suivis d’un clic sur le titre central. Les menus se sont ouverts. Le déplacement absolu de la fenêtre n’a pas été mesuré.

Dans **La jetée · SYNTHÉTIQUE**, les détails de la création ont été repliés puis repris avec le titre de scène **Le dernier bateau**. Après validation du dossier natif, le manuscrit avait le focus. La phrase saisie sans clic supplémentaire a été retrouvée dans le projet rouvert depuis le catalogue puis au redémarrage. La première relance par identifiant a dépassé le délai de l’outil de contrôle. La relance par le chemin du paquet a réussi.

La commande `RUST_TEST_THREADS=1 npm run verify` a réussi. Le bilan est de 534 tests TypeScript, 232 tests Rust et 27 tests Python réussis, avec 3 tests TypeScript et 12 tests Rust ignorés. Les avertissements de Vite sur la taille et l’import de la fenêtre Tauri et celui de Node sur le stockage local restent présents. La signature ad hoc de la copie macOS a été vérifiée. Le paquet n’est pas notarié. Les fichiers de recette locaux `accueil.mp4` (19 s), `ariane.app` et les journaux sont dans `output/playwright/interface-v1/accueil-fil/`.
