# Direction d’interface — ariane

Ces règles décrivent l’interface actuelle. La [galerie macOS et Chrome](docs/media/README.md) conserve les captures antérieures de la branche `codex/0.9.5`.

## Cadre et typographie

L’accueil propose deux parcours. **Créer un projet** accorde la première place au nom. Les détails du projet et le catalogue des modèles se déplient sur demande. **Ouvrir un projet** consacre la page au champ de recherche et à la liste des projets épinglés, récents ou archivés.

Dans un projet, le logo, la capsule du titre et le classeur forment le cadre de navigation. Profil, Paramètres et Smart-tags occupent la zone centrale. L’onglet **Capture** liste les idées dans le classeur. La sélection ouvre la note en lecture seule dans la zone d’écriture. Versions reprend le cadre du manuscrit avec ses propres outils de comparaison. Les confirmations utilisent un dialogue.

Les titres des pages emploient EB Garamond (`--literary`), les commandes et les champs Figtree (`--ui`), les contenus de code `--mono`. Le titre de la scène suit la police choisie pour le manuscrit. Les titres longs reviennent à la ligne sur la page, y compris pendant la saisie. Dans le classeur, ils peuvent être abrégés. La capsule répartit la place entre le chemin du projet et le titre de la scène. À 480 px ou moins, elle ne garde que le titre. Les smart-tags restent plus petits et au plus près de ce titre. Les points de couleur associés aux passages occupent la marge gauche. Le nom visible reste `ariane`.

Les palettes de `src/styles/theme.css` distinguent le papier ivoire ou graphite, la surface du classeur et les commandes en relief. Le bleu signale une sélection et le focus clavier. Le fil cuivré prolonge le symbole à l’accueil et revient en petit sous le titre de la scène. En lecture continue, le premier texte suit le titre du livre. Un trait centré sépare les scènes suivantes. En mode focus, ces repères et l’invite de la page vide disparaissent.

La reliure reprend la même teinte et la même initiale à l’accueil, près du titre du projet et dans la liste des projets du classeur. Son apparence reste stable après un tri, un filtrage ou un épinglage.

Un signet bleu distingue la scène ouverte. Une feuille vierge repère les scènes sans texte. Quand on lit le livre entier, la sélection passe à **Lire le manuscrit**. À droite des titres, l’œil apparaît au survol ou au focus et reste visible sur écran tactile. L’œil barré et l’italique distinguent les textes exclus. L’aperçu indique le nombre de mots de la scène ou le nombre de scènes du groupe. En fenêtre étroite, il laisse les lignes du classeur accessibles.

Dans **Sources**, le filtre précède les catégories de fiches. Le nombre de fiches s’aligne à droite et un filet relie les titres d’une catégorie ouverte. Le bouton de gestion reste accessible quand le vault est vide.

La fiche en marge et la source complète partagent le rendu des titres et paragraphes Markdown. Dans le lecteur, la fermeture reste accessible pendant le défilement. **Dans le manuscrit** sépare les références des mentions et montre chaque passage avec la scène correspondante. Le bleu indique le lien vers le texte. Le filet cuivré repère les notes de bas de page dépliées et le passage auquel se rapporte une annotation.

Le dialogue **Exporter le manuscrit** reprend le signet cuivré. Le titre, le format et le nombre de scènes suivent les choix de l’auteur. Si la sélection est vide, le dialogue l’indique à côté du sélecteur de contenu.

Dans **Versions**, un signet cuivré distingue les versions nommées. Les points bleus reliés par un filet regroupent les sauvegardes d’une séance. La comparaison associe le rouge et le texte barré aux retraits, le vert et le soulignement aux ajouts. Si l’espace manque pour la liste de gauche, le sélecteur au-dessus du texte permet toujours de changer de scène.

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

Les boutons utilisent un contour circulaire ou en capsule, également au survol et lorsqu’ils sont actifs. La sélection reprend le bleu du classeur, qui sert aussi au contour du focus clavier. Dans la marge documentaire, chaque mention apparaît dans sa couleur. Au survol ou au focus clavier, un fond légèrement teinté avec le même arrondi de 18 px que la fiche ouverte révèle le contexte et un court extrait de la fiche, lorsqu’il est disponible. Les champs courts de la barre d’outils suivent l’arrondi des commandes. Dans les formulaires de tags et d’entités, des coins de 10 px laissent les valeurs bien alignées sous leurs libellés. Les zones de saisie multiligne reprennent l’arrondi des fiches. Les commandes isolées sont centrées. Dans les listes, les libellés s’alignent à gauche et le fond de sélection épouse la ligne.

