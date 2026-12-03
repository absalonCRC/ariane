# ariane in pictures

These screenshots were taken on 3 December 2026 from the running `codex/0.9.5` application at `9bda579`. The English series shows native macOS windows. The French series shows the browser preview in Google Chrome. The projects and their documents are fictional.

## Native macOS windows

The capture build used a separate macOS bundle identifier and a synthetic local profile. A driver prepared the sample library and opened the views of the running app. Each 1800 × 1250 JPEG shows the full window, reduced from 2880 × 2000. The manuscript and Markdown sources come from the example project. The one-page interview *Field notes* was written for the PDF reader screenshot. [The Human Thread](../../examples/the-human-thread/README.md)

| Screen | What to look for |
| --- | --- |
| <a href="current-writing.jpg"><img src="current-writing.jpg" width="240" alt="Writing in the macOS app"></a> | **Writing**<br>The opening scene and the binder that holds the rest of the manuscript. |
| <a href="current-projects.jpg"><img src="current-projects.jpg" width="240" alt="Project catalogue in the macOS app"></a> | **Project catalogue**<br>Two synthetic projects, the recent and archived views, name search and the option to choose a folder. |
| <a href="current-models.jpg"><img src="current-models.jpg" width="240" alt="First-project tools in the macOS app"></a> | **First-project tools**<br>Optional tools share a compact list. Their examples can be opened below it. |
| <a href="current-focus.jpg"><img src="current-focus.jpg" width="240" alt="Immersive focus in the macOS app"></a> | **Immersive focus**<br>The opening sentence stays fully visible while surrounding prose recedes. |
| <a href="current-dark.jpg"><img src="current-dark.jpg" width="240" alt="Dark appearance in the macOS app"></a> | **Dark appearance**<br>The same manuscript in the dark theme with the binder closed. |
| <a href="current-sources.jpg"><img src="current-sources.jpg" width="240" alt="Source note in the macOS app"></a> | **Source note**<br>Mara Vale’s Markdown note next to the scene that mentions her. |
| <a href="current-reader.jpg"><img src="current-reader.jpg" width="240" alt="PDF reader in the macOS app"></a> | **PDF reader**<br>A research interview beside the passage being written, with page, zoom and area controls. |
| <a href="current-versions.jpg"><img src="current-versions.jpg" width="240" alt="Draft comparison in the macOS app"></a> | **Draft comparison**<br>An named **First draft** beside the revised opening, with deletions and additions. |
| <a href="current-export.jpg"><img src="current-export.jpg" width="240" alt="Export in the macOS app"></a> | **Export**<br>Output format and scope for a manuscript export. |

## Google Chrome preview

These 1440 × 1000 screenshots follow the French sample manuscript *Le cahier des marées*. The projects, tags and scene assignments were created in an isolated browser profile.

| Screen | What to look for |
| --- | --- |
| <a href="guide-creation.jpg"><img src="guide-creation.jpg" width="240" alt="Create a project in Google Chrome"></a> | **Create a project**<br>Project details and the seven local tools on the first visit. |
| <a href="guide-catalogue.jpg"><img src="guide-catalogue.jpg" width="240" alt="Reopen a project in Google Chrome"></a> | **Reopen a project**<br>A pinned title followed by the other recent projects. |
| <a href="guide-tags.jpg"><img src="guide-tags.jpg" width="240" alt="Smart-tags in Google Chrome"></a> | **Smart-tags**<br>The tag **Enquête** and the two scenes it describes. |
| <a href="guide-recherche.jpg"><img src="guide-recherche.jpg" width="240" alt="Find a passage in Google Chrome"></a> | **Find a passage**<br>The active occurrence of *marée* in the manuscript. |
| <a href="guide-raccourcis.jpg"><img src="guide-raccourcis.jpg" width="240" alt="Keyboard shortcuts in Google Chrome"></a> | **Keyboard shortcuts**<br>Assigned commands and the control for opening the list of unassigned commands. |

[French illustrated guide](../usage.md) · [Documentation index](../README.md)

## Archived screenshots and animations from 0.3.2

The 5 November 2026 series used the fictional project _The atlas of small things_. Its retouched stills and short interaction recordings are published with their capture notes. The original window captures were retained locally. [0.3.2 gallery and credits](0.3.2/README.md)

## Earlier film and screenshots — 0.2.0-alpha.1

The film and the original stills listed below were captured for the 0.2.0-alpha.1 presentation on 2 November 2026. They are preserved as historical media. **The film does not represent the current interface.** The provenance below describes that earlier production.

## Provenance

The **59.5-second V6 film** combines native Ariane window recordings with a generated paper-and-thread identity sequence. The sidebar stays closed. Product actions include live Markdown table creation and editing; automatic entity colors; creating a project-vault entry from a detected name; search results and opening an entry; local dictation; mouse outlining; paragraph and sentence focus; word counts; Pomodoro; and draft comparison.

