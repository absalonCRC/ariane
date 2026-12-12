<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/ariane-wordmark-light.png">
    <img src="src/assets/ariane-wordmark-lowercase.png" alt="ariane" width="220">
  </picture>
</div>

**ariane is a local writing and research app for Apple Silicon Macs.** Organize a long manuscript into chapters and scenes, read a source beside the sentence it supports, and compare a new draft with the wording you saved yesterday. The manuscript, its history and its notes live on your Mac. You can write, save and export offline after setup, without an account.

[Guide en français](docs/usage.md) · [Build and run](docs/building.md) · [Documentation index](docs/README.md) · [Try the fictional manuscript](examples/the-human-thread/README.md)

![The Human Thread open in the native editor, with its scenes in the binder and the opening passage on the page](docs/media/current-writing.jpg)

This edition documents the `codex/0.9.5` development branch. The application manifests still report **0.9.0**. The project is distributed as source code. The screenshots use fictional manuscripts in the Mac app and the Chrome preview. [Screenshot gallery and credits](docs/media/README.md)

## Start a manuscript or return to one

Choose **Create a project**, give it a name and choose its folder. Under **Project details** you can name the first scene and choose the manuscript language. On the first project, the local tools are visible in a compact list. Their examples and downloads are optional. **Open a project** opens a searchable catalogue of pinned, recent and archived projects. On Mac you can also choose a project folder directly.

Use the binder to arrange sections, chapters, scenes and working texts. You can preview a page, drag a branch, or exclude a working text from the full manuscript export. Inside a scene, passages can be indented, moved and folded. Live Markdown supports headings, emphasis, links, notes and tables. [Getting started](docs/usage.md#créer-ou-rouvrir-un-projet) · [Binder and manuscript order](docs/usage.md#bibliothèque-et-rangement)

## Write and pick up where you left off

- Use **Aa** to adjust the typeface, column and line spacing, or enter immersive focus. The counter shows words, characters or lines and opens the writing goals and Pomodoro timer.
- Leave a blank with a private reminder, try a different phrasing, or leave yourself a **Note for tomorrow**. **Return to last edit** brings you back to the passage you last changed.
- Use **⌘P** to jump to a scene, **⌘F** to find occurrences in the open text and matching vault notes, and **⌘K** to find a command. Reassign or remove combinations in Settings.
- While the Mac app is running, **⌘⇧Space** opens Quick Capture from another app. Finish a draft to send it to the Inbox. From there you can file it in a project or variant and bring the passage into the manuscript when you choose.

[Writing, capture and keyboard guide](docs/usage.md) · [Immersive focus](docs/media/current-focus.jpg) · [Dark appearance](docs/media/current-dark.jpg)

## Work with sources, people and places

Connect an Obsidian vault for read-only access or use the project's own vault for notes you want to edit in ariane. The margin can show the same person or note beside each passage that mentions it. Adjust the depth to explore linked notes and related material. Open a card to check its origin, follow a reference or insert a citation at the cursor.

The Mac reader opens PDFs and images beside the manuscript. Link a selected passage to words on a PDF page or to a rectangular area on a scan. The annotation keeps its page and position so you can return to the source during revision.

![A fictional interview open in the native PDF reader beside the passage being written](docs/media/current-reader.jpg)

Smart-tags can describe a chapter, a scene or a single passage. Tags on a parent flow down to its contents. A saved search can combine tags and entity names to bring scattered passages together. A project entity can have aliases, references and more than one mention. External notes keep their original files. [Sources and vaults](docs/usage.md#sources-et-vaults) · [PDF and image annotations](docs/usage.md#annoter-un-pdf-ou-une-image-sur-mac) · [Smart-tags in use](docs/media/guide-tags.jpg)

## Compare drafts and recover an earlier passage

**Versions** groups automatic snapshots into sessions. Name a version before rewriting a scene, then open **Changes** to compare it with the current draft. Align both sides on a shared phrase or recover a passage. Create a **Variant** to try a different direction, then choose which changes to integrate into the main text. The project menu switches between writing tracks. [Versions and writing variants](docs/versionnement-ecriture.md)

![The native Versions screen comparing First draft against the revised opening of The Human Thread](docs/media/current-versions.jpg)

## Choose local tools

Semantic search uses EmbeddingGemma, included in the Mac build. **Settings → Local models** lists the additional tools, their size and installation state. Download what you use. Processing then takes place locally.

| In your manuscript | How it works |
| --- | --- |
| Listen to a selection | Install a French, English or Spanish reading voice. Follow the highlighted words and stop playback with Escape. |
| Dictate text or an annotation | Click the microphone for continuous dictation, or hold and release for a single passage. Transcription and optional cleanup use separate modules. |
| Find names and related passages | The optional entity model identifies mentions. Inspect the matching entry and its aliases before using it as a reference. |
| Review wording | Editor remarks flag nearby repetitions and long sentences. The model catalogue also offers grammar and style packages. |
| Suggest the next word | Enable prediction in Writing settings. Accept a visible proposal with Enter or dismiss it with Escape. |

The interface is available in English, French and Spanish. The manuscript language is a separate project setting. [Local models and resources](docs/building.md#installations-facultatives) · [Model catalogue on macOS](docs/media/current-models.jpg)

## Import, export and back up

Import Markdown, UTF-8 text, DOCX or a supported text folder into an open project. Export the current section or the whole manuscript as **Markdown, PDF, Word or EPUB**. The native project uses SQLite for transactions and keeps readable Markdown mirrors. **Settings → Project and data** can back up the project and restore a separate copy. Quick Capture has its own backup. Keep independent copies of any external research vaults. [Import and export](docs/usage.md#import-et-export) · [Backup and restore](docs/usage.md#sauvegarder-et-restaurer) · [Export panel](docs/media/current-export.jpg)

## Run this branch

For the Mac app, use **Apple Silicon and macOS 26 or later**, Xcode Command Line Tools, CMake, Node.js 24+, Rust 1.95.0 and Python 3.11+. Building downloads pinned native tools and model resources. Allow several GB for the toolchain and build files.

```sh
git clone --branch codex/0.9.5 --single-branch https://github.com/absalonCRC/ariane.git
cd ariane
npm ci
npm run setup:resources
npm run verify
npm run tauri -- build --bundles app
open src-tauri/target/release/bundle/macos/ariane.app
```

For the **browser preview**, run `npm ci` and `npm run dev`, then open the local address printed by Vite. It keeps projects in that browser’s local storage and downloads Markdown exports. The Mac app provides the native project folders, vault indexing, document reader, four file exports, system capture and local engines. A locally built Mac bundle uses an ad hoc signature. [Build guide](docs/building.md) · [Installing a local DMG](docs/installing.md) · [Changelog](CHANGELOG.md)

## Project and credits

The original 59.5-second film records **0.2.0-alpha.1**. The media guide identifies the older stills, the narration and the generated elements used in the film. [Historical film](docs/media/ariane-film.mp4) · [Captures, credits and transcript](docs/media/README.md)

Bug reports and contributions are welcome. Use fictional material when sharing a project or screenshot. [Contributing](CONTRIBUTING.md) · [Report a bug or suggest a feature](https://github.com/absalonCRC/ariane/issues/new/choose) · [Report a security issue privately](SECURITY.md)

Copyright © 2026 Axel de Saint-Germain. The original code is licensed under GNU GPL version 3 only. Third-party components, fonts and models retain their own terms. [License](LICENSE) · [Copyright](COPYRIGHT) · [Third-party notices](THIRD_PARTY.md)
