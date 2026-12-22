---
title: Configuration
nav_order: 4
---

# Configuration

Every rule the plugin applies is a setting, with defaults that work on install. Open **Settings → Music Practice**.

## Main settings

| Setting                      | Default         | What it does                                                                                                                                                                |
| ---------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Note types                   | (information)   | Where the note types come from: the Obsidian Starter Kit, or the standalone note model.                                                                                     |
| Default practice plan length | 30              | Minutes offered when you plan a session.                                                                                                                                    |
| Session notes heading        | Notes           | Section of the session note that receives a log's note.                                                                                                                     |
| Activity name                | Learn {subject} | The name Log practice proposes for a new activity. Without the Starter Kit and `session_types`: the activity your sessions count towards when no earlier session links one. |

## Language

The plugin follows Obsidian's language: it's in French when Obsidian is in French, and in English for every other language. There is no setting for it. Change the language in Obsidian's **Settings → General → Language**, then restart Obsidian.

Only what the plugin shows is translated. The block syntax (`chord`, `chords`, `tab` and their keywords), the property names and the values the plugin stores in your notes (chord roots and qualities, scale types, drill kinds, tags) stay in English, so a note works in any vault, whatever its language. Your level names, rubric lines and activity name are your data: they stay as you typed them. The headings the plugin writes into notes don't change either.

