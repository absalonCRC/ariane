# Versions et variantes d’écriture

Pour garder une formulation avant de la changer, nommez une version. Pour écrire plusieurs scènes dans une autre direction, créez une variante. Les deux se conservent dans le projet actif. Ce guide décrit la branche `codex/0.9.5`.

1. Ouvrez **Versions → Nommer une version** et donnez un nom à l’état actuel.
2. Revenez au manuscrit et modifiez une phrase.
3. Dans **Versions → Modifications**, choisissez l’état nommé comme référence et **Texte actuel** en regard. Les retraits et ajouts apparaissent dans le passage concerné.

![La première phrase de The Human Thread avant et après sa réécriture sur Mac](media/current-versions.jpg)

## Utilisation

Lorsqu’un projet possède des variantes, la capsule du titre donne accès à la piste active. Son menu permet de changer de piste et d’ouvrir la gestion des variantes. Une notification peut temporairement y occuper la place du titre. L’espace des versions comprend trois vues.

- **Modifications** compare le brouillon courant à la dernière version nommée du projet, ou à l’origine de la variante. Les autres captures restent sélectionnables. La lecture Markdown garde les ajouts et retraits visibles ; la vue Source et la reprise d’un passage restent disponibles.
- **Historique** présente les versions nommées et les séances automatiques dépliables. « Nommer cette version » conserve le contenu et la date de la capture et la protège de la rétention. Le nom d’une version ne détermine jamais si elle est automatique.
- **Variantes** crée une piste indépendante depuis le brouillon courant ou une version complète de l’historique. « Créer et écrire » et « Ouvrir » ramènent à l’éditeur. Le changement de variante conserve le brouillon sortant sans exiger de version nommée.

Deux textes identiques affichent **Aucune différence** ou **Aucune différence dans le texte**, selon les autres changements de la scène. Vous pouvez déplier la comparaison. Les flèches passent d’un passage modifié au suivant. Pour placer une phrase commune à la même hauteur des deux côtés, sélectionnez-la et choisissez **Aligner ici**. Elle doit apparaître une seule fois dans chaque texte.

## Sauvegardes automatiques

L’enregistrement courant reste différé de 650 ms. Les points automatiques restent déclenchés après 90 secondes de pause, lors des transitions et, côté natif, au cours des longues séances et avant une suppression importante. La consultation de l’historique demande seulement l’enregistrement du texte ; elle ne force pas une capture de récupération.

La déduplication et le délai natif de cinq minutes sont propres à chaque variante et périmètre. Une séance regroupe les captures séparées de moins de trente minutes. La rétention native garde au maximum 40 captures automatiques par périmètre et variante, avec un budget global de 128 MiB ; elle favorise les états récents et espace les anciens. Les versions nommées, les origines de variantes et les points d’intégration ne sont pas éligibles à cette purge. Un échec de capture après enregistrement du texte dispose d’un état distinct et d’une action de réessai.

L’historique ouvert s’actualise lorsqu’une nouvelle capture automatique est créée, sans changer la version de référence choisie.

## Relecture et intégration

L’intégration cible le texte principal. Elle compare l’origine commune, le brouillon principal et celui de la variante, y compris leurs changements non nommés. Des modifications indépendantes sont combinées ; les changements ambigus sont soumis à un choix explicite.

La relecture permet d’exclure une scène ou un passage, de garder le principal, de reprendre la variante ou de réécrire un texte en divergence. L’aperçu tient compte des passages sélectionnés. Un choix portant sur le texte ou son plan conserve les autres modifications indépendantes de la scène ; si le plan conservé ne correspond pas au texte choisi, l’intégration est bloquée sans modifier les brouillons. Les divergences de structure ou de références demandent un choix de côté. L’algorithme de texte est volontairement conservateur : des réécritures dispersées dans la même scène peuvent demander une résolution manuelle même si une fusion plus complexe serait possible. Il ne déduit pas l’intention littéraire.

Avant l’application, une empreinte vérifie que la relecture est encore valable. Les références, l’arborescence, les identifiants et les plans sont vérifiés avant la transaction. Une modification externe de la copie Markdown bloque l’opération. L’intégration conserve « Avant intégration » dans l’historique principal : restaurer ce point annule l’intégration, en conservant à nouveau l’état courant. La variante source reste disponible. Les changements exclus restent proposés lors d’une relecture ultérieure ; une intégration partielle peut alors demander une résolution manuelle.

## Données et compatibilité

La migration historique du schéma 1 au schéma 2 a introduit les variantes avec copie cohérente préalable dans `recuperation/avant-versions-*.sqlite`. La migration conserve les anciennes captures et ne leur invente pas de parents. Les nouvelles versions possèdent une variante, un parent et, pour une intégration, un second parent. Les brouillons de variantes et l’état actif sont enregistrés dans SQLite. Le remplacement de l’espace de travail utilise la transaction et le protocole existant de copies Markdown récupérables ; les révisions augmentent pour invalider les anciennes réponses asynchrones.

Les états couvrent le texte, la hiérarchie, la corbeille, les rôles, le synopsis, le statut, les objectifs, le plan, les réglages, les citations, les liens, les épingles et les annotations. Les versions anciennes dépourvues d’annotations conservent les annotations présentes lors de leur restauration. Le contenu des fichiers du vault et son index restent extérieurs au versionnement et ne sont jamais restaurés ou réécrits par ces opérations.

L’aperçu navigateur utilise des données locales et un budget automatique de 2 MiB adapté à localStorage. Il sert aux vérifications d’interface ; les tests Rust vérifient les transactions et le système de fichiers natifs.

## Vérification et recettes historiques

La commande `npm run verify` inclut les suites TypeScript et Rust. Les scénarios de versionnement couvrent la migration, la promotion, les brouillons, les variantes imbriquées, les modifications de deux côtés, la relecture périmée, les divergences et suppressions, les choix partiels, les références/annotations, les échecs transactionnels et les modifications externes. La vérification visuelle utilise un projet fictif distinct des projets existants.

Les essais manuels ont été réalisés dans des applications macOS de test isolées, avec des projets fictifs. La première recette a vérifié une capture après une pause réelle de 90 secondes et son apparition dans l’historique ouvert. Après intégration sur la 0.3.2, une nouvelle recette sur la 0.3.3 a vérifié la création et la réouverture de variantes, la visibilité de la variante dans la capsule, le changement de piste, l’intégration sélective, la résolution d’une divergence et la restauration de l’état avant intégration. Les brouillons et les points de récupération ont été vérifiés dans les projets de test. Ces essais ciblés ne constituent pas une qualification d’endurance prolongée.

La structure actuelle du projet et le parcours de fermeture et de réouverture sont décrits dans les guides de la branche. [Format et migrations](architecture.md#format-de-projet-et-invariants) · [Sauvegarder et restaurer](usage.md#sauvegarder-et-restaurer)
