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
