# Travailler sur ariane

Le texte reste au centre. L’auteur doit pouvoir écrire, consulter une source puis retrouver son passage et ses brouillons. Le nom visible reste `ariane`, y compris en recette.

## Avant de changer le projet

- Travailler seul. Seule une demande explicite de l’utilisateur dans la conversation en cours autorise la délégation. Un plan ou un audit s’arrête au livrable demandé. Modifier ces consignes sur demande explicite.
- Mener le travail autorisé jusqu’aux vérifications. Décider des détails réversibles, clarifier ce qui change le périmètre, la justesse ou l’autorisation. Intégrer les contraintes suivantes à l’objectif actif et respecter tout arrêt.
- Vérifier branche, commit, modifications locales et consignes. Préserver les travaux existants, branches, worktrees et données. Réutiliser le checkout approprié et expliquer tout besoin d’isolation supplémentaire.
- Lire `docs/architecture.md` et `docs/annulations-2026-11-01.md`. Vérifier les comportements dans le code et les tests actuels, signaler les écarts et respecter les retraits. Définir résultat et invariants avant un changement substantiel.

## Protéger l’écriture

- Conserver titre et CodeMirror dans la même `.manuscript-column`. Préserver le montage React, les clés, les hooks et le défilement existant. Le texte passe par les transactions CodeMirror. Protéger `sectionMapping`, les identités de l’outline, UTF-16, IME et annuler/rétablir.
- Préserver la structure DOM utile, la cascade, les portails, les raccourcis, les attributs accessibles et les ancrages d’animation. Vérifier focus, sélection, brouillons et reprise entre écriture, recherche, focus immersif, lecteurs, réglages et Versions. Les outils de Versions remplacent ceux d’écriture.
- Rassembler les notifications globales et leurs actions dans la capsule supérieure. Le journal suit les actions explicites. Un recalcul, une relecture ou un réessai ne rejoue ni action ni notification.
- Garder un seul propriétaire des révisions confirmées et de la file de sauvegarde. Un échec conserve les brouillons, un acquittement ancien respecte les frappes récentes. Maintenir l’ordre entre texte, métadonnées, versions, session et changement de projet.
- SQLite fait foi. Les fichiers Markdown sont des miroirs. Préserver reprise après commit, conflits externes, copies de récupération et verrous. Garder les vaults externes en lecture seule, séparés des fiches locales et données dérivées. Conserver les protections des chemins et ressources.

## Faire évoluer le code

- Séparer déplacements, corrections, optimisations, migrations et changements de produit. Réutiliser le métier existant et extraire selon une responsabilité réelle. Éviter les relais, dépendances et réorganisations sans bénéfice établi.
- Un propriétaire par état mutable. Passer les données et commandes nécessaires. Garder les domaines indépendants d’App et de Workspace, les contrats indépendants de React et Tauri. Importer les types depuis leurs contrats et utiliser `export type`. Prévoir le retrait des façades temporaires.
- Lors d’une extraction, préserver les échanges IPC, événements, formats, clés, valeurs par défaut, messages traduits, erreurs et capacités propres à chaque plateforme. Identifier les commandes par ID stable. Vérifier navigation, checkpoint, flush et erreurs avant de partager une action entre palette, clavier et menu natif.
- Contrôler projet, section ou nœud, révision et empreinte avant de publier une réponse asynchrone. Nettoyer abonnements, timers, observers, workers, audio et processus, y compris si l’acquisition se termine après démontage.
- Maintenir les files IPC distinctes, la priorité des sauvegardes, l’admission avant `spawn_blocking`, les limites et le rejet des requêtes remplacées. Masquer un résultat en focus préserve le traitement en cours. Conserver les priorités, processus, modèles, seuils, dimensions, classement et protocoles Rust/Python.

## Vérifier et livrer

- Tester les comportements concernés, y compris erreurs, concurrence et conservation des données. Compléter les tests existants en cas de lacune. Ne pas affaiblir une assertion. Relancer après changement, échec ou risque restant.
- Après déplacement, lancer `npm run verify:architecture`. Pour intégrer une refactorisation, lancer `npm run verify`. Contrôler aussi les champs sérialisés et le chargement dans un vrai navigateur. Pour la documentation seule, vérifier les faits et les liens.
- Tester l’interface à la souris et au clavier. Mesurer après animation, notamment les coordonnées des déclencheurs avant et après ouverture sur petite fenêtre. Préserver le grand écran. Sur macOS Overlay, tester glissement et priorité des contrôles à l’accueil et dans le projet.
- Tester les dépendances natives dans l’application. Isoler la recette avec un identifiant de bundle distinct et des données marquées synthétiques. Vérifier le projet avant toute saisie. Partir d’un projet vide, puis vérifier un projet existant, les changements rapides et la réouverture.
- Actualiser l’architecture réalisée. Distinguer observations, hypothèses, vérifications et limites. Signaler échecs et tests ignorés. Séparer preuves DOM, navigateur, macOS et moteurs réels. Mesurer tout gain annoncé sur un scénario identique et actif dans les deux versions.