This guide is in English for now. A French wording looks wrong or odd? Report it in the [GitHub issues](https://github.com/dsebastien/obsidian-music-practice/issues).

## Notation blocks

One switch per kind of [notation block](notation.md), all on by default: **Chord diagrams** (` ```chord `), **Chord charts** (` ```chords `), **Keyboards**, **Fretboards**, **Tabs** (` ```tab `), **Scores** (` ```score `), **Strumming patterns** (` ```strum `), **Picking patterns** (` ```picking `), **Progressions** (` ```progression `) and **Circle of fifths** (` ```circle `). A block turned off shows as code. Reload the plugin to let another plugin draw it. The status line says when another plugin already draws one of them.

![The Notation blocks switches for Tabs, Scores, Strumming patterns, Picking patterns, Progressions and Circle of fifths, all on, each with the code block name it draws](images/settings.png)

| Setting                   | Default    | What it does                                                                                                                                                         |
| ------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Left-handed               | Off        | Mirrors guitar chord diagrams and fretboards (the low string on the right), and the **Fretboard** of tabs and scores (the nut on the right). Keyboards don't change. |
| Chord diagram orientation | Vertical   | Vertical: the nut on top. Horizontal: the strings across, the high string on top, as in tabs.                                                                        |
| Fretboard orientation     | Horizontal | Horizontal: the high string on top. Vertical: the nut on top, as a chord diagram.                                                                                    |
| Keyboard orientation      | Horizontal | Horizontal: low notes on the left. Vertical: low notes at the bottom. Piano chords follow it.                                                                        |
| Note names                | Letters    | How diagrams, drills, tabs and scores name notes: letters (C D E), solfège (Do Ré Mi) or German (H for B, B for B♭).                                                 |
| Root marks                | Color      | How diagrams and drills mark the root: by its color, or by its color and a shape (square dots, a square on the key).                                                 |
| Diagram images folder     | (empty)    | Where **Save diagram as PNG/SVG** puts the file: a vault folder (`Music/Images`, made when missing). Empty: the note's attachment location.                          |
| Embed saved images        | Off        | Puts a link to a saved image on its own line right after the block.                                                                                                  |

A block's own `orientation:`, `hand:`, `naming:` or `root-mark:` wins over these. Diagrams on screen redraw when you change them (reading view, live preview, embeds). Tabs and scores on screen redraw when you change **Left-handed**: what plays stops.

**Note names** only changes how names show: the titles, dots, keys and string names of the diagrams, the chord charts and progressions, the drills' questions, answers and weak-spot maps, and the names on tabs and scores when they are on (`names: on`, or **Note names** in the Settings panel of the bar). Tabs and scores show no names until you turn them on. Blocks are read as you wrote them, so a note written in letters stays right whatever you pick. Note titles, properties and drill notes keep letters. The hints in Add a learning note, Identify this chord and Voicings of a chord stay in letters too, and so do a drill's title (its note's name) and the keys you type to set up a keyboard drill. On Obsidian Publish, see [Notation](notation.md#obsidian-publish).

**Root marks**: with **Color and shape**, the root is a square dot (its finger or label still inside) on chord diagrams and fretboards, a square ring on an open string, and a small square on its key, so you can tell it without seeing colors. Drills and the click-to-enter drawings follow it too.

**Diagram images folder**: a folder of the vault, such as `Music/Images`; `..`, a drive (`C:`) and the characters `* ? " < > | :` are refused. Leave it empty to use Obsidian's attachment location for the note (**Settings → Files and links → Default location for new attachments**). See [Save a diagram as an image](notation.md#save-a-diagram-as-an-image).

## Playback

| Setting           | Default               | What it does                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Play the diagrams | On                    | A click on a chord, keyboard or fretboard diagram plays it, with one bar under each block, and a bar under strumming and picking patterns. Progressions and chord charts get a bar that plays them in time. A click on the circle of fifths plays a key or a chord.                                                                                                               |
| Sound             | Built-in soundfont    | Sound pack (GeneralUser GS): recorded instruments, the best sound, once you download the pack. Built-in soundfont: recorded instruments, small, always there. Light synthesizer: a small computed sound, as on Obsidian Publish. Tabs and scores play the sound pack or the built-in soundfont, never the light synthesizer. The [tuner](usage.md#tuner) has its own exact sound. |
| Guitar sound      | Steel-string acoustic | The guitar that plays chord diagrams, fretboards, strumming and picking patterns, progressions and chord charts: **Steel-string acoustic**, **Nylon-string classical**, **Clean electric** or **Overdriven electric**. The [tuner](usage.md#tuner) uses it too, but plays an overdriven guitar clean. A change is heard at the next Play. See below.                              |
| Sound pack        | Not downloaded        | Better instrument sounds, as an optional download of 14.9 MB: **Download**, then **Remove**. See below.                                                                                                                                                                                                                                                                           |
| Volume            | 80                    | From 0 to 100. The volume of every play bar (the bars have no volume control), of tabs and scores, of the backing loop and of the [tuner](usage.md#tuner). A change is heard at once, in what plays too.                                                                                                                                                                          |
| Room level        | 12.5                  | From 0 to 100. How loud the room is against the notes: everything the plugin plays sounds in one small room, then goes through a soft ceiling. 0 turns the room off. A change is heard at the next Play. See below.                                                                                                                                                               |
| Room length       | 1.2                   | How long the room rings, in seconds: from 0.2 (a small room) to 3 (a hall).                                                                                                                                                                                                                                                                                                       |
| Amplifier cabinet | Off                   | A speaker cabinet's sound for the **Clean electric** and **Overdriven electric** guitars: less deep bass and less fizz, more mids. See below.                                                                                                                                                                                                                                     |
| Amplifier drive   | 0                     | From 0 to 100. How hard the amplifier of the two electric guitars is driven. More drive changes the tone, not the loudness.                                                                                                                                                                                                                                                       |
| Scale tempo       | 90                    | Notes per minute when a scale plays, from 20 to 240.                                                                                                                                                                                                                                                                                                                              |
| Strum             | 12                    | Milliseconds between two strings when a chord is strummed, from 0 to 200.                                                                                                                                                                                                                                                                                                         |
| Tab tempo         | BPM                   | The unit the bar under a tab or a score shows first: BPM (the tempo the music plays at, with the speed in percent next to it) or Percent (of the written tempo). The unit button on a bar switches it and saves it here; scores drawn after that start with it.                                                                                                                   |

The bar under each block can change the speed, and its **Sound** menu picks one of the four guitars or the piano for that block, until the note is drawn again. The setting doesn't change (see [Notation](notation.md#hear-the-diagrams)).

**Sound**: when you change it, and when the sound pack is downloaded or removed, the diagrams, tabs and scores on screen are drawn again so they play the new sound, and what was playing stops. **Volume**, **Guitar sound**, the room and the amplifier redraw nothing: the volume is heard at once, the others at the next Play. For the room and the amplifier, a diagram that loops takes the change at its next pass, and a tab or a score when it starts to play (press Pause or Stop, then Play).

**Guitar sound** works with every **Sound**. With the sound pack, each guitar is one of its recorded instruments; with the built-in soundfont, that soundfont's guitar; the light synthesizer has its own version of each. The nylon guitar is darker and fades sooner, the electric ones ring longer, and the overdriven one keeps its level while a chord rings. Only the guitar changes: keyboards and piano chords still play the piano, and tabs and scores keep the instruments of their tracks.

A note can name its own guitar with its `guitar_sound` property (see [Property names](#property-names)). A classical piece's note with `guitar_sound: nylon` plays all its blocks on the nylon guitar, and so do **Play this chord or scale** and **Practice this progression in time** for that note. A block's `guitar:` line comes before both ([Notation](notation.md#hear-the-diagrams)). The order, first wins: a guitar picked in the bar's **Sound** menu, the block's line, the note's property, this setting. The menu shows the guitar in effect, so the bars of a piece on nylon show "Guitar (nylon)". Drills and the windows that draw diagrams (Voicings of a chord, Triads, Add a learning note) play this setting's guitar.

**Room level** and **Room length**: everything the plugin plays sounds in one small room. That's chord, keyboard and fretboard diagrams, strumming and picking patterns, progressions, chord charts, tabs and scores, the backing loop, **Play this chord or scale** and the note drill's sounds. The room is the same with the sound pack, the built-in soundfont and the light synthesizer. At 12.5, it's a light room, 18 dB under the notes, so don't expect a big change: listen at the end of a strum, or between two notes. The metronome's click and the play-along recording don't go through it.

After the room, the sound goes through a soft ceiling. Sound under 0.9 of full scale passes unchanged. Louder sound, like a hard strum on six strings or several things playing at once, bends toward full scale and never goes past it, so it isn't cut flat. It isn't a compressor.

**Room level** at 0 turns the room off. With no amplifier either (**Amplifier cabinet** off, **Amplifier drive** at 0), the plugin plays as it did before it had a room: the notes go straight to the output, with no ceiling, and no room is computed at all. That's the setting for a slow device where the sound stutters. With an amplifier on, the room is silent at 0, but the ceiling stays.

**Amplifier cabinet** and **Amplifier drive** change only the **Clean electric** and **Overdriven electric** guitars, chosen in **Guitar sound**, with a note's `guitar_sound` property or with a block's `guitar:` line. The steel-string and classical guitars, the piano, and tabs and scores (which keep the instruments of their tracks) never go through the amplifier. Both are off by default. The drive is matched in level: more drive changes the tone, not the loudness.

**Sound pack**: GeneralUser GS 2.0.3 by S. Christian Collins (GeneralUser GS License v2.0), cut into one small file per instrument: the 128 General MIDI instruments, the drum kit and the metronome click. That's 132 files, 14.9 MB in all; a steel-string guitar is 115 KB, a grand piano 402 KB. Nothing is downloaded until you click **Download**, which gets the files from jsDelivr (`cdn.jsdelivr.net`). Each file is checked against the size and SHA-256 hash that ship with the plugin before it's saved, and a file that doesn't match is refused. While the pack downloads, the row shows a percent and **Cancel**. When it ends, **Sound** switches to **Sound pack (GeneralUser GS)**, and chords, scales, strumming and picking patterns, progressions, charts, tabs and scores play with it. A score loads only the instruments it uses. **Remove** deletes the files and sets **Sound** back to **Built-in soundfont**.

A download that stopped (no network, **Cancel**) goes on from where it stopped: the button reads **Continue the download**. When a later version of the plugin ships a newer pack, it reads **Update**. On a phone or tablet, the row also shows the size, with the advice to download on Wi-Fi.

The files go in the plugin's own folder: `.obsidian/plugins/music-practice/sounds/generaluser` (with the default configuration folder). Obsidian Sync doesn't sync that folder, so download the pack on each device where you want it. Other sync tools and Git do copy it: exclude the `sounds` folder there if you don't want 14.9 MB in them. On a device without the files (for example, when the settings came through sync), **Sound pack (GeneralUser GS)** plays the built-in soundfont, and a notice says so once.

Without the pack, everything plays offline with the built-in soundfont. The pack's files are not in the plugin's own file (`main.js`), so they don't make it bigger.

## Metronome

| Setting                            | Default       | What it does                                                                                                                              |
| ---------------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Beats per bar                      | 4             | From 2 to 12; the first is accented.                                                                                                      |
| Clicks                             | Quarter notes | Per beat: quarter notes, eighths, triplets, sixteenths.                                                                                   |
| Volume                             | 0.7           | From 0 to 1.                                                                                                                              |
| Speed trainer step                 | 2             | BPM added at each step.                                                                                                                   |
| Speed trainer bars                 | 4             | Bars between two steps.                                                                                                                   |
| Count-in                           | 1             | Bars of clicks before the first bar, from 0 (none) to 4. With it on, a chord change drill counts 3, 2, 1 before it starts.                |
| Flash on each beat                 | Off           | A light that flashes on each beat, the accented beats in another color: for noisy rooms.                                                  |
| Sound                              | Beep          | Beep, Wood block, Rim click, Cowbell, Closed hi-hat, Soft tick, Low drum. Used everywhere the plugin clicks. A new choice plays two bars. |
| Accent volume                      | 1             | From 0 to 1, a share of the volume. Beats play at 0.7.                                                                                    |
| Subdivision volume                 | 0.35          | From 0 to 1, a share of the volume.                                                                                                       |
| Silent bars                        | Off           | Play some bars, then stay silent for some, to check your time.                                                                            |
| Bars played                        | 3             | With silent bars: bars of clicks, from 1 to 16.                                                                                           |
| Bars of silence                    | 1             | With silent bars: bars without a click, from 1 to 16.                                                                                     |
| Chord change drill length          | 60            | Seconds, from 10 to 600.                                                                                                                  |
| Questions per drill                | 20            | Note, chord and scale drills: questions in one drill, from 1 to 100.                                                                      |
| Weak spots share                   | 60            | Percent of the questions about your weak spots, from 0 to 100.                                                                            |
| Right answers to clear a weak spot | 3             | Right answers in a row, each faster than the fast answer, from 1 to 10.                                                                   |
| Fast answer                        | 2             | Seconds, from 0.5 to 10.                                                                                                                  |
| Fast answer, ear training          | 4             | Seconds, from 0.5 to 20, for intervals, chords, scales and degrees by ear (naming what you hear takes longer).                            |
| Guided ear training                | On            | Ear training drills start with two items and add the next one once you know them all. Off: everything you picked at once.                 |

## Play-along

| Setting           | Default | What it does                                                                                                              |
| ----------------- | ------- | ------------------------------------------------------------------------------------------------------------------------- |
| Play-along player | On      | Draws ` ```playalong ` blocks (a recording with an A-B loop, speed, sections and a count-in). Off: they show as code.     |
| Pre-roll          | 0.2     | Seconds played before A at each pass of the loop, from 0 to 2, so the first note isn't cut. The count-in still ends on A. |

The count-in uses the metronome's **Count-in** bars (one at least) and its **Volume**.

## Rules

| Group          | Settings (defaults)                                                                                                                                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mastery levels | Want to learn 10, Learning 20, Can play slowly 30, Can play at tempo 40, Rusty 50, Mastered 60. Must increase.                                                                                                                      |
| Spaced review  | First interval 3 days, maximum 90 days, good review × 2, due-soon window min(3 days, interval / 3).                                                                                                                                 |
| Practice score | Priority base 70 minus the priority number (25 points when the priority is missing or TBD, 99), staleness (never practiced 30; capped at 30 days, or 3 × 10 with an interval), BPM gap / 5, 3 points per unlock (max 5), Rusty +10. |
| Practice plan  | Blocks 15, 50, 20, 15 % (must add up to 100), at least 5 minutes per item, at most 3 items per block, warm-up kinds: technique, exercise.                                                                                           |

## Rubric

What each level means, for chords, for arrangements and pieces, and for scales, techniques, exercises and other kinds. Shown when you change an item's mastery.

## Property names

The frontmatter properties the plugin reads and writes (last practiced, BPMs, priority, prerequisites, review fields, a guitar chord's frets, fingers and position, a piano chord's pitches and fingering, a scale's root, type and fingering, what an exercise trains and a chord change drill's best and last counts, minutes, session fields, the minutes per item of a session (`practiced_minutes`), time entries, the session types of an activity (`session_types`)…).

Pieces, strumming and picking patterns have their own:

- **Key** (`key`), for pieces: "G major", "E minor".
- **Chords used** (`chords`), for pieces: the chord notes they use (links).
- **Time signature** (`time_signature`), for pieces, strumming and picking patterns: "3/4", "6/8"… The metronome counts it when it practices the note.
- **Strumming pattern** (`strum_pattern`), for strumming patterns: "D DU UDU".
- **Feel** (`strum_feel`), for strumming patterns: "straight", "swing" or a swing ratio ("60%").
- **Picking pattern** (`picking_pattern`), for fingerpicking patterns: a name ("travis", "alternate bass", "1-2-3-4") or the fingers of each slot ("p i m a").
- **Guitar sound** (`guitar_sound`), for any note: the guitar its blocks play on, `steel`, `nylon`, `clean` or `overdrive` (`acoustic`, `classical`, `electric` and `overdriven` work too, in any case). It comes before **Settings → Playback → Guitar sound** (see [Playback](#playback)). A value that isn't a guitar is ignored, and the setting's guitar plays.
- **Public note** (`public_note`): new drill notes get `false`, whatever their template says; publishing a note stays your choice.
- **Drill kind**, **Drill setting**, **Drill weak spots** (`drill_kind`, `drill_setting`, `drill_stats`), for the drill notes of [note, chord and scale drills](usage.md#note-chord-and-scale-drills). Save checks that the exercise type has them, and names the one that's missing. Ear training keeps its notes in the music exercise type (`type/music/exercise`), which needs them too.
- **Exercise kind** (`exercise_kind`): new [ear training](usage.md#ear-training) drill notes get `Ear training` (the spelling your music exercise type allows), when the type has the property. A value already there stays.

When the Kanban Action Planner is installed, its time-tracking and review property names are used, so both plugins write the same properties. Empty notation blocks in chord, scale, arpeggio, strumming pattern and fingerpicking pattern notes draw from these names, a chord's root and quality and a pattern's time signature, feel and current BPM included ([Notation](notation.md#notes-draw-their-own-diagram)).

## With or without the Obsidian Starter Kit

- **With the Obsidian Starter Kit**, its note types are the source of truth: a learning type is a type whose status uses the mastery scale and that has a "last practiced" property; session types are tagged `type/session/<domain>/<subject>`. The Starter Kit owns the statuses, folders, templates and the dates stamped on mastery changes.
- **Without it**, the **standalone note model** applies. Learning notes are notes tagged `type/<domain>/<subject>/<kind>` (for example `type/music/guitar/chord`) whose mastery property holds a level. You set:
    - the domains whose tags mark learning notes (`music`);
    - the mastery property (`mastery`) and the level names;
    - the priority number of the current focus;
    - the dates stamped on reaching Learning and Mastered;
    - the session folder (`Practice sessions/{Subject}/{year}`), the session name suffix and an optional session template.

Switching between the two loses nothing: your notes stay as they are. **Note types in use** lists what the plugin found.

## Reset

**Reset to defaults** restores the rules, rubric, property names and standalone note model (after a confirmation). Your notes are not touched.
