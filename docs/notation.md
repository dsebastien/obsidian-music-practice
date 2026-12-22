---
title: Notation
nav_order: 3
---

# Notation blocks

Write a chord, a scale, a chord chart, a strumming or fingerpicking pattern or a progression as a small code block, and Music Practice draws it in reading view and live preview. The drawing comes from the [Music Notation](https://github.com/dsebastien/music-notation) library; its [guide](https://dsebastien.github.io/music-notation/blocks.html) lists every option.

## Chord diagrams

````markdown
```chord
A x02220 x01230
```
````

The short form is `symbol frets fingers`, lowest string first: `x` is a muted string, `0` an open one. With keys:

````markdown
```chord
symbol: Bm
frets: x-2-4-4-3-2
fingers: x-1-3-4-2-1
```
````

- A finger on the same fret across several strings draws a barre. Frets without fingers draw a full barre too (F `133211`). The chord's root notes are drawn in a second color.
- With a symbol only (` ```chord ` then `Am`), the diagram uses the most common voicing from the built-in database (about 1,800 voicings); `voicing: 2` picks the next one.
- `name: A` works like `symbol: A`, so chord notes written that way keep working.
- `tuning: DADGAD`, `Drop D`, `Open G`, `Nashville` (named tunings, in any case, also in French: `Open de sol`) or any notes for other tunings and instruments. A name that doesn't read gets the nearest names in its message.
- `caption: fingering` writes how to play the chord under its diagram, for players who don't read diagrams yet: "Strum from the 5th string (A). Index on the D string, 2nd fret." It names barres, the thumb, muted and open strings and the capo, and works for piano chords too ("Left hand: little finger on E3. Right hand: thumb on C4…"). Put it in a first part before `---` to caption every chord of a row.

Piano chords, from a symbol or exact pitches, with fingering, in one hand or both:

````markdown
```chord
Cmaj7
instrument: piano
voicing: shell
hands: left+right
fingering: auto
```
````

![Cmaj7 as a shell voicing on a keyboard: the root in the left hand, the third and the seventh in the right hand, with LH and RH brackets and the fingers on the keys](images/notation-piano-voicing.png)

## Keyboards and fretboards

The notes of a scale, a chord or a list, with note names (the default), degrees (`labels: degrees`) or intervals (`labels: intervals`).

````markdown
```keyboard
D dorian
```
````

![D dorian on a keyboard from D to D, with the roots in a second color and the characteristic note B in a third](images/notation-keyboard.png)

````markdown
```fretboard
scale: A minor pentatonic
position: 1
```
````

![A minor pentatonic, box 1, on a fretboard from fret 5 to fret 8, with the A roots in a second color](images/notation-fretboard.png)

On a keyboard, `fingering: auto` puts the standard fingering of a major or minor scale on the keys (`auto left` for the left hand), and `fingering: auto both` draws two keyboards: the right hand, then the left hand an octave lower.

## Chord charts

Songs in [ChordPro](https://www.chordpro.org/): chords in brackets inside the lyrics, sections, comments. `{transpose: 2}` moves every chord and the key.

````markdown
```chords
{title: Campfire Song}
{key: G}
{tempo: 96}
{time: 6/8}
{diagrams}

[G]Sparks rise over the [Em]lake tonight
[C]Stars come out [D]one by one
[G]Hold the tune and [Em]hold it light
[C]Sing until the [D]night is [G]done
```
````

![The chord chart of Campfire Song: its key, tempo and time, a row of G, Em, C and D diagrams, the lyrics with their chords, and the play bar under them](images/notation-chord-chart.png)

Want the chord shapes next to the song? `{diagrams}` draws every chord the song uses as a row above it, in the order they first appear (`{diagrams: bottom}` puts it under). `{define}` gives a chord your own shape, `{chord: Am}` draws one chord where you write it, and `{instrument: piano}` draws piano chords instead. With `{capo: 2}`, guitar diagrams show the shapes you play, with the capo drawn. See the [guide](https://dsebastien.github.io/music-notation/blocks.html#chord-diagrams-in-a-chart).

A chart has a play bar under the song, the same as a [progression](#progressions): each chord above the lyrics plays for one bar, in order, at the song's `{tempo}` and `{time}`. Bar lines change that (see [Bars in a chart](#bars-in-a-chart)). A chord defined with `{define}` plays that shape, and the capo moves the sound. A chord the chart can't read (N.C.) is skipped, except a bar of N.C. between bar lines: that bar is silent. The chord that plays lights up in the lyrics.

![The same chart while it plays: the C of the second line is lit](images/notation-chart-playing.png)

### Bars in a chart

Write bar lines `|` in a chart line to say how long its chords last when the chart plays:

````markdown
```chords
{time: 4/4}
| [G5]. . [D5]. [A5]. | [C] / / [G] | % | [N.C.] |
```
````

- The chords between two bar lines share the bar: `| [C] [G] |` in 4/4 is two beats each.
- Dots give each chord its beats, one dot a beat: `| [G5]. . [D5]. [A5]. |` is two beats of G5, then one of D5 and one of A5.
- A slash adds a beat to the chord before it: `| [C] / / [G] |` is three beats of C and one of G.
- A bar with no chord, or with only `%` or lyrics in it, holds the chord before it. Above, G lasts five beats.
- A bar of N.C. is a bar of silence. It keeps its time.
- A line without a bar line plays one chord a bar.

Dots and slashes count only when they add up to the beats of the bar. Else the chords share it. In 6/8, 9/8 and 12/8, a beat is a dotted quarter. The bar lines stay in the lyrics as you wrote them, so the chart looks the same. A chart you already wrote with bar lines, such as a 12-bar blues grid, plays with those lengths too. **Practice this progression in time** reads the bars the same way (see [Usage](usage.md#progressions-in-time)). Every rule is in the [guide](https://dsebastien.github.io/music-notation/blocks.html#how-long-each-chord-lasts).

### Easier charts

Two directives make a guitar chart easier to play, without changing the chords you wrote:

- `{simplify}` swaps a chord for an easier one of its family: Cmaj9 becomes Cmaj7, E9 becomes E7, G5 becomes G, D/F# becomes D. A chord changes only when the plainer chord is easier to play, so Am7, F# and Dsus4 stay as they are. The easier chords are in the lyrics, in the row of diagrams and in what the bar plays, and the line under the title says "Easier chords".
- `{capo: auto}` says the chords are written as they sound, and finds the capo that turns the most of them into open shapes. Bb Eb F Gm draws as G C D Em, with "Capo 3" on the chart's line, and still sounds as written. With `{simplify}` too, the capo is found for the easier chords. A number keeps its meaning: with `{capo: 2}`, the chords written are the shapes you play.

````markdown
```chords
{simplify}
{capo: auto}
[Bbmaj9]One [Eb]two [F]three [Gm]four
```
````

This chart draws Gmaj7, C, D and Em, with a capo on fret 3. A piano chart ignores both lines: the chart measures how hard a chord is on a guitar. **Simplify this chart** writes these lines for you, or inserts a simpler copy of the chart (see [Usage](usage.md#simpler-charts)). Every rule is in the [guide](https://dsebastien.github.io/music-notation/blocks.html#easier-charts).

The play bar of a guitar chart has a **Simplify** switch when at least one of its chords has an easier one. A click shows the easier chords in the lyrics and in the row of diagrams, and the switch reads **Simplified**. A second click brings the chords as written back. It stops what's playing, and the next Play plays the chords on screen. Nothing is written in the note: the chart starts as its block says each time it's drawn again, and a chart with `{simplify}` starts with the switch on. See [the Simplify switch](https://dsebastien.github.io/music-notation/blocks.html#the-simplify-switch).

## Strumming patterns

A ` ```strum ` block draws a strumming pattern on a beat grid: the counts under each slot, an arrow for each strum, accents, muted strums and the chord changes above. Paste it the way you find it on the web: `D - D U - U D U`, `D DU UDU` and `DDUUDU` all work.

````markdown
```strum
D - D U - U D U
chord: G
swing: yes
```
````

![The strumming pattern D - D U - U D U over G on a beat grid, with the counts 1 & 2 & 3 & 4 & and the word Swing above it](images/notation-strum.png)

- `D>` is an accent, `X` a muted strum (a percussive chuck), `(U)` a ghost strum, and `[G]` a chord change. A line of chords above the pattern works too.
- `time: 3/4` (or `6/8`, `12/8`), `subdivision: 16ths` or `triplets`, `chord: Am` for the whole pattern, `tempo: 100` for playback.
- `swing: yes` plays a shuffle feel, and `swing: 60%` a lighter swing. The pattern is still written in 8ths.
- The bar under the pattern plays it over its chords, with loop, a count-in and tempo, and lights the slot that plays.

Every symbol and option is in the [guide](https://dsebastien.github.io/music-notation/blocks.html#strumming-patterns).

## Picking patterns

A ` ```picking ` block draws a fingerpicking pattern as a small tab: each note's fret on its string, the finger under each slot, and the counts.

````markdown
```picking
pattern: alternate bass
chords: C G Am F
```
````

![The alternate bass pattern over C, G, Am and F as a small tab, one chord a bar, with the fingers (p, i, m, p') and the counts under each slot](images/notation-picking.png)

- Write one slot at a time: `p` is the thumb on the bass, `p'` the thumb on the alternate bass (the chord's fifth), and `i`, `m`, `a` the fingers on strings 3, 2 and 1. A string number (`5`, `3`) works too, `p+a` picks two notes together, `-` is a rest and `|` a bar line.
- `pattern: travis`, `pattern: alternate bass` and `pattern: 1-2-3-4` fill a bar for you.
- `chord: Am` for the chord picked, `chords: C Am F G` for one chord a bar, `time: 3/4` (as for strumming patterns), `tempo: 80` for playback.
- The bar under the pattern plays it over its chord or chords, with loop, a count-in, a click (off by default) and tempo, and lights the slot that plays.

Every symbol and option is in the [guide](https://dsebastien.github.io/music-notation/blocks.html#picking-patterns).

## Progressions

A ` ```progression ` block writes a progression once and shows its chords in any key, each with its numeral and a diagram. Roman numerals (`I V vi IV`), Nashville numbers (`1 5 6m 4`) or chord names (`G D Em C`) all work.

````markdown
```progression
ii V I vi
key: C
```
````

![The progression ii V I vi in C major: each numeral over its chord name and guitar diagram (Dm, G, C, Am), and the play bar under them](images/notation-progression-light.png)

- `key: G`, `key: Em` or `key: F# minor`. Chord names without a key get the likeliest one, shown with the others it could be.
- `transpose: -2` moves the key, and `functions: yes` writes each chord's function under it (tonic, subdominant, dominant…).
- `---` starts a section in a new key.
- Leave out the chords and write `harmonize: triads`, `sevenths`, `sus` or `power` to draw the chords of a scale, each with its numeral: `key: A harmonic minor` with `harmonize: sevenths` gives AmMaj7 Bm7b5 Cmaj7#5 Dm7 E7 Fmaj7 G#dim7. Any 7-note scale works here, modes included (`key: D dorian`).
- Guitar diagrams use the voicings that make the whole progression easiest to play. `instrument: piano` draws keyboards; add `voice-leading: yes`, or a piano voicing such as `voicing: shell` for a ii-V-I.
- A play bar under the chords plays the progression in time, one chord a bar, with loop, a count-in, a click (on by default), tempo, the strum and the sound. The chord that plays lights up. A click on a chord diagram plays that chord. `time: 3/4` sets the meter, `tempo: 80` the tempo, and `strum:` how each chord plays: `beats` (a strum on each beat, the default), `bar`, `arpeggio` or a strumming pattern (`D - D U - U D U`).
- **Practice this progression in time** plays the note's progressions and chord charts as a backing loop, with the speed trainer, and **Save BPM** offers the tempo you reach as the note's current BPM. See [Usage](usage.md#progressions-in-time).

The numerals, minor keys and Nashville numbers are explained in the [guide](https://dsebastien.github.io/music-notation/blocks.html#progressions), and the play bar in [play a progression in time](https://dsebastien.github.io/music-notation/blocks.html#play-a-progression-in-time).

## Circle of fifths

A ` ```circle ` block draws the circle of fifths: the 12 major keys, their relative minors and the diminished chords, with each key signature around the outside. The key you pick has its chords tinted, with their numerals, and its IV and V stand out.

````markdown
```circle
key: G
```
````

![The circle of fifths in G major: the key's chords tinted with their numerals, G as I, C as IV and D as V standing out, and a row of the seven chords under the wheel](images/notation-circle.png)

- `key: E minor` or `key: D dorian` for a minor key or a mode, and `chords: sevenths` for seventh chords.
- A click on a key or a chord plays it, and the play button plays the key's scale.

See the [guide](https://dsebastien.github.io/music-notation/blocks.html#circle-of-fifths).

## Several diagrams

Separate diagrams with a line of three dashes to draw them side by side: a song's chords, a progression, the positions of a scale.

````markdown
```chord
G 320003 210003
---
C x32010 x32010
---
D xx0232 xx0132
```
````

![G, C and D chord diagrams in a row, with their fingers and the roots in a second color](images/notation-row.png)

Settings shared by every diagram go first, before the first `---` (`orientation`, `hand`, `labels`, and `tuning` or `range`); `columns: 3` draws a grid. A mistake in one diagram doesn't hide the others. Works in `chord`, `keyboard` and `fretboard` blocks; chord charts keep `---` as text. A long title on a chord diagram or a fretboard, such as "F#m7b5, Drop 3 (strings 2-4, 6)", wraps onto two or three lines instead of making the diagram wider. The other diagrams of the block keep the same room above them, so their necks stay in line. See the library's [guide](https://dsebastien.github.io/music-notation/blocks.html#several-diagrams).

## Orientation and left-handed diagrams

Chord diagrams stand up by default (the nut on top); fretboards and keyboards lie down. `orientation: horizontal` or `orientation: vertical` in a block turns it; `hand: left` mirrors guitar chords and fretboards for left-handed players.

![Left-handed chord diagrams lying sideways, and a left-handed fretboard standing up](images/notation-left-handed.png)

The defaults for every note are settings: **Left-handed**, and the orientation of chord diagrams, fretboards and keyboards (see [Configuration](configuration.md#notation-blocks)). A block's own `orientation` or `hand` wins over them.

## Note names

Letters (C D E) by default. `naming: solfege` in a block shows Do Ré Mi Fa Sol La Si, and lets you write them (`Ré m7`, `Sol 7/Si`, `scale: La mineur`); `naming: german` writes H for B and B for B♭ (`{naming: solfege}` in a chord chart). See the [library's guide](https://dsebastien.github.io/music-notation/blocks.html) for what reads.

To see every diagram in solfège or German without a line in each block, pick **Note names** in the settings (see [Configuration](configuration.md#notation-blocks)). It changes how names show, never how a block is read: a block without its own `naming:` line is still read in letters first, so the notes you already wrote keep their meaning. Drills use it too.

## Root marks, formulas and screen readers

The root is marked by its color. `root-mark: shape` in a block also draws it as a square (a square dot, a square on its key), which you can tell without seeing colors; **Root marks** in the settings does it for every diagram (see [Configuration](configuration.md#notation-blocks)).

`caption: formula` writes what a chord or scale is under its diagram: its notes, its formula (1 b3 5 b7), the other ways to write it, and for a scale its steps (W W H …). `caption: fingering, formula` gives both.

Screen readers read each diagram's name and a description: the fingering, the keys and the root, or the notes string by string.

## Save a diagram as an image

Right-click a diagram (long-press on a phone) and pick **Save diagram as PNG** or **Save diagram as SVG**: the file is the diagram as you see it, with its title and captions, in your theme's colors on its background. On a block with several diagrams, or outside its diagrams, **Save block as PNG** and **Save block as SVG** save the whole block. Every block the plugin draws has it (chord, keyboard, fretboard, chord charts, strumming and picking patterns, progressions, the circle of fifths), with playback on or off; tabs and scores don't.

The file is named after the note and the diagram (`Wonderwall - Em7.png`, sharps spelled out: `F Sharp m7`) and goes where Obsidian puts the note's attachments (**Settings → Files and links**), or in the folder of **Diagram images folder** (see [Configuration](configuration.md#notation-blocks)). A name already taken gets a number (`Wonderwall - Em7 1.png`). With **Embed saved images** on, a link to the file goes on its own line right after the block.

To copy a diagram instead, use **Copy as image** on the bar under the block.

## Mistakes

A block with a mistake shows what's wrong and what to write instead. The note itself is never changed.

## Chords and scales, easier

The blocks accept chords in words and recognize chords from their frets, and draw scales and modes more ways (see the library's [guide](https://dsebastien.github.io/music-notation/blocks.html#scales-and-modes)):

- ` ```chord ` with `F Sharp Minor 7`, or only `frets: x02220` (named A).
- Modes mark their characteristic note in a third color; `compare: major` shows what changes from the major scale.
- Fretboards draw one position (`position: 2`, `shape: E`, `shape: 3nps`) or all of them in a row (`positions: all`); `modes: C major` draws every mode of a key.
- ` ```chord ` with `triads: 1-3` draws a chord's triads on a string set (or `key: G major` a key's), with R, 3, 5 in the dots. `from: C x32010` with `to: Am` draws the easiest ways from one chord to the next, with the fingers that stay or slide marked. `progression: G D Em C` draws the smoothest voicings of a progression.
- `capo: 2` on a ` ```chord ` or ` ```fretboard ` block draws a capo. Frets count from it, so an A shape is still `x02220`, and playback plays the notes that sound; `sounds: yes` adds the chord you hear ("Capo 2, sounds B"). See [capo](https://dsebastien.github.io/music-notation/blocks.html#capo).

    ![A G chord diagram with a capo on the 2nd fret and the caption "Capo 2"](images/notation-capo.png)

- `arpeggio: Am7` on a fretboard draws a chord's notes with their intervals; `positions: all` adds its CAGED shapes up the neck. See [arpeggios](https://dsebastien.github.io/music-notation/blocks.html#arpeggios).

    ![The Am7 arpeggio in its five CAGED shapes (E, D, C, A and G), each on its own fretboard, with R, b3, 5 and b7 in the dots](images/notation-arpeggio.png)

- `exercise: up-down` (or `up`, `down`) on a fretboard with one position (`position: 1`, `shape: E`) draws the run of the scale or arpeggio as a tab under the diagram, to play in time. `rhythm:` is `8ths` (the default), `triplets` or `16ths`, and `tempo: 80` sets the tempo. With `capo: 2`, the tab shows the frets the diagram shows, counted from the capo, and sounds where the capo puts it. `frets-from: nut` shows the real neck's frets. A minor pentatonic `position: 1` with `capo: 2` is a tab on frets 3 to 6, or 5 to 8 from the nut. **Insert a tab exercise of this scale or arpeggio** writes the same run as a tab block in a scale or arpeggio note. See [tab exercises](https://dsebastien.github.io/music-notation/blocks.html#tab-exercises) and [Usage](usage.md#tab-exercises).

    ![A minor pentatonic, box 1, on a fretboard, with its run up and down in triplets as a tab under it](images/notation-exercise.png)

- Piano chords take `inversion: first`, `voicing: shell` (or `open`, `rootless A`, `rootless B`), `hands: left+right` and `fingering: auto`. See [piano voicings](https://dsebastien.github.io/music-notation/blocks.html#piano-voicings).
- `scales-for: G D Em C` on a fretboard or keyboard draws the scale that fits a song's chords. See [which scale fits](https://dsebastien.github.io/music-notation/blocks.html#which-scale-fits).

    ![C major on the whole neck, titled "C major for Dm7 G7 Cmaj7", with the C roots in a second color](images/notation-scales-for.png)

    `scale:` with `chord:` keeps the scale drawn and marks the chord's notes: the notes to aim for when you solo over that chord.

    ![G mixolydian on the whole neck: the notes of G7 filled (the G roots in a second color, F in a third) and the other notes of the scale hollow](images/notation-chord-over-scale.png)

- ` ```chord ` with `voicings: 6` (or `voicings: all`, at most 32) draws one diagram per shape: the easiest ones, in a row up the neck, each with its name ("Open", "E shape", "Hendrix chord", "Strings 3-6"). `area: 5-9`, `root-string: 5`, `strings: 1-3`, `inversion: any` narrow them down (see the [guide](https://dsebastien.github.io/music-notation/blocks.html#all-the-ways-to-play-a-chord)). The **Voicings of this chord** command shows every voicing of a chord note, and adds the one you pick as its own note.

    ![Six diagrams of A from voicings: 6, one per shape, named Open, G shape, Open strings, Open bass, E shape and Open bass](images/voicings.png)

## Notes draw their own diagram

An empty ` ```chord ` block in a chord note, or an empty ` ```fretboard ` / ` ```keyboard ` block in a scale note, draws what the note's properties say: the chord symbol, frets, fingers and position (guitar), pitches and fingering (piano), or the scale's root, type and shape (a box, CAGED shape or 3NPS) and fingering. The templates already have that empty block, and new notes from **Add a learning note** keep it empty, so a note never repeats its frets or scale in the body. Editing a property redraws the diagram. A block with content draws its content. The property names are settings (**Settings → Music Practice → Property names**).

Arpeggio notes draw the same way. An empty ` ```fretboard ` block (` ```keyboard ` on piano) draws the arpeggio of the note's chord, in its CAGED shape when it has one. A guitar chord note's empty ` ```fretboard ` block draws its chord's arpeggio too.

![An arpeggio note's properties (chord_symbol Am7, chord_root A, chord_quality Minor 7, shape E) and the fretboard its empty block draws: the Am7 arpeggio in the E shape](images/notation-from-properties.png)

A strumming pattern note's empty ` ```strum ` block draws its pattern, with its time signature, its feel and its chord, and plays it at the note's current BPM.

![A strumming pattern note's properties (strum_pattern, time_signature, strum_feel swing, chord_symbol G, bpm_current 84) and the swung pattern its empty block draws](images/notation-from-properties-strum.png)

A fingerpicking pattern note's empty ` ```picking ` block draws its pattern, with its time signature and its chord, and plays it at the note's current BPM.

![A fingerpicking pattern note's properties (picking_pattern travis, time_signature 4/4, chord_symbol C, bpm_current 70) and the Travis pattern over C its empty block draws](images/notation-from-properties-picking.png)

**Identify this chord** names a chord note from its frets or pitches when it has no chord symbol yet, and from its name when it has neither ("A Minor 7 - Open"). See [Usage](usage.md#notes-made-from-a-template).

## Hear the diagrams

Click a chord, keyboard or fretboard diagram (tap it on a phone or tablet) to hear it, and click it again to stop it. A click on a dot or a key plays only that note. With the keyboard, Tab to a diagram and press Space or Enter. Guitar chords strum from the low string up and ring, and piano chords sound together. Scales play every note drawn: from their lowest tonic up to the highest note, down to the lowest, and back to the tonic.

Under each block, one bar plays its diagrams: play / stop, **Play all in turn** when the block has several diagrams (a row of voicings, the positions of a scale; a beat of silence between two), loop, speed (when several notes play, with its value: "90 BPM", "12 ms") and the **Sound** menu (four guitars and the piano, see below). In a row, the diagram you clicked last is the one the bar plays and names. The volume is not on the bar: set it in **Settings → Playback**, and it applies at once to every bar.

The bar of every block ends with **Full screen**, after **Copy as image**. The block grows to the largest size that fits the screen, in width and in height, centered, with the bar at the bottom; a block too long to fit, such as a long chord chart, is shown up to 1.5 times larger and scrolls. In full screen, the space bar plays and pauses (a text field keeps its space). Escape, or the button again, goes back to the note, where it was.

While a diagram plays, each note lights up when you hear it: the dot, the key or the string's mark. A strummed chord lights its strings from the low one up, and a clicked note lights only what you clicked. Stop, or a new sound, turns every light off. On the first play, the soundfont takes a moment to load: the lights wait for it, so they always match what you hear.

On phones and tablets, chord diagrams and fretboards are a third larger, so each string is easier to tap. They still fit the page.

In reading view, Obsidian opens the editor when you double-tap a note. Taps on a player never do that: tap **Faster**, **Loop**, a part's name or a handle of the loop range as quickly as you like, and the note stays in reading view. This holds for the bar of every block and its panels (**Settings**, **Tracks**), the position bar and the parts of a tab or score, the fretboard that follows the music, the play-along player, and a chord, keyboard or fretboard diagram you tap to hear it again. A double tap on the music of a tab or score, on text, or anywhere else in the note still opens the editor.

Strumming and picking patterns have their own bar (see [Strumming patterns](#strumming-patterns) and [Picking patterns](#picking-patterns)). Progressions and chord charts have a bar that plays them in time (see [Progressions](#progressions)). In a learning note, each of these bars ends with **Save BPM** (the gauge icon). It opens Set BPM with the tempo set on the bar, rounded. In 6/8, 9/8 and 12/8, that tempo counts dotted beats, as the note's BPM does. The circle of fifths plays a key or a chord when you click it.

The sound comes from a soundfont of recorded instruments, bundled with the plugin, so it works offline. For a better sound, download the optional [sound pack](configuration.md#playback) (GeneralUser GS, 14.9 MB) in **Settings → Playback**: nothing is downloaded until you click **Download**. **Settings → Playback** also switches to a lighter synthesizer or turns the bar off.

Everything plays in a small room, light by default, then through a soft ceiling, so a hard strum isn't cut flat. **Settings → Playback** sets how loud the room is and how long it rings, or turns it off, and adds an amplifier to the clean and overdriven electric guitars (see [Playback](configuration.md#playback)). A change is heard at the next Play.

A block can choose its own sound with an `engine:` line: `engine: generaluser` (the sound pack), `engine: sonivox` (the built-in soundfont) or `engine: light` (the light synthesizer). In a tab or score block, write it among the settings lines at the top; in a chord chart, as a directive (`{engine: light}`). The block's line comes before **Settings → Playback → Sound**. When a block asks for a sound that isn't there, the next best one plays and nothing breaks: without the sound pack, `engine: generaluser` plays the built-in soundfont, and a notice says so once.

A block can choose its guitar the same way, with a `guitar:` line: `guitar: steel`, `nylon`, `clean` or `overdrive` (`{guitar: nylon}` in a chord chart). It works in `chord`, `keyboard`, `fretboard`, `strum`, `picking`, `progression` and `circle` blocks, and a wrong value shows a message in the block. A note chooses for all its blocks with its `guitar_sound` property: `guitar_sound: nylon` in a classical piece's note. The block's line comes before the note's property, and the property before **Settings → Playback → Guitar sound** (see [Playback](configuration.md#playback)). Keyboards and piano chords still play the piano, and tabs and scores keep the instruments of their tracks. See [which guitar plays](https://dsebastien.github.io/music-notation/blocks.html#which-guitar-plays).

The **Sound** menu of a bar lists the four guitars and the piano: "Guitar (steel)", "Guitar (nylon)", "Guitar (clean)", "Guitar (overdrive)" and "Piano". It shows what plays now: Piano on a keyboard or a piano chord, else the guitar in effect, so the bars of a note with `guitar_sound: nylon` show "Guitar (nylon)". A guitar you pick there comes before the block's line, the note's property and the setting. It plays for the whole block, every bar and diagram in it, until the note is drawn again, and it changes neither the setting nor the note. Going from a guitar to the piano, or back, redraws every diagram of the block for that instrument. The bars of diagrams, strumming and picking patterns, progressions and chord charts have the menu; tabs and scores don't.

**Play this chord or scale** plays the current chord or scale note.

## Tabs and scores

` ```tab ` and ` ```score ` blocks are written in [alphaTex](https://alphatab.net/docs/alphatex/introduction) and drawn by [alphaTab](https://alphatab.net). alphaTab is bundled with the plugin, so nothing is downloaded to draw and play them, and it works offline (the optional [sound pack](configuration.md#playback) is the only download, and only when you ask for it):

````markdown
```tab
staves: both
\tempo 90
.
:8 3.6 0.4 0.3 0.2 3.6 0.4 0.3 0.2 | 2.5 0.4 1.3 1.2 2.5 0.4 1.3 1.2
```
````

![A two-bar guitar part shown as Both, notation over tablature, with the player bar under it: Play, Stop, Loop, Metronome, Fretboard, the tempo, the time, Settings, Full screen and Export](images/tab.png)

- `staves: tab | score | both` goes on the first line. By default, `tab` blocks show tablature and `score` blocks show notation.
- **Settings** on the player bar has the view: **Tab**, **Score** and **Both**. The view you see is selected. Select another one to see the music that way: the note doesn't change. To keep it, select **Keep this view**: it writes the `staves:` line at the top of the block (Ctrl+Z, or Cmd+Z, undoes it in editing view once the cursor is back in the text). The block is drawn again, and the focus goes to its **Settings** button. Drums and piano have no tablature, so their blocks have no view.
- `file: [[Song.gp]]` draws a Guitar Pro (3–8), MusicXML or Capella file from your vault instead. `tracks: 1 2` picks the tracks.
- `layout: line` draws the music on one line that scrolls sideways under the cursor, in its own area. It follows the music by default. Good for a riff or an exercise you loop.
- `names: on` writes the name of every note above the tablature (between the staff and the tablature when the block shows both). A chord's names are stacked in the order of the strings. The names follow **Settings → Notation blocks → Note names** (letters, solfège or German), as the diagrams do. Rests, tied notes, dead notes and drums have no name.
- Under the music, the player bar: **Play** (the round button; Pause while it plays), **Stop**, **Loop**, **Metronome**, **Tracks** (when the music has more than one track), **Fretboard** (or **Keyboard** for a piano), the tempo, the time, **Settings**, **Full screen** and **Export** (Guitar Pro 7 or MIDI, saved in your attachments folder, or print in black on white). On a touch screen, the buttons are larger. The volume is not on the bar: set it in **Settings → Playback**. The tempo shows the BPM the music plays at, with the speed in percent next to it, dim ("− 60 BPM + · 71 %"): − and + step by 1 BPM, you can type a number (Enter) or step with the Up and Down arrow keys, and a click on the dim value goes back to 100%. The unit button switches to percent (− and + then step by 5%) and saves your choice in **Settings → Playback → Tab tempo**. Its range is 25 to 150% of the written tempo. When the score changes tempo, the BPM follows the bar that plays; a score without a tempo shows percent only. In a learning note, **Save BPM** opens Set BPM with the tempo the music plays at: its tempo times the speed set on the bar. The time shows the length of the music as soon as it is drawn. Before the first Play, click a note to start there, or drag over notes to play that range. The sound loads at the first Play: while it loads, **Play** shows a spinner, and a second click cancels. While the music plays, a line follows the beat and the notes that sound light up.
- A tab or score of 8 bars or more (repeats counted as played), or one with parts, has a **position bar** above the player bar: the time played on the left (it leaves the player bar), the length on the right, and between them a line with the parts of the song (`\section "Verse 1"` in alphaTex, the markers of a Guitar Pro file) and a dot where the music is. Click it or drag the dot to go there; with the keyboard, Left and Right move one bar. **Loop** loops a few bars there: the bar where the music is, the notes you drag over, or a part with the loop icon after its name. With no range chosen, **Loop** now loops the bar where the music is, not the whole piece as before. Drag a handle to change the range, and **×** on its chip clears it. See [the loop range](https://dsebastien.github.io/music-notation/blocks.html) in the library's guide.
- `loop: 5-8` (bars as printed), `loop: 5` (one bar) or `loop: Chorus` (a part's name; `Chorus (2)` for its second time) opens the block with that range and **Loop** on. Nothing plays until you press **Play**. A comment after the value (`loop: 5-8 // the hard bit`) stays a comment. A wrong value is said above the music, which shows all the same.
- To keep a loop you made, select **Keep** on its chip: it writes the `loop:` line in the block (it changes the `loop:` line that is there, comment kept, or adds one at the top). In editing view, Ctrl+Z (Cmd+Z) undoes it once the cursor is back in the text: Keep moves the focus to **×** on the chip, so click in the note first. In reading view, select **Undo** in the notice. **Undo** puts back that block only, while it is still where Keep wrote it with the line Keep wrote; if the block changed or moved, a notice says so and the note stays as it is. The block is drawn again with that loop, the focus goes to **×** on its chip, and a screen reader says "Loop kept". With the note open in two panes, the focus comes back in the pane you clicked in. **Keep** and **Keep this view** work the same for a block in a callout, in a list item or in an embed of another note, in editing view and in reading view; the callout stays drawn. When the block isn't in the note as it was drawn (the note changed), a notice says so, nothing is written and **Keep** stays. The same happens when one callout holds two blocks with the same text (also one in a callout inside it): nothing tells which one you selected, so write the line by hand there. **Keep** shows only while **Loop** is on and the loop differs from the block's `loop:` line.
- **Settings** opens a small panel over the music with what you change less often: the view (with **Keep this view**), **Note names**, **Follow the music** and **Count-in**, then **Reset**, which goes back to what the block and your settings say. A dot on **Settings** shows that something differs from the block. Escape, or a click outside, closes the panel. In a narrow note, the button shows its icon only.
- **Tracks** opens a panel with a row for each track: its name and instrument, then **Show** (draw it or not), **Mute**, **Solo**, **Play along** (this track silent, the others heard, so you play its part with the band) and a level. Select a track's name to draw that track alone and follow it on the fretboard; the other tracks still play. `mute: 2` and `solo: 1 3` lines in the block set how it starts (track numbers from 1). A dot on **Tracks** shows that something differs from the block; **Reset** in the panel goes back.
- **Fretboard** (or **Keyboard**) shows a neck above the bar and lights the notes as you hear them, with their names and fingers. It follows the track picked in **Tracks**, also when that track is muted, else the first track with strings. **Lit notes** in the Settings panel shows the notes of this beat or of the whole bar. **Settings → Notation blocks → Left-handed** mirrors it (the nut on the right); a `hand: left` or `hand: right` line in the block wins. Drums get neither button.
- **Note names**, in the Settings panel, turns the names of the notes on and off while you read. The block doesn't change.
- **Follow the music**, in the Settings panel, is off by default. Turn it on, and the note scrolls by itself while the music plays, by the smallest step that keeps the line that plays, and the next one, in view. A scroll by hand pauses it: the panel says "paused" until the next Play or a press on it.
- **Count-in**, in the Settings panel, clicks a bar of beats before the music starts.
- **Full screen** draws the music again at the screen's width, so several lines show at once. The last line is stretched to the full width, and a short score is drawn larger, step by step, as long as it still fits (a one-bar score fills the width); a long score keeps its size. It scrolls by hand, and follows the music by default; **Follow the music** in the Settings panel turns that off and on there, and a scroll by hand pauses it until the next Play. The Settings panel opens over the music in full screen too. The space bar plays and pauses. Escape, or the button again, goes back to the note, where it was. **Export** and **Save BPM** go back to the note first, then open their menu or dialog.
- In a callout or an embedded note, the bar of a long tab doesn't follow the view: it's at the end of the block. **Settings** and **Tracks** can also open very small there, and scroll. For a long tab, use a plain block.
- Tabs work in popout windows too, and when you drag a note to another window.
- A block with a mistake shows an error message. Open **Block text** under it to see what you wrote; the line with the mistake is marked.
- **Insert a tab block** starts one at the cursor, on its own lines. **Insert a tab exercise of this scale or arpeggio** writes the run of a guitar scale or arpeggio note as a tab block (see [Usage](usage.md#tab-exercises)). The [imports](usage.md#imports) turn files and pasted tabs into blocks.

### Plain-text tabs

![A plain-text tab drawn as tablature, with the player bar under it: Play, Stop, Loop, Metronome, Fretboard, the tempo, the time, Settings, Full screen, Export, "Rhythm guessed from the tab" and Edit as alphaTex](images/notation-text-tab.png)

- A ` ```tab ` or ` ```score ` block that holds a plain-text tab (`e|---0---|` lines) shows as tablature, and you can play it. Your note doesn't change: the tab is read again each time the block shows. It shows tablature unless you write a `staves:` line, and keeps its settings lines at the top (`staves:`, `tracks:`, `engine:`, `layout:`, `names:`, `mute:`, `solo:`, `hand:` and the others of the [library's guide](https://dsebastien.github.io/music-notation/blocks.html)). A section label such as `Solo:` or `Loop: x4` at the start of the tab stays part of the tab (a text tab has no parts: `loop:` with bars is a setting there). Text tabs have no exact rhythm, so the rhythm comes from the spacing, and the player bar says **Rhythm guessed from the tab**.
- **Text** shows the block as you wrote it, with **Show as tab** under the text to go back. It's next to the views in the Settings panel, which closes when you select it; a drum tab has no views, so there **Text** stays on the player bar. In full screen, **Text** goes back to the note first. The focus goes to **Show as tab**.
- To correct the rhythm or the techniques, select **Edit as alphaTex** (in the player bar, or under the text), or put the cursor in the block and run **Edit this text tab as alphaTex**. The block becomes alphaTex, and your original text tab is kept in a comment at its end. Settings lines at the top (`staves:`, `tracks:`, `file:`, `engine:`, `layout:`, `names:`, `mute:`, `solo:`, `hand:` and the others) stay as they are, and a block in a list or callout stays in it. To go back, select **Undo** in the notice, or press Ctrl+Z (Cmd+Z) in editing view. On canvas cards, the block shows as tablature, but there is no **Edit as alphaTex**, no **Keep this view** and no **Keep** on the loop's chip.
- The converter reads string tabs (`e|---0---|`), drum tabs (`HH|x-x-x-x-|`, read as a drum track), strings numbered `1|` to `6|`, and a single named line (`A|--0--3--|`) or a few. A text tab it can't read shows as code. A blank stave, with no note on it, stays text too: it's a template you fill in by hand.

The full syntax, with triads, chord transitions and every option, is in the [library's guide](https://dsebastien.github.io/music-notation/blocks.html).

## Play-along blocks

A ` ```playalong ` block plays a recording of your vault with an A-B loop, the speed without a pitch change, its sections and a count-in ([how to use it](usage.md#play-along-with-a-recording)):

````markdown
```playalong
file: [[Wonderwall.mp3]]
tempo: 87
0:00 Intro
0:12 Verse
0:45.5 Chorus
```
````

- The recording: a `file:` line, or a line with only the link (`[[Song.mp3]]`, `![[Song.mp3]]`, `[Song](Music/Song.mp3)`) or the path. Audio: mp3, m4a, wav, flac, ogg, oga, opus, 3gp, aac. Video: mp4, webm, ogv, mov, mkv, m4v. A video shows its picture; whether a file plays depends on your device, as for Obsidian's own embeds.
- `tempo: 87`: the recording's tempo at full speed, for the count-in and Save BPM. Optional: without it the note's target BPM counts, and a tempo you tap on the player is written here.
- A section: its time (`0:12`, `12:05`, `1:02:03`, with up to three decimals: `0:45.5`), then its name. The name can be empty. The player shows the sections in time order, and **Add a section** writes new ones in that order.
- A line the player can't read is named under the player ("Line 4 is not a section: write 0:12 Verse"); the rest works. A block without a file, or with a file that isn't in the vault or isn't audio or video, shows a message and its text.

## Turning blocks off

**Settings → Music Practice → Notation blocks** has one switch per kind of block, and **Play-along** has the switch for ` ```playalong `. A block turned off shows as code. When another plugin already draws one of these code blocks, Music Practice leaves it alone and says so there.

Music Practice claims its blocks once Obsidian has started, so plugins enabled at startup keep theirs. If you enable another plugin later that draws `chord`, `chords`, `keyboard`, `fretboard`, `strum`, `picking`, `progression`, `circle`, `tab` or `score` blocks, it can't register them while Music Practice holds them: turn that block off here, reload Music Practice, then enable the other plugin.

## Obsidian Publish

Obsidian Publish doesn't run plugins. ` ```playalong ` blocks show as code there. To draw the other blocks on a Publish site, add the loader from the [library's Publish guide](https://dsebastien.github.io/music-notation/publish.html) to your site's `publish.js`. Pin the library at 0.8.0 or later (0.11.0 for picking patterns, tab exercises, and progressions and chord charts that play in time, 0.12.0 for bars in a chart, tab exercises with a capo and long titles that wrap), and keep `strum`, `picking`, `progression` and `circle` in the loader's list of block languages: without them, those blocks stay code on your site.

Your layout settings (left-handed, orientations, note names) stay in Obsidian. To get the same on your site, set them at the top of `publish.js`, before the loader:

```js
window.musicNotationOptions = {
    hand: 'left',
    orientation: { chord: 'vertical', fretboard: 'horizontal', keyboard: 'horizontal' },
    naming: 'solfege' // music-notation 0.16.0 or later
}
```

Blocks that say `orientation:`, `hand:` or `naming:` look the same everywhere.

Empty blocks in chord, scale, arpeggio, strumming pattern and fingerpicking pattern notes draw from the note's properties on your site too: give the library the page's properties (Obsidian Publish keeps them in its cache).

```js
window.musicNotationOptions = {
    // The page's properties; nothing for embedded notes and hover previews (they aren't this page).
    properties: (el) =>
        el.closest('.markdown-embed, .popover')
            ? null
            : app.site.cache.cache[app.currentFilepath]?.frontmatter
}
```

Pin the library at 0.3.0 or later in the loader: 0.10.1 for arpeggio and strumming pattern notes, 0.11.0 for fingerpicking pattern notes. The library reads the default property names (`chord_symbol`, `frets`, `fingers`, `scale_root`, `picking_pattern`…). If you renamed them in the settings, pass the same names as `propertyNames`.
