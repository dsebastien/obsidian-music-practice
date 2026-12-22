# Architecture

- `src/main.ts`: entry point, exports `MusicPracticePlugin`.
- `src/app/plugin.ts`: lifecycle, settings (Immer, single write path `updateSettings`, cross-checked on load, reloaded on external changes), commands, the practice timer (status bar), event wiring (metadata changes, renames and deletes invalidate the item index), and the public API (`plugin.api`). Services are private.
- `src/app/domain/`: the rules, pure and unit-tested (see `Domain Model.md`). Every other layer calls into it; nothing else computes scores, reviews, plans or log updates.
- `src/app/services/`:
    - `starter-kit.service.ts`: read-only adapter for the Obsidian Starter Kit (types, status, global properties, folder and affix resolution, `note-types-changed`), feature-detected.
    - `kanban-action-planner.service.ts`: the Kanban Action Planner's property names (time, review) and its running timer.
    - `note-model.service.ts`: learning and session types from OSK, or the standalone model inferred from the notes; keeps the same model object while nothing changes.
    - `item-repository.ts`: learning notes → `LearningItemInput`, from the metadata cache, cached until the vault or the model changes.
    - `practice-log.service.ts`: the log writer (checks everything first, then the activity the user asked for, session note, practiced notes with their time recomputed, activity time), a run again reusing its session note, Keep or Drop of an activity's surplus, mastery and BPM writes, timer guard, and undo of the last log (from the record the log keeps).
    - `activity.service.ts`: activities (OSK activities type in its folder, else notes tagged `type/activity`), which one a session type counts for (`session_types`, the standalone fallback, or a question), mapping a type to an activity, creating one on the user's request.
    - `test-vault.ts`: test support only (an in-memory vault with a live link index for service specs); never imported by the plugin.
    - `metronome.service.ts`: one Web Audio metronome (look-ahead scheduling, speed trainer) shared by the panel, the modal and the commands.
    - `tuner-tone.ts`: the tuner's sound (#49), one string in a loop at its exact pitch, on its own audio context for as long as its window is open.
    - `drill.service.ts`: chord change drill pairs (from the current chords and the pair exercise notes), saving best and last counts, creating pair notes.
    - `alphatab.service.ts`: alphaTab, embedded (script, font, soundfont as virtual modules), loaded per window from a blob URL (release checked against another plugin's); its assets, with the sound pack's files when they are on the device (`setInstruments`); the soundfont players for diagrams, one per engine (`sonivox` built-in, `generaluser` from the pack; light fallback); frees a window on popout close and every window on unload (blob URL revoked `SCRIPT_URL_KEEP_MS` later, #165).
    - `tab-colors.ts`: the colors alphaTab draws a tab with (the block's text color, as music-notation picks them); `recolorTab` applies new ones on `css-change` without stopping playback, and `keyOfApi` tells which colors an API holds (also checked once a tab is drawn: the theme may have changed while it loaded) (#165).
    - `tab-drop.ts`: frees a tab drawing; one not drawn yet leaves the page at once, its renderer gets a width (`PING_WIDTH`: off the page alphaTab skips a width-0 render, and its worker would never answer) and it is destroyed at the worker's first message, once drawn, or after `DROP_LIMIT_MS`, so alphaTab's render worker is never stopped while it loads alphaTab (#165).
    - `sound-pack.service.ts`: the sound pack on this device (#100): its state from its folder, the download (each file checked against the size and SHA-256 of `domain/sound-pack.manifest.ts`, kept when already right), Cancel, Remove, and the reader the library gets the files through. `domain/sound-pack.ts` says what the pack is and what a folder's state means; `scripts/sound-pack-manifest.ts` writes the file list.
    - `import.service.ts`: imports (score files read and checked first, then linked or inline; ChordPro and chord sheet files in any usual encoding; pasted text): at the cursor (where exactly: `domain/block-placement.ts`, from the metadata cache's section map, else a line scan) or in a new arrangement note, trashed again when the import fails.
    - `voicing-notes.service.ts`: all the ways to play a chord: adds a chord note for a generated voicing (free title), switches a note to another voicing of its own shape, maps the library's shape names to the type's values.
    - `note-creator.service.ts`: new learning notes from the type's template (rendered without its prompts), with a chord's voicing and diagram.
    - `notation.service.ts`: registers the notation code block processors (one per enabled language, skipping languages another plugin owns) and renders through `@dsebastien/music-notation` (voicings included); the library's CSS is imported into `styles.css` at build time.
- `src/app/ui/`: modals (tuner, practice next, plan, log, mastery, BPM, add, chord change drill, voicings of a chord, triads, easiest way, smooth this progression, imports, choose a chord reading), the practice panel view (right sidebar), the metronome view (panel and modal), and the item card renderer.
- `src/app/settings/`: the declarative settings tab and `setting-paths.ts` (read, parse, validate settings by path).
- `src/app/api.ts`: the public API (plain JSON, version 1).

Principles: the Obsidian Starter Kit stays the owner of note types and date stamps (single writer); no instrument, type, folder or label is hardcoded; writes go through `processFrontMatter`, one per note.
