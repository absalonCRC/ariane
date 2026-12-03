# Direction d’interface — ariane

Ces règles décrivent les écrans de la branche `codex/0.9.5`. La galerie montre les parcours de création, d’écriture, de recherche et de comparaison dans leurs fenêtres réelles. [Galerie macOS et Chrome](docs/media/README.md)

## Cadre et typographie

L’accueil propose deux parcours. **Créer un projet** accorde la première place au nom. Les détails et les exemples des modèles se déplient sur demande. **Ouvrir un projet** consacre la page au champ de recherche et à la liste des projets épinglés, récents ou archivés.

Dans un projet, le logo, la capsule du titre et le classeur forment le cadre de navigation. Profil, Paramètres et Smart-tags occupent la zone centrale. L’onglet **Capture** liste les idées dans le classeur. La sélection ouvre la note en lecture seule dans la zone d’écriture. Versions reprend le cadre du manuscrit avec ses propres outils de comparaison. Les confirmations utilisent un dialogue.

Les titres emploient `--literary` (EB Garamond), les commandes et les champs `--ui`, les contenus de code `--mono`. Le nom visible reste `ariane`. Les palettes claire/sombre et leurs accents viennent de `src/styles/tokens.css` et `src/styles/theme.css` ; les pages partagent ces variables.

## Espacement

L’échelle commune vit dans `src/styles/tokens.css` : 4, 8, 12, 16, 24, 32, 40, 48, 64 et 96 px. Les feuilles des pages utilisent les variables `--space-*`.

- 8–16 px relient des commandes ou les éléments d’un champ.
- 24–32 px séparent des groupes de réglages ou un titre de son contenu.
- 40–48 px forment les gouttières entre colonnes et les marges latérales sur grand écran.
- Le contenu commence à 96 px du haut, réduit à 80 px dans une fenêtre basse. La navigation de retour occupe la ligne qui précède le titre.
- La largeur utile atteint 1280 px dans la zone centrale. Au-delà, le contenu reste centré dans cette zone. Les textes explicatifs gardent une mesure d’environ 65 caractères.

Les groupes de réglages utilisent deux colonnes au plus et s’empilent lorsque chacune ne peut plus conserver une largeur lisible. Le catalogue des smart-tags réserve une colonne à la sélection et une autre au détail. La liste des captures occupe la largeur du classeur. Le calendrier reste une grille annuelle avec défilement horizontal local sur petit écran. Aucun débordement du document ne doit servir à masquer une grille trop large.

## Densité et continuité

Les pages utilisent l’espace selon leur fonction : comparaison côte à côte dans Versions, groupes de formulaires dans Paramètres, activité et manuscrit dans Profil. Elles partagent un axe d’alignement mais ne prennent pas la grande marge supérieure réservée au manuscrit immersif. Les sections restent sur la feuille commune, sans empilement de cartes décoratives.

Les états actifs, le focus et les outils de chaque mode restent explicites. Le manuscrit et les traitements en arrière-plan restent montés ; seule leur présentation est masquée. Les opérations occupées verrouillent la navigation du cadre jusqu’à leur fin.

Les boutons utilisent un contour circulaire ou en capsule, également au survol et lorsqu’ils sont actifs. La sélection reprend le bleu du classeur, qui sert aussi au contour du focus clavier. Dans la marge documentaire, chaque mention apparaît dans sa couleur. Au survol ou au focus clavier, un fond légèrement teinté avec le même arrondi de 18 px que la fiche ouverte révèle le contexte et un court extrait de la fiche, lorsqu’il est disponible. Les champs sur une ligne et les sélecteurs adoptent l’arrondi des commandes. Les zones de saisie multiligne reprennent l’arrondi des fiches. Les icônes et libellés des commandes sont centrés dans leur surface. Les lignes de navigation conservent leur hiérarchie de lecture.

## Mouvement et vérification

Le changement de page utilise au plus une apparition de 150 ms en opacité, supprimée en mouvement réduit. Les notifications globales et leurs actions utilisent la capsule supérieure. Dans la recherche, les résultats des vaults apparaissent près du champ. Dans le manuscrit, les annotations restent ancrées à leur passage. Vérifier le rendu clair et sombre, les fenêtres larges/étroites, le clavier et la restauration du contexte d’écriture.
