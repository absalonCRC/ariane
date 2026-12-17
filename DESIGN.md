# Direction d’interface — ariane

Ces règles décrivent l’interface actuelle. La [galerie macOS et Chrome](docs/media/README.md) conserve les captures antérieures de la branche `codex/0.9.5`.

## Cadre et typographie

À chaque changement de page, le fil se dessine en suivant la boucle. Ajouter ou retirer un tag fait fondre les couleurs sans redessiner le fil. En mouvement réduit, le résultat est immédiat. Le fil sous le titre prend la couleur du smart-tag de la page. Plusieurs tags composent un dégradé de gauche à droite dans l’ordre du titre. Sans tag de page, le fil garde la couleur d’accent du thème.

L’accueil propose deux parcours. **Créer un projet** accorde la première place au nom. Les détails du projet et le catalogue des modèles se déplient sur demande. **Ouvrir un projet** consacre la page au champ de recherche et à la liste des projets épinglés, récents ou archivés.

Depuis le projet, l’accueil présente ces deux mêmes choix sans rejouer le tracé. **Créer un projet** reçoit le clavier. Le livre ouvert désigne le retour au projet et la flèche de la page revient à l’accueil. Le manuscrit retrouve sa sélection, son défilement et ses annulations.

Dans un projet, la couverture et le nom du projet ouvrent le classeur. Le bouton Focus reste à droite du menu, au même emplacement dans les deux modes. Profil, Paramètres et Smart-tags occupent la zone centrale. L’onglet **Capture** liste les idées dans le classeur. La sélection ouvre la note en lecture seule dans la zone d’écriture. Versions reprend le cadre du manuscrit avec ses propres outils de comparaison. Les confirmations utilisent un dialogue.

Les titres des pages emploient EB Garamond (`--literary`), les commandes et les champs Figtree (`--ui`), les contenus de code `--mono`. Le titre de la scène suit la police choisie pour le manuscrit. Les titres longs reviennent à la ligne sur la page, y compris pendant la saisie. Dans le classeur, ils peuvent être abrégés. La capsule répartit la place entre le chemin du projet et le titre de la scène. À 480 px ou moins, elle ne garde que le titre. Les smart-tags restent plus petits et au plus près de ce titre. Les points de couleur associés aux passages occupent la marge gauche. Le nom visible reste `ariane`.

Les palettes de `src/styles/theme.css` distinguent le papier ivoire ou graphite, la surface du classeur et les commandes en relief. Le bleu signale une sélection et le focus clavier. Le fil cuivré prolonge le symbole à l’accueil et revient en petit sous le titre de la scène. En lecture continue, le premier texte suit le titre du livre. Un trait centré sépare les scènes suivantes. En mode focus, ces repères et l’invite de la page vide disparaissent.

La reliure reprend la même teinte et la même initiale à l’accueil, près du titre du projet et dans la liste des projets du classeur. Son apparence reste stable après un tri, un filtrage ou un épinglage.

Un signet bleu distingue la scène ouverte. Une feuille vierge repère les scènes sans texte. Quand on lit le livre entier, la sélection passe à **Lire le manuscrit**. À droite des titres, l’œil apparaît au survol ou au focus et reste visible sur écran tactile. L’œil barré et l’italique distinguent les textes exclus. L’aperçu indique le nombre de mots de la scène ou le nombre de scènes du groupe. En fenêtre étroite, il laisse les lignes du classeur accessibles.

Dans **Sources**, le filtre précède les catégories de fiches. Le nombre de fiches s’aligne à droite et un filet relie les titres d’une catégorie ouverte. Le bouton de gestion reste accessible quand le vault est vide.

Les smart-tags du titre sont centrés à côté du titre et leur fond apparaît au survol ou au focus clavier.

