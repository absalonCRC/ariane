# Documentation d’ariane

La branche `codex/0.9.5` contient l’application macOS et son aperçu navigateur. Les manifestes indiquent **0.9.0**. Pour ouvrir l’application depuis le code de cette branche, suivez le guide de construction.

## Écrire avec ariane

| Pour… | Ouvrir |
| --- | --- |
| Créer un projet, rouvrir un manuscrit ou retrouver une scène | [Guide d’utilisation illustré](usage.md) |
| Documenter un passage avec une fiche, un PDF ou un scan | [Sources et vaults](usage.md#sources-et-vaults) · [Lecteur et annotations](usage.md#annoter-un-pdf-ou-une-image-sur-mac) |
| Revenir sur une réécriture ou essayer une autre fin | [Versions et variantes d’écriture](versionnement-ecriture.md) |
| Transférer, exporter ou protéger un manuscrit | [Formats d’import et d’export](usage.md#import-et-export) · [Sauvegardes de projet et de captures](usage.md#sauvegarder-et-restaurer) |
| Essayer les fonctions sur des textes fictifs | [The Human Thread et ses dix fiches](../examples/the-human-thread/README.md) |
| Voir l’interface et identifier l’origine d’une image | [Galerie macOS et Chrome, film et crédits](media/README.md) |

## Construire et contribuer

| Document | Contenu |
| --- | --- |
| [Construction](building.md) | Prérequis Mac, aperçu navigateur, ressources natives et outils facultatifs |
| [Installation d’un paquet local](installing.md) | Empreinte du DMG, installation et ouverture sur macOS |
| [Architecture](architecture.md) · [Direction d’interface](../DESIGN.md) | Propriétaires des données, contrats entre plateformes et règles de présentation |
| [Contributions](../CONTRIBUTING.md) · [Signalement privé](../SECURITY.md) | Reproduire un problème, proposer un changement ou contacter les mainteneurs |
| [Journal des changements](../CHANGELOG.md) · [Préparer une publication](releasing.md) | Évolutions de la branche et vérifications à faire sur un candidat précis |
| [Licence du projet](../LICENSE) · [Composants tiers](../THIRD_PARTY.md) | Conditions du code, ressources incorporées, poids et voix facultatifs |

## Historique du projet

Les tableaux suivants ramènent au texte de chaque version. Les résultats d’une recette portent sur le code et l’environnement indiqués dans ce rapport. Les plans conservent les intentions de leur date.

| Version | Notes | Recette |
| --- | --- | --- |
| 0.9.0 | [Journal](../CHANGELOG.md) | [Recette](validation-0.9.0.md) |
| 0.8.1 · 0.8.0 | [Journal](../CHANGELOG.md) | [0.8.1](validation-0.8.1.md) · [0.8.0](validation-0.8.0.md) |
| 0.7.x | [0.7.0](release-notes-0.7.0.md) | [0.7.2](validation-0.7.2.md) · [0.7.1](validation-0.7.1.md) · [0.7.0](validation-0.7.0.md) |
| 0.6.0 | [Notes](release-notes-0.6.0.md) | [Recette](validation-0.6.0.md) |
| 0.5.0 | [Notes](release-notes-0.5.0.md) | [Recette](validation-0.5.0.md) |
| 0.4.0 | [Notes](release-notes-0.4.0.md) | |
| 0.3.x | [0.3.3](release-notes-0.3.3.md) · [0.3.2](release-notes-0.3.2.md) · [0.3.1](release-notes-0.3.1.md) · [0.3.0](release-notes-0.3.0.md) | [Captures 0.3.2](media/0.3.2/README.md) |
| 0.2.x | [0.2.2](release-notes-0.2.2.md) · [0.2.1](release-notes-0.2.1.md) · [0.2.0-alpha.1](release-notes-0.2.0-alpha.1.md) | [Film et transcription](media/README.md#film-sequence) |

- **Périmètre et conception** · [Décisions du 1er novembre](annulations-2026-11-01.md) · [Refactorisation modulaire](refactorisation-modulaire.md) · [Roadmap vers la 1.0.0](roadmap-1.0.0.md).
- **Plans** · [0.5.0](plan-0.5.0.md) · [0.6.0](plan-0.6.0.md) · [0.7.0 à 1.0.0](plan-0.7.0-a-1.0.0.md) · [0.8.0](plan-0.8.0.md) · [0.8.1](plan-0.8.1.md).
- **Entités et prédiction** · [Détection du 2 novembre](entity-detection-2026-11-02.md) · [Améliorations du 3 novembre](ameliorations-ia-2026-11-03.md) · [Validation du 4 novembre](validation-ia-2026-11-04.md) · [Étude de prédiction](etude-prediction-0.7.0.md).
- **Audits et mesures** · [Revue du 31 octobre](review-2026-10-31.md) · [Validation du 1er novembre](validation-2026-11-01.md) · [Sécurité 0.7.5](audit-securite-0.7.5.md) · [Référence de performance](reference-performance-0.7.5.md) · [Mesures sur les entités](optimisation-entites-0.7.5.md).