Le micro, le compteur, l’objectif, le minuteur et la recherche partagent une seule capsule. Un seul fond et une seule ombre suivent son contour, y compris pendant le déploiement. Au-delà de 1 100 px, le micro et la loupe s’écartent volontairement pour laisser place aux outils. En fenêtre étroite, ils restent à portée du pointeur et la capsule s’étend vers le haut en contournant ses voisins. La progression suit tout le bord extérieur. Le minuteur teinte légèrement la surface.

La recherche conserve son ancrage au-dessus du compteur, dans cette même capsule. Les commandes et les sections apparaissent dans une liste verticale. Le résultat sélectionné reste visible pendant la navigation au clavier. Les deux flèches du champ de recherche parcourent les occurrences dans le texte. Une teinte de surligneur repère les occurrences visibles. Seule l’occurrence active porte le cercle cuivré. La croix efface la saisie et garde le champ actif. En fenêtre étroite, le compteur affiche uniquement la position et le total, tout en conservant la portée pour les lecteurs d’écran.

**Aa** et **Paramètres → Apparence** partagent quatre curseurs et leurs valeurs chiffrées. Dans **Aa**, les commandes de formatage forment deux rangées de sept. Le nom de la police, le mode de concentration et le défilement choisis accompagnent leurs pictogrammes. La page Apparence affiche les noms des polices et un extrait pour en juger la taille et l’interligne.

Quand le classeur reste ouvert, la largeur utile de la page détermine la disposition des catalogues et des formulaires. La ligne choisie reste identifiable. En lecture, l’extrait reprend le caractère du manuscrit et les indications de provenance restent dans le caractère de l’interface.

## Mouvement et vérification

Le changement de page utilise au plus une apparition de 150 ms en opacité, supprimée en mouvement réduit. Les notifications globales et leurs actions utilisent la capsule supérieure. Dans la recherche, les résultats des vaults apparaissent près du champ. Dans le manuscrit, les annotations restent ancrées à leur passage. Vérifier le rendu clair et sombre, les fenêtres larges/étroites, le clavier et la restauration du contexte d’écriture.

### Retour au manuscrit et interactions

Les poignées latérales se révèlent au survol ou au focus clavier. Le fond bleu accompagne la sélection dans le classeur. Lors d’un déplacement, le trait d’insertion et le libellé de destination restent associés à la même ligne. Le titre et le contenu du manuscrit conservent leur colonne.

La capsule affiche le nombre de notes suggérées dès la première suggestion. Un zéro confirmé reste accessible aux lecteurs d’écran. Le bouton **Aa** révèle ses réglages à partir de son coin inférieur droit. Les indicateurs des modes restent sur le choix enregistré pendant un aperçu. Une valeur saisie hors des limites affiche les bornes et le pas du réglage.

Le lecteur documentaire s’ouvre depuis la fiche quand leurs surfaces se recouvrent. La ligne de reprise reçoit une légère teinte cuivrée pendant moins d’une seconde. Les effets de tracé, de déplacement et de reprise respectent la réduction des animations. Le mode focus masque ces repères.

### Sélection et comparaison

Le champ de lien et les essais prolongent la barre de sélection. La rangée de commandes reste au même endroit lorsque le formulaire s’ouvre. En fin de texte, elle privilégie l’espace libre sous la dernière ligne. Pendant une comparaison au pointeur, la zone de clic du chevron reste sous la souris jusqu’à ce qu’elle en sorte. Le rang apparaît au survol et au focus clavier.

La recherche indique le périmètre examiné. Une fois les deux recherches terminées, une seule phrase signale l’absence de résultat. Sur petite fenêtre, la portée complète reste accessible aux lecteurs d’écran.

### Le fil de l’accueil

Le fil entre par le bord gauche en 680 ms et rejoint le premier trait du « a ». La lettre se dessine en deux gestes de 420 et 480 ms. Sa terminaison lance le fil de droite, qui rejoint le bord en 760 ms. Les boucles se resserrent dans les fenêtres étroites. Les commandes sont utilisables pendant le dessin. Au retour du formulaire ou du catalogue, le dessin est déjà complet. La réduction des animations présente immédiatement l’ensemble.

Dans le formulaire, la couverture vierge porte un rappel du fil. L’initiale apparaît à la saisie et la teinte rejoint celle de la bibliothèque. Le filet sous le nom accompagne le focus. Les panneaux facultatifs se replient sans effacer le brouillon.
