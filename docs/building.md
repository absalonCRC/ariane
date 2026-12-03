# Construire ariane

Pour écrire sur Mac, construisez l’application Tauri. Pour parcourir l’interface, créer des textes et essayer les smart-tags dans Chrome, vous pouvez commencer par l’aperçu navigateur.

## Obtenir cette branche

```sh
git clone --branch codex/0.9.5 --single-branch https://github.com/absalonCRC/ariane.git
cd ariane
npm ci
```

La branche utilise Node.js 24 ou ultérieur et npm. Le fichier [.nvmrc](../.nvmrc) sélectionne la version majeure utilisée en CI.

## Aperçu navigateur

```sh
npm run dev
```

Ouvrez dans Chrome l’adresse locale affichée par Vite. Créez un projet ou rouvrez un projet de ce profil. Les textes, versions et fiches de démonstration sont conservés dans le stockage local du navigateur. L’export Markdown permet d’en garder une copie. Les dossiers natifs, les vaults sur disque, la capture système, le lecteur PDF et les moteurs locaux demandent l’application Mac. [Guide d’utilisation](usage.md)

## Application macOS

Utilisez un **Mac Apple Silicon sous macOS 26 ou ultérieur**, les Xcode Command Line Tools (`xcode-select --install`), CMake, Node.js 24+, Python 3.11+ et Rust avec Cargo. Le fichier [rust-toolchain.toml](../rust-toolchain.toml) sélectionne Rust 1.95.0 et Clippy via rustup. La préparation nécessite Internet et plusieurs Go de disque pour les ressources et la compilation.

Exécutez ces commandes dans le dossier du clone après `npm ci`.

```sh
npm run setup:resources
RUST_TEST_THREADS=1 npm run verify
npm run tauri -- build --bundles app
open src-tauri/target/release/bundle/macos/ariane.app
```

Pour développer dans une fenêtre native avec rechargement, utilisez `npm run tauri -- dev` après la préparation des ressources.

La préparation vérifie les empreintes des archives décrites dans [le verrou natif](../native-dependencies.lock.json) et [le verrou des ressources](../resources.lock.json). Elle relocalise les bibliothèques macOS, compile `pdf-text` et l’aligneur de lecture, prépare Pocket TTS et vérifie les poids EmbeddingGemma. Ce modèle de recherche sémantique est fourni dans l’application. Les utilitaires utilisent les archives figées de Homebrew sans requérir son installation.

Les versions de Xcode et du SDK peuvent faire varier le binaire produit. Le fichier généré `engine/checksums.json` décrit les ressources locales. Après un changement des ressources ou du moteur Python, relancez `npm run setup:resources` avant la vérification.

## Vérifier le checkout

`npm run verify` contrôle les ressources, les tests Python de packaging, la compilation TypeScript/Vite, les tests Vitest et Rust, puis Clippy. Le réglage `RUST_TEST_THREADS=1` évite que plusieurs tests Rust lancent simultanément le modèle embarqué. Son premier contrôle, `npm run verify:architecture`, peut aussi être lancé seul pour vérifier les frontières des modules et la concordance des commandes entre TypeScript et Rust.

Les suites utilisent des données synthétiques. Les scénarios qui demandent des modèles facultatifs, un microphone physique ou un parcours natif complet ont leurs propres conditions. [Architecture](architecture.md) · [Consignes de contribution](../CONTRIBUTING.md)

## Installations facultatives

Sur Mac, **Paramètres → Modèles locaux** indique la taille, l’état et l’usage de chaque outil. L’écriture et l’export fonctionnent avec le paquet de base. Les installations à la demande se trouvent dans `~/Library/Application Support/fr.ariane.writer/`. Les mainteneurs disposent aussi des entrées suivantes.

| Besoin | Ressource ou commande de développement |
| --- | --- |
| Identifier des entités | `python3 scripts/setup-memory.py` prépare GLiNER et ses dépendances. |
| Dicter | `python3 scripts/setup-voice.py --transcription-only` installe Parakeet. Sans cette option, le script prépare aussi Spokenly Cleanup. Les dépendances transitives Python de la dictée ne sont pas toutes verrouillées. |
| Préparer les outils de révision | `python3 scripts/setup-revision.py` prépare LanguageTool, Temurin et SalamandraTA. Les répétitions et les phrases longues signalées par l’éditeur se calculent séparément. |
| Préparer les exécutables de lecture | `python3 scripts/setup-reading.py` construit la partie lecture du paquet. Dans l’application, la première voix choisie ajoute les poids d’alignement partagés. Chaque autre langue télécharge ses propres poids. |

[Catalogue macOS](media/current-models.jpg) · [Licences et attributions](../THIRD_PARTY.md)

## Distribution

Le paquet issu de la commande de construction locale utilise une signature ad hoc. Pour préparer un DMG privé ou une publication Developer ID notariée, suivez la procédure correspondant à cette distribution. [Installer un DMG local](installing.md) · [Préparer une publication](releasing.md)