La fiche en marge et la source complète partagent le rendu des titres et paragraphes Markdown. Dans le lecteur, la fermeture reste accessible pendant le défilement. **Dans le manuscrit** sépare les références des mentions et montre chaque passage avec la scène correspondante. Le bleu indique le lien vers le texte. Le filet cuivré repère les notes de bas de page dépliées et le passage auquel se rapporte une annotation.

Le dialogue **Exporter le manuscrit** reprend le signet cuivré. Son aperçu montre le nom proposé, le format et les scènes à exporter. Le détail suit l’ordre du classeur et signale les exceptions à l’inclusion dans le manuscrit. Les commandes restent accessibles pendant le défilement. La fermeture laisse l’export se poursuivre. La progression, l’annulation, le résultat et le réessai occupent le même emplacement.

Dans **Versions**, un signet cuivré distingue les versions nommées. Les points bleus reliés par un filet regroupent les sauvegardes d’une séance. La comparaison associe le rouge et le texte barré aux retraits, le vert et le soulignement aux ajouts. Si l’espace manque pour la liste de gauche, le sélecteur au-dessus du texte permet toujours de changer de scène.

## Espacement

L’échelle commune vit dans `src/styles/tokens.css` : 4, 8, 12, 16, 24, 32, 40, 48, 64 et 96 px. Les feuilles des pages utilisent les variables `--space-*`.

- 8–16 px relient des commandes ou les éléments d’un champ.
- 24–32 px séparent des groupes de réglages ou un titre de son contenu.
- 40–48 px forment les gouttières entre colonnes et les marges latérales sur grand écran.
- Le contenu commence à 96 px du haut, réduit à 80 px dans une fenêtre basse. La navigation de retour occupe la ligne qui précède le titre.
- La largeur utile atteint 1280 px dans la zone centrale. Au-delà, le contenu reste centré dans cette zone. Les textes explicatifs gardent une mesure d’environ 65 caractères.

Les groupes de réglages utilisent deux colonnes au plus et s’empilent lorsque chacune ne peut plus conserver une largeur lisible. Le catalogue des smart-tags réserve une colonne à la sélection et une autre au détail. La liste des captures occupe la largeur du classeur. Le calendrier reste une grille annuelle avec défilement horizontal local sur petit écran. Aucun débordement du document ne doit servir à masquer une grille trop large.

Le profil s’adapte à la largeur laissée par le classeur. Les repères des jours restent en place pendant le défilement du calendrier. Le survol permet de lire une date sans perdre la sélection. Une journée de réécriture à solde nul garde sa marque d’activité. La couverture du projet reprend celle du classeur et le titre de la scène indique où reprendre l’écriture.

Les résultats de la palette indiquent la position courante et distinguent scènes et chapitres. La mise en évidence conserve l’orthographe du texte affiché. Dans les raccourcis, le conflit et le retour à la combinaison d’origine se trouvent sur la ligne de la commande concernée.

Dans un lecteur, le retour aux occurrences et la fermeture restent à portée pendant le défilement. Les numéros de page et le zoom utilisent des chiffres tabulaires. La colonne des smart-tags distingue nom, catégorie ou brouillon et nombre d’affectations. Le même champ de recherche compact filtre les annotations. Une restauration identifie la version et le texte concerné avant la confirmation. La touche Échap ramène à la comparaison.

Pour un fichier Markdown modifié ailleurs, la comparaison associe le texte ouvert et le fichier externe. La première différence prend le même fond que les résultats de recherche. Le repère couvre les mots concernés et marque une insertion à son emplacement dans l’autre texte. Le bouton radio, le contour et le libellé de confirmation indiquent ensemble la version à conserver. Jusqu’à 620 px de large, les deux textes se lisent l’un sous l’autre. Échap annule le choix sans résoudre le conflit.

Dans **Entités**, le nom et les alias précèdent les passages où l’identité apparaît. Le catalogue et les annotations signalent les brouillons que l’auteur peut reprendre. Les extraits marquent les mots effectivement trouvés, y compris dans un nom composé. Un lien revient à l’occurrence choisie, même si plusieurs passages contiennent le même texte.

