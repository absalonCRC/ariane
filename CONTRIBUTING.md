# Contribuer à ariane

La branche de développement `codex/0.9.5` contient l’application macOS Apple Silicon et son aperçu navigateur. Repérer le parcours concerné dans le guide, puis construire l’environnement correspondant. [Guide d’utilisation](docs/usage.md) · [Construction](docs/building.md) · [Architecture](docs/architecture.md)

Pour un bug, indiquer le commit ou la branche et la version affichée. Préciser s’il s’agit de l’application Mac ou de l’aperçu Chrome, donner les étapes et distinguer le résultat attendu du résultat observé. Utiliser un projet fictif. Pour une évolution, décrire le travail d’écriture que la fonction devrait faciliter. [Formulaires GitHub](https://github.com/absalonCRC/ariane/issues/new/choose) · [Signalement de sécurité privé](SECURITY.md)

Les modifications doivent rester ciblées et suivre le style existant. Préserver le texte, la sauvegarde transactionnelle et la lecture seule des vaults externes. Ajouter un test de comportement lorsqu’une correction le justifie. Exécuter `npm run verify` et expliquer dans la proposition ce qui a été vérifié, ainsi que les limites. Les changements d’interface nécessitent aussi un contrôle dans l’application native.

## Contribuer aux guides et aux captures

Une instruction doit pouvoir être suivie depuis l’écran annoncé. Vérifier les libellés, les raccourcis et les différences Mac/navigateur dans la branche visée. Pour une capture, utiliser un profil isolé, du contenu fictif et une fenêtre stabilisée. Donner à l’image un texte alternatif décrivant le geste ou l’information visible, puis l’ajouter à la galerie avec sa langue et son environnement. Les notes de version et leurs captures datées conservent leur provenance. [Index des guides](docs/README.md) · [Galerie et crédits](docs/media/README.md)

## Contrôles GitHub

Les PR vers `main` déclenchent les vérifications complètes et les audits de dépendances pour les contributeurs. Les jobs automatiques sont ignorés, sans utiliser de runner, lorsque l’auteur de la PR est `absalonCRC` (identifiant GitHub `135626793`). C’est l’auteur de la PR qui compte : une relance par le propriétaire ne dispense pas une contribution externe de vérification. Les push ne déclenchent pas de deuxième exécution des mêmes contrôles.

Le contrôle `macos` reste obligatoire pour les contributions externes. L’exception accordée au compte `absalonCRC` concerne la règle des contrôles, uniquement lors d’une fusion de PR ; les règles imposant une PR, interdisant les suppressions et les push forcés restent distinctes et actives. Cette exception permet au propriétaire de fusionner sans attendre GitHub Actions, y compris pendant une panne du service. Les vérifications locales restent nécessaires.

Les workflows `Verify` et `Dependency security` restent lançables manuellement depuis l’onglet Actions, y compris par le propriétaire. L’audit hebdomadaire des dépendances reste actif.

Les contributions au code original sont proposées sous GPL-3.0-only. Conserver les notices des dépendances tierces. Ne pas ajouter de modèles, exécutables, données privées, clés de signature ou résultats de tests volumineux au dépôt.