Crops, camera moves, timing edits, gesture rings and feature labels are editorial. The macOS screen-recording badge is removed. UI controls and search/entity results are recorded from the running app, not generated images. The closing wordmark is the official lowercase asset used by `ArianeWordmark.tsx`, with the raised closing text retained.

The new thread keyframe was made with **OpenAI Imagegen**. It was animated using **[Seedance 2.5 image-to-video on Fal](https://fal.ai/models/bytedance/seedance-2.5/image-to-video)** through Safari: request `01a19d90-7fd5-77f0-8b0f-0e6b70cb5732`, five seconds, 720p, 24 fps, no generated audio. The animation appears in two short transitions and the closing sequence. It does not depict application behavior.

### Dictation capture

The dictation shot uses a **dedicated capture build with an audio-input fixture**: an existing OpenAI-generated WAV is decoded into a MediaStream in place of the hardware microphone. Ariane’s segmentation, local Parakeet transcription, insertion logic and editor remain unchanged. The engine produced and inserted “A quiet page A clear thought The voice is yours.”; the word count changed from 9 to 19. The result was neither pasted nor supplied as a prewritten transcript.

This demonstrates the actual local transcription and insertion pipeline, not a successful hardware-microphone test. Earlier attempts to play the generated voice through the Mac speakers and to route it through temporary Core Audio devices were not used. The temporary devices were removed. The audio adapter exists only in the separate production copy and is not part of the published application.

### Demo material

_The Human Thread — Studio_ and the earlier _Motion_ project contain fictional writing about AI and authorship. The new _The Connected Page_ project uses illustrative prose naming Ada Lovelace and London; it is not a historical quotation or a sourced historical assertion. Its created entry belongs to the demo project. Existing external vaults are not modified.

[Portable essay and research material](../../examples/the-human-thread). Native demo projects, source recordings, production scripts and audio masters remain in the local Ariane Showcase folder; V4 and V5 exports are preserved.

## Sound and accessibility

The English voice-over is **AI-generated speech**, using the American male **Brian** voice from [Eleven v4 on Fal](https://fal.ai/models/elevenlabs/tts/eleven-v4). V6 reuses the approved V4/V5 voice recordings and aligns complete phrases to the visible actions, without changing their pitch or speech rate.

The opening uses Ariane’s own key, space and carriage-return samples from `src/editor/sounds`, synchronized with the native typing footage. **Music and narration begin at 00:03.40**, after the opening keys. Music and transition foley are original synthesized audio. Typewriter samples are mixed separately from the screen recordings.

`ariane-film.mp4` is **1920 × 1080 at 60 fps**, H.264, with 48 kHz stereo AAC and optional English captions, disabled by default. The mix targets −16 LUFS and −1.5 dBTP before AAC encoding. Standalone captions: [WebVTT](ariane-film.en.vtt) · [SRT](ariane-film.en.srt).

`film-poster.jpg` shows the final official wordmark composition. No animation autoplays in the README. The 0.2.0-alpha.1 writing, source, outliner and focus stills preserve the full native window; other detail views are identified by their captions. `versions.jpg` stacks two exact comparison excerpts for readability.

The film accompanied the source release. For the current developer build, see the [build guide](../building.md).

## Film sequence

| Time            | Visible action                                                                           |
| --------------- | ---------------------------------------------------------------------------------------- |
| 00:00–00:06     | Macro typing with mechanical keys, then a reveal of the page.                            |
| 00:06–00:10     | A Markdown table becomes editable; a cell changes.                                       |
| 00:10–00:11.1   | Generated thread transition.                                                             |
| 00:11.1–00:18.3 | Names receive automatic colors; a detected person becomes a project-vault entry.         |
| 00:18.3–00:23   | Search returns manuscript and vault results; an entry opens.                             |
| 00:23–00:28.8   | Local dictation and its inserted text.                                                   |
| 00:28.8–00:40   | Thread transition; mouse drags above, below and inside a line; move and unfold a branch. |
| 00:40–00:45.6   | Paragraph and sentence focus.                                                            |
| 00:45.6–00:51.6 | Word counter, then a running 25-minute Pomodoro.                                         |
| 00:51.6–00:53.7 | Earlier and current drafts side by side.                                                 |
| 00:53.7–00:59.5 | Animated thread, official wordmark and closing text.                                     |

## Narration transcript

An idea starts with a few words.

Write in live Markdown.

Shape your thoughts.

Keep your sources close, without leaving the page.

Find the thread across your writing and notes.

Capture a thought with local dictation.

Turn fragments into an outline.

Move.

Nest.

Move the whole branch.

Open it again.

Focus on a paragraph. Or a single sentence.

Every word counts.

Make time for twenty-five minutes of focus.

Revisit a draft.

Ariane. Your words. In context.

Original composition, demo prose and editorial production © 2026 Axel de Saint-Germain. Repository material is under GPL-3.0-only; third-party font and dependency notices remain in [THIRD_PARTY.md](../../THIRD_PARTY.md).