Dans la recherche, **@** ouvre les entités et **#** les smart-tags. Les propositions restent proches de la saisie. Les combinaisons distinguent **Et** et **Ou**. Le nom d’une vue enregistrée reste lisible avec ses critères. Les flèches parcourent les résultats et Entrée conduit au passage. La confirmation d’une suppression garde le nom de la vue à l’écran.

## Densité et continuité

Les pages utilisent l’espace selon leur fonction : comparaison côte à côte dans Versions, groupes de formulaires dans Paramètres, activité et manuscrit dans Profil. Elles partagent un axe d’alignement mais ne prennent pas la grande marge supérieure réservée au manuscrit immersif. Les sections restent sur la feuille commune, sans empilement de cartes décoratives.

Les états actifs, le focus et les outils de chaque mode restent explicites. Le manuscrit et les traitements en arrière-plan restent montés ; seule leur présentation est masquée. Les opérations occupées verrouillent la navigation du cadre jusqu’à leur fin.

Les boutons utilisent un contour circulaire ou en capsule, également au survol et lorsqu’ils sont actifs. La sélection reprend le bleu du classeur, qui sert aussi au contour du focus clavier. Dans la marge documentaire, les sources d’une ligne forment une pile. Au repos, le nom et le type restent sur le papier. De fins traits colorés signalent les détections supplémentaires. Le nombre et la liste des autres titres apparaissent au survol ou au focus clavier. La liste se déplie vers le haut ou le bas sans déplacer les autres lignes. La couleur du type relie la mention, son aperçu et la fiche ouverte. Les champs courts de la barre d’outils suivent l’arrondi des commandes. Dans les formulaires de tags et d’entités, des coins de 10 px laissent les valeurs bien alignées sous leurs libellés. Les zones de saisie multiligne reprennent l’arrondi des fiches. Les commandes isolées sont centrées. Dans les listes, les libellés s’alignent à gauche et le fond de sélection épouse la ligne.

La capsule du titre, les commandes en haut à droite, le thème, le compteur et « Aa » partagent une hauteur de 32 px au repos. Le menu et les réglages prolongent leur bouton avec une seule ombre sur le contour extérieur.

Le micro, le compteur, l’objectif, le minuteur et la recherche partagent une seule capsule. Un seul fond et une seule ombre suivent son contour, y compris pendant le déploiement. Au-delà de 1 100 px, le micro et la loupe s’écartent volontairement pour laisser place aux outils. En fenêtre étroite, ils restent à portée du pointeur et la capsule s’étend vers le haut en contournant ses voisins. La progression de l’objectif colore la capsule de gauche à droite. Seul le dégradé est flouté horizontalement. Le minuteur teinte légèrement la surface. Un arc bleu autour de la commande de lecture indique l’avancement du cycle et laisse la place au contour du focus clavier. La pause garde les commandes au même endroit.

La recherche conserve son ancrage au-dessus du compteur, dans cette même capsule. Les commandes et les sections apparaissent dans une liste verticale. Le résultat sélectionné reste visible pendant la navigation au clavier. Les deux flèches du champ de recherche parcourent les occurrences dans le texte. Une teinte de surligneur repère les occurrences visibles. Seule l’occurrence active porte le cercle cuivré. La croix efface la saisie et garde le champ actif. En fenêtre étroite, le compteur affiche uniquement la position et le total, tout en conservant la portée pour les lecteurs d’écran.

**Aa** et **Paramètres → Apparence** partagent quatre curseurs et leurs valeurs chiffrées. Dans **Aa**, les commandes de formatage forment deux rangées de sept. Le nom de la police, le mode de concentration et le défilement choisis accompagnent leurs pictogrammes. La page Apparence affiche les noms des polices et un extrait pour en juger la taille et l’interligne. La profondeur des sources reprend la piste bleue et la poignée des réglages de lecture. En fenêtre étroite, le nom du niveau reste lisible au-dessus de la piste.

Quand le classeur reste ouvert, la largeur utile de la page détermine la disposition des catalogues et des formulaires. La ligne choisie reste identifiable. En lecture, l’extrait reprend le caractère du manuscrit et les indications de provenance restent dans le caractère de l’interface.

## Mouvement et vérification

Le changement de page utilise au plus une apparition de 150 ms en opacité, supprimée en mouvement réduit. Les notifications globales et leurs actions utilisent la capsule supérieure. Dans la recherche, les résultats des vaults apparaissent près du champ. Dans le manuscrit, les annotations restent ancrées à leur passage. Vérifier le rendu clair et sombre, les fenêtres larges/étroites, le clavier et la restauration du contexte d’écriture.

### Retour au manuscrit et interactions

Les chevrons latéraux restent invisibles au repos. Seul le bord survolé révèle son chevron dans un cercle de 24 px à la hauteur du pointeur. Au clavier, le chevron apparaît au centre de la zone qui reçoit le focus. Classeur replié, les quatre raccourcis s’alignent à droite du thème, ou au-dessus dans les fenêtres étroites. Le bouton de thème reste fixe et la rangée se parcourt au clavier comme au pointeur. L’aide s’affiche une fois le bouton en place et dégage les raccourcis voisins. Le fond bleu accompagne la sélection dans le classeur. Lors d’un déplacement, le trait d’insertion et le libellé de destination restent associés à la même ligne. Le titre et le contenu du manuscrit conservent leur colonne.

La capsule affiche le nombre de notes suggérées dès la première suggestion. Un zéro confirmé reste accessible aux lecteurs d’écran. Le bouton **Aa** révèle ses réglages à partir de son coin inférieur droit. Les indicateurs des modes restent sur le choix enregistré pendant un aperçu. Une valeur saisie hors des limites affiche les bornes et le pas du réglage.

Dans la capture rapide, l’état de sauvegarde garde la même largeur pendant la frappe. Une coche confirme une série de frappes. Une erreur affiche immédiatement son message et l’action de reprise. Après un réessai réussi, l’auteur peut reprendre sa phrase sans recliquer. Une erreur pendant la frappe laisse le clavier dans le texte.

Le lecteur documentaire s’ouvre depuis la fiche quand leurs surfaces se recouvrent. La ligne de reprise reçoit une légère teinte cuivrée pendant moins d’une seconde. Les effets de tracé, de déplacement et de reprise respectent la réduction des animations. Le mode focus masque ces repères.

### Sélection et comparaison

Le champ de lien et les essais prolongent la barre de sélection. La rangée de commandes reste au même endroit lorsque le formulaire s’ouvre. En fin de texte, elle privilégie l’espace libre sous la dernière ligne. Pendant une comparaison au pointeur, la zone de clic du chevron reste sous la souris jusqu’à ce qu’elle en sorte. Le rang apparaît au survol et au focus clavier.

La recherche indique le périmètre examiné. Une fois les deux recherches terminées, une seule phrase signale l’absence de résultat. Sur petite fenêtre, la portée complète reste accessible aux lecteurs d’écran.

### Le fil de l’accueil

Le fil entre par le bord gauche en 680 ms et rejoint le premier trait du « a ». La lettre se dessine en deux gestes de 420 et 480 ms. Sa terminaison lance le fil de droite, qui rejoint le bord en 760 ms. Les boucles se resserrent dans les fenêtres étroites. Les commandes sont utilisables pendant le dessin. Au retour du formulaire ou du catalogue, le dessin est déjà complet. La réduction des animations présente immédiatement l’ensemble.

Dans le formulaire, la couverture vierge porte un rappel du fil. L’initiale apparaît à la saisie et la teinte rejoint celle de la bibliothèque. Le filet sous le nom accompagne le focus. Les panneaux facultatifs se replient sans effacer le brouillon.
