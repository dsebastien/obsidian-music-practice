# Changelog

All notable changes to this project will be documented in this file.

## [0.34.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.33.1...0.34.0) (2027-01-01)

Music Practice has a tuner, and the metronome keeps time when you work in another window. It bundles music-notation 0.31.2, the library that draws and plays the blocks.

#### New

- **A tuner for guitar, bass and ukulele**: open it with the command **Open the tuner**, or with **Tune** in the practice panel. Pick a tuning, and there is one button per string.
- **Tune with the microphone**: press **Turn on the microphone** and pluck a string. A needle and one word (Too low, Too high, Almost, In tune) say what to do. A string gets a tick when it has been in tune for a moment. Nothing is recorded, stored or sent, and closing the window turns the microphone off.
- **Tune by ear**: press a string to hear its exact pitch in a loop, and press it again to stop.
- **Your own reference**: A = 440, 432, 442, or any value from 400 to 480 Hz. Choose **Fine** to tune more closely (3 cents, not 5).

#### Changed

- **The metronome goes on in a hidden window**: minimize Obsidian or put another window in front, and the click stays on the beat. A popout follows each change from the next click.
- **Stop is silent at once**: before, a few clicks that were already planned could sound at the next start.

#### Fixed

- **The metronome after a busy moment**: the click comes back on the beat it left. Before, the whole beat moved.
- **The count-in of a play-along**: it ends in time in a hidden window, and Stop on the metronome no longer cuts it.
- **Pause in a repeat**: pause a tab in the second pass of a repeat, and Play goes on in the second pass. Before, it went back to the first.

#### Known limits

- **The tuner was tested with computed and sampled strings, not with a real instrument yet.** If it reads a string wrong, or a tick comes late, please [open an issue](https://github.com/dsebastien/obsidian-music-practice/issues) with your instrument and tuning. In a noisy room, a string can need more than one pluck, above all on a bass.
- **The tuner does not pause your music**: stop what plays on loudspeakers before you turn on the microphone.
- **On a phone**, the system can stop the metronome when the screen is locked. It goes on when Obsidian is back on screen. If it stays silent, press Stop, then Start.

## [0.33.1](https://github.com/dsebastien/obsidian-music-practice/compare/0.33.0...0.33.1) (2026-12-22)

Music Practice fixes long tabs in live preview, **Keep** and **Edit as alphaTex** after you rename a note, and Export and Save BPM in full screen. It bundles music-notation 0.31.1, the library that draws and plays the blocks.

**Right after this update**: in live preview, a tab in a callout or an embedded note shows empty if its note was open during the update. Close the note and open it again, and the tab is back. Restarting Obsidian should work too, but turning the plugin off and on doesn't. You'll see this only once.

#### Fixed

- **Long tabs in live preview**: the player bar of a long tab or score now stays in place while the mouse is over the block. Before, it jumped to the end of the block, often far below the screen.
- **Settings, Tracks and Parts in live preview**: these panels now open in full, with the mouse and with the keyboard, also when the bar is near the top of the view. The last release notes named the cut-off Settings panel as a known limit. That limit is gone.
- **Tabs after a plugin update**: Obsidian turns a plugin off and on to update it. Tabs in callouts and embedded notes (in live preview), on canvas cards and in open hover previews then stayed empty until you opened the note again. From the next update on, they are drawn again by themselves. So are the other blocks of the plugin, even when one of them fails.
- **After a rename or a move**: when you renamed or moved a note while it was open in live preview, the buttons of a tab in a callout stopped working. **Keep** was refused with a notice, and **Keep this view** and **Edit as alphaTex** did nothing and said nothing. Now all three write in the renamed note.
- **Tabs in callouts when Obsidian starts**: with a note open in live preview, a tab in a callout showed as code until you opened the note again. Now it's drawn at the start.
- **Export and Save BPM in full screen**: the menu and the dialog opened behind the tab. Now both buttons leave full screen first, then open on top.
- **Memory**: a tab closed while it played, or right after, stayed in memory until you restarted Obsidian. An update could leave the old copy of the plugin there too. Now both are freed.

#### Known limit

- **Long tabs in a callout or an embedded note**: the bar stays at the end of the block there, and its panels can open very small and scroll, in live preview and in reading view. Put a long tab outside the callout, directly in the note.

## [0.33.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.32.0...0.33.0) (2026-12-21)

Music Practice gives tabs and scores a position bar with the parts of the song on it, a loop range you set on the music, a speed trainer and a count-in before every pass, so you can loop the hard bars and bring them up to speed. A `loop:` line keeps a loop in the note, and **Keep** writes that line for you. It bundles music-notation 0.31.0, the library that draws and plays the blocks.

#### Position bar and parts

- **Position bar**: a tab or a score of 8 bars or more (repeats counted as played), or one with parts, has a new row above its player bar. The time played is on the left and the length on the right. Between them, a line shows what you played and a dot shows where the music is. Click the line to go there, or drag the dot. The time leaves the player bar for this row, and `layout: line` always has it.
- **With the keyboard**: Tab to it. Left and Right move one bar (one beat with Shift), Page Up and Page Down eight bars, and Home and End go to the start and to the last bar. A screen reader says the bar ("Bar 12 of 64").
- **Before the first Play**: the position bar chooses where the music starts, as a click on a note does, and nothing loads. On a touch screen it's a finger high, and a drag on it doesn't scroll the note.
- **The parts of a song**: when the music has parts (`\section "Verse 1"` in alphaTex, or the markers of a Guitar Pro file), the position bar shows them in order, each as long as it plays, with its name above it. Click a name to play that part from its start. From a stop, it counts in one bar first, even with **Count-in** off. While the music plays, it jumps there at once. Page Up and Page Down go from part to part, and a part played twice shows twice ("Verse (2)").
- **On a phone**: the names don't fit, so a **Parts** button opens the list of parts.
- **Parts start at bar 1**: when the first part starts later, a line under the position bar says which one and what to add. The music still draws and plays.

#### Loop range

- **A loop you can see**: a piece with a position bar has a loop range, a few bars tinted on the music and on the position bar. Drag over notes with a mouse to choose it, or press the loop icon after a part's name ("Loop Verse 1") to loop that part. The same icon again turns the loop off. The icon only loops: it doesn't start the music.
- **Handles**: each end of the range has a handle, on the position bar and on the music. Drag it with a mouse or a finger. It snaps to bar lines, and to beats with Shift (on a touch screen, hold your finger still on the handle for half a second, then drag). The time shows while you drag, and the range changes when you let go. Near the top or the bottom of the screen, the score scrolls, faster the closer you go. With the keyboard, Tab to the handles of the position bar ("Loop start", "Loop end") and move them with the arrow keys.
- **The chip**: at the end of the position bar, it says the bars ("Bars 5-8"), with **×** to clear the range. On a phone it takes a line of its own above the position bar.
- **Loop on, loop off**: while **Loop** is pressed, Play plays the range again and again, and Stop goes back to its start. Press Loop again and the range stays as a selection, lighter and dashed: Play goes on past it, and one press on Loop loops it again. Change the loop while it plays and the music goes on where it is.
- **Clicks in the music**: a click on a note inside the loop plays from there. A click outside it switches the loop off and keeps the range as a selection, and a screen reader hears "Loop off: bar 20 is outside bars 5 to 8".
- **Before the first Play**: all of it works, nothing loads, and the first Play starts in the loop.
- **Short riffs**: a piece without a position bar (under 8 bars, with no parts) loops as before: the whole piece, or the notes you drag over.
- **A short gap**: each pass of a loop starts about 20 ms late, after a short silence. That's how the player loops.

#### Speed trainer and count-in

- **Speed trainer**: turn on **Speed trainer** in the new **Loop** group of the bar's **Settings** panel. Loop goes on (on the bar where the music is, when you had no range yet), and the trainer starts at the speed set on the bar. Four rows, each with − and +, use the unit the bar shows (BPM or percent): **Start**, **Step** (5 % at first), **Passes per step** (2 at first) and **Up to** (100 % at first). After the passes of a step, the speed goes up by **Step**, and it stops at **Up to**.
- **What you see**: the tempo control shows the speed reached, and the chip shows the pass that plays ("Bars 5-8 · 3"). A screen reader hears each step ("Speed 75 %"), not each pass.
- **Start again**: set the speed yourself on the bar, or choose a new range, and the trainer starts again from there, at pass 1. **Pause** keeps where it is, and **Stop** takes it back to its start. It never slows down. **Reset** in the panel turns it off.
- **Short riffs**: in a piece with no position bar, the trainer still steps, but nothing shows the pass.
- **Count-in**: in the **Settings** panel, it's now a choice: **Off**, **At the start** (one bar of clicks at Play, what the switch did) and **Every pass** (one bar of clicks before each pass of a loop, so your hands can go back to the start). With the speed trainer, each count-in has the speed of the pass that follows it.
- **Follow the music**: a scroll by hand still pauses it until your next Play. A new pass of a loop is no Play, so it stays paused across passes, also with **Every pass**.

#### Keep a loop in the note

- **The `loop:` line**: at the top of a `tab` or `score` block, it draws the block with that loop and **Loop** on. Nothing loads until you press Play. Write bars as printed on the score (`loop: 5-8`, `loop: 5` for one bar, `loop: 0` for a pickup bar) or a part's name (`loop: Chorus`, in any case; `loop: Chorus (2)` for its second time). A comment after the value is fine: `loop: 5-8 // the hard bit`.
- **A wrong value**: a message above the music says what to write, and the music still draws and plays: `loop: write bars such as 5-8, or a part name, got "8-5"`. For a name the song doesn't have, the message lists the names you can write. The value is the same in every language.
- **On a text tab**: a text tab has no parts, so only bars make a `loop:` line there. A label pasted from the web, such as `Loop: x4` at the start of the tab, stays part of the tab, as `Solo:` does.
- **Keep**: while **Loop** is on and the loop isn't the block's own `loop:` line, the chip has a **Keep** button ("Bars 5-8 · 3 Keep ×"). It writes the loop into the block: the part's name when you loop exactly that part, else its bars. It changes the `loop:` line that's there (its comment kept) or adds one at the top. The block is drawn again with that loop, so the music stops. The focus goes to **×** on the chip, and a screen reader says "Loop kept".
- **Undo**: in editing view, Keep moves the focus to **×** on the chip, so click in the text first: then Ctrl+Z (Cmd+Z) undoes it in one step. In reading view, select **Undo** in the notice ("Loop kept in the note: loop: 5-8"). Undo puts back that block only, while it's still where Keep wrote it. When the block changed or moved, a notice says so and the note stays as it is.
- **Callouts, lists and embeds**: Keep works on a block in a callout, in a list item and in an embedded note. In an embed, the line goes into the note that holds the block, with **Undo** in the notice.
- **No Keep**: for a range that starts or ends on a beat, or in the second time through a repeat, because a `loop:` line can't bring that loop back. Canvas cards have no Keep either.
- **Keep never removes the line**: when you clear the loop, delete the `loop:` line yourself.

#### Changes you'll notice

- **Loop with no range loops one bar**: on a piece with a position bar, **Loop** with no range now loops the bar where the music is (or where it starts, before the first Play). Before, it looped the whole piece. To loop more, drag over notes, drag a handle or press a part's loop icon. A short riff (under 8 bars, with no parts) still loops whole.
- **Bar numbers as printed**: every bar number you see or write is the one printed on the score: on the position bar, the parts, the chip, the handles and in the `loop:` line. A pickup bar is bar 0 (`loop: 0`), so after a pickup bar, `loop: 5` is the bar printed 5. A score that starts at another number (`\barNumber 10` in alphaTex, or a MusicXML measure number) counts from there. A text tab whose first bar is short starts with a pickup bar, so this is common.

#### Fixed

- **Setting lines on text tabs**: a plain-text tab under a `mute:`, `solo:`, `hand:` or `loop:` line lost that line, and every setting line under it, so the block played without them. Now every setting line at the top of a tab block reaches the player, on a text tab too, and **Edit as alphaTex** keeps them all.
- **Keep this view**: on a block with one of those lines above its `staves:` line, it wrote a second `staves:` line on top, and the block kept its old view. Now it changes the `staves:` line that's there. In live preview, on a block inside a callout, it wrote nothing and said it couldn't find the block. Now it writes the `staves:` line there too.
- **Quick taps in reading view**: with touch, quick taps on the controls of a player could switch the note to editing view, as a double tap does. Now the note stays in reading view for taps on the bar of every block and its panels, the position bar with its parts and handles, the fretboard that follows the music, the play-along player, and a chord, keyboard or fretboard diagram you tap to hear again. A double tap on the music of a tab or score, on text, or anywhere else still opens the editor. Checked with touch emulated on a computer, not yet on a phone or a tablet.
- **Count-in of tabs and scores**: Pause during the count-in made the next Play hang. Now it silences the rest of the count-in, and the next Play counts in again. After a Stop in a count-in, the next Play no longer waits a silent bar. A click in the music or a new speed during a count-in made the skipped notes sound all at once when the music started: now it takes effect when the count-in ends. Loop or Metronome pressed during a count-in no longer silences the rest of its clicks.
- **Settings panel near the top of a note**: it opened above the bar, with its first rows under Obsidian's tab bar and the note's header, where no click reached them. Now it opens below the bar when there's more room there, or scrolls inside the room it has. In live preview, with the bar near the top of the view, the lines after the block can still cut the panel short or hide it: scroll the note a little and it works.
- **Tempo control with the keyboard**: when −, + or the button that goes back to 100 % turns off at its limit while it has the focus, the focus moves to another button of the control. Before, it was lost to the page.

#### Other changes

- **In French too**: the new controls have their French texts: "Position dans le morceau", "Parties", "Mes. 5-8", "Effacer la boucle", "Montée en tempo", "Palier", "Passages par palier", "Au départ", "À chaque passage", "Garder" and "Boucle gardée". The notices of Keep are in French too ("Boucle gardée dans la note : loop: 5-8").

## [0.32.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.31.1...0.32.0) (2026-12-19)

Music Practice gives the metronome seven sounds, an accent pattern and silent bars, and the sound you pick now clicks wherever the plugin clicks. Tabs and scores with several tracks get a track mixer, and tabs and scores get a fretboard that lights the notes as you hear them. It bundles music-notation 0.29.0, the library that draws and plays the blocks.

#### Metronome sounds

- **Seven sounds**: Beep (the default, the click you had before), Wood block, Rim click, Cowbell, Closed hi-hat, Soft tick and Low drum. Pick one in **Settings → Metronome → Sound** or in the menu of the metronome view. A new choice plays two bars, so you hear it before you keep it.
- **Same level**: every sound is about as loud as the beep. None goes past full scale, even at the top volume and 300 BPM in sixteenths.
- **Accent, beat, subdivision and count-in**: in every sound, they differ by pitch or tone, not only by level. **Accent volume** (1 by default) and **Subdivision volume** (0.35 by default) set those clicks as a share of the volume. Beats play at 0.7, as before.
- **Low drum**: for late evenings, and for a bass that hides high sounds. A laptop or a phone plays enough of it to tell the accent from the beat.
- **Nothing to download**: the plugin makes the sounds as they play.

#### Accent pattern and silent bars

- **Accent pattern**: each beat in the metronome view is a button. Select it to go from accent to normal to silent, and back to accent. With the keyboard, Space or Enter changes a beat and the arrow keys move between beats, and a screen reader says the new state ("Beat 2: normal"). A 7/8 counted 2+2+3 is 7 beats with accents on 1, 3 and 5. A backbeat is 4 beats with 1 and 3 silent, 2 and 4 accented.
- **Kept for each number of beats**: your 7/8 pattern stays when you go back to 4/4 and again to 7. The subdivisions and the count-in always click.
- **The dots and the flash follow the pattern**: a beat you made normal or silent never shows as an accent, and a silent beat doesn't flash. **Flash** now shows every accented beat in another color. Before, only beat one.
- **Silent bars**: tick **Silent bars**, then set **Bars played** and **Bars of silence** (3 and 1 by default). The metronome plays 3 bars, then stays silent for 1, again and again. Keep the time on your own, and hear if you're still with it when the click comes back. During a silent bar, the dots go pale, the view says "Silent bar: keep the time", and the flash stays off.
- **On a touch screen**: the beat buttons are large enough for a finger, and the row wraps when the beats don't fit.

#### One click sound everywhere

- **Where it clicks**: the sound you pick now also plays the count-in of the play-along player, the 3, 2, 1 of the chord change drill (it was silent), the backing loop, the count-in of strumming patterns, and the click and count-in of picking patterns, progressions and chord charts. Before, the backing loop and the blocks played the library's own tick.
- **With every Sound**: it works with the sound pack, the built-in soundfont and the light synthesizer (**Settings → Playback → Sound**), in time with the chords.
- **Its volume**: in the backing loop and the blocks, the click plays at the volume of **Settings → Playback**, about as loud as the old tick and under the notes. The count-in stays a little louder than the first click of the bar.
- **A busy computer**: when the computer is very busy, a click can be left out for a moment. The notes go on.
- **Tabs and scores keep their own click**: the metronome and the count-in of tabs and scores don't change with the Sound setting. The setting's text and the guide say so.

#### Tabs and scores: tracks and a fretboard

- **Tracks**: a tab or a score with more than one track (a guitar, a bass, drums) has a **Tracks** button on its bar, after **Metronome**. It opens a panel with a row for each track: its name and its instrument, then **Show**, **Mute**, **Solo**, **Play along** and a level. **Show** draws the track or not, and a hidden track still plays. A track you don't hear says "Not heard" and is dimmed.
- **Play along**: makes this track silent and lets you hear all the others, so you play the part yourself with the band. A second press gives back the mutes and solos you had before.
- **One track at a time**: select a track's name to draw that track alone. A bass then draws as a 4-string tab. The other tracks still play.
- **How a block starts**: `mute: 2` and `solo: 1 3` lines in the block set the tracks at the start (track numbers from 1). A track muted or in solo in a Guitar Pro file starts that way too. A dot on **Tracks** shows that something differs from the block, and the panel has its own **Reset**. The Reset of **Settings** doesn't change the tracks.
- **Fretboard**: shows a neck above the bar and lights the notes as you hear them, with their names and, when the score has them, the fingers. It follows the track you picked in **Tracks**, also when that track is muted: mute the guitar, play it yourself, and see where the notes are. Without a pick, it follows the first track with strings. A bass shows 4 strings and a 7-string guitar 7, with the track's own tuning and capo. A piano track gets **Keyboard** instead. Drums get neither.
- **Lit notes**: a new row in the **Settings** panel. **This beat** lights what sounds now. **Whole bar** also shows the other notes of the bar, dimmed, so you see where the hand goes before the notes come.
- **In time with what you hear**: the fretboard lights a note after the delay of your sound output, so the light comes with the sound. Paused, stopped or before the first Play, it shows the notes where the music is.
- **Left-handed**: **Settings → Notation blocks → Left-handed** now also mirrors the fretboard of tabs and scores, with the nut on the right. A `hand: left` or `hand: right` line in the block wins. When you change the setting, the tabs and scores on screen are drawn again: what plays stops, and an open fretboard closes.
- **The bar**: Play, Stop, Loop, Metronome, Tracks, Fretboard, the tempo, the time, Settings and Full screen, then Export and Save BPM. As before, nothing loads until the first Play, so you can set the tracks first.

#### Named tunings

- **33 more names**: `tuning:` now reads 50 named tunings. Among the new ones: 7- and 8-string standard, the baritone ukulele, C#, C, B and A standard, more drop tunings, open E, D, G, A and F minor, sus tunings, all fourths, major and minor thirds, new standard and Nashville. The names that worked before give the same notes.
- **Written your way**: a name reads in any case, with or without spaces and hyphens, with `#` or `b` (`drop Db` is Drop C#), and in French (`Open de sol`, `Un ton plus bas`).
- **Did you mean**: a name that doesn't read gets the nearest names in its message: "Unknown tuning "opne d". Did you mean Open D?"
- **Tune by ear**: a `fretboard` block with only a `tuning:` line draws the open strings, with the tuning's name as its title. Play plays them one after the other, from the lowest. `caption: tuning` says what to change from standard tuning, string by string.
- **Two names, one choice**: `Open A` stays E A E A C# E, as slide players tune it. E A C# E A E is `Open A, low third`. The library's guide lists each tuning with its notes, its other names and the strings it needs.

#### Fixed

- **Loops with wireless headphones**: with a sound output that has a long delay, the second pass of a looped strumming pattern, picking pattern, progression or chord chart came late by about that delay. Now it comes on time, and Play no longer shows the spinner while the sound is on its way.

#### Other changes

- **In French too**: the metronome's sounds, the accent pattern, the silent bars and the new settings have their French texts. On the bar of tabs and scores: "Pistes", "Inaudible", "Manche", "Clavier", "Notes allumées", "Ce temps" and "Toute la mesure".

## [0.31.1](https://github.com/dsebastien/obsidian-music-practice/compare/0.31.0...0.31.1) (2026-12-17)

Music Practice fixes two problems with tabs: Text in full screen, and the colors of a tab in a separate window after a change of theme.

#### Fixed

- **Text in full screen**: on a plain-text tab in full screen, **Text** now leaves full screen first, then shows the text, with the keyboard focus on **Show as tab**. Before, the window stayed in full screen, **Show as tab** did not answer, and only Escape got out. It also works where full screen means that the tab covers the window, as on an iPhone.
- **Theme in a separate window**: after you change the theme, a tab in a note that you opened in its own window takes the new colors. Before, it kept the colors of the old theme. A tab that plays keeps playing.

## [0.31.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.30.2...0.31.0) (2026-12-17)

Music Practice gives tabs and scores a new player bar. What you use while you play stays on the bar, and the options you change less often move to a Settings panel. On every bar, Play now shows that the sounds load, and the buttons are larger. It bundles music-notation 0.28.1, the library that draws and plays the blocks.

#### The player bar of tabs and scores

- **On the bar**: Play (the round button, Pause while it plays), Stop, Loop, Metronome, the tempo, the time, **Settings** and **Full screen**. **Export** stays there, and so does **Save BPM** in a learning note. Before, the view, Note names, Follow the music and Count-in were buttons on the bar too.
- **Settings**: opens a small panel over the music, with each option named in words: the view (**Tab**, **Score** or **Both**, with **Keep this view** in a note), **Note names**, **Follow the music** and **Count-in**. A plain-text tab also has **Text** next to the views. Drums and piano have no tablature, so their panel has no view.
- **Reset**: the link at the bottom of the panel goes back to what the block and your settings say. A dot on the Settings button shows that something differs from the block. When nothing differs, Reset is off.
- **Follow the music**: a scroll by hand still pauses it, and the panel now says "paused" until the next Play.
- **Keyboard and screen readers**: with the keyboard, the panel opens on its first row, and Space or Enter changes a row. Escape, or a click outside, closes it. A screen reader reads each row with its name and its state.
- **Full screen and narrow notes**: the panel opens over the music in full screen too. In a narrow note, the Settings button shows its icon only.

#### Before the first Play

- **The length of the piece**: the time shows how long the music lasts as soon as it's drawn, at the tempo set ("0:00 / 0:23"). Before, it read 0:00 / 0:00 until the first Play.
- **Start where you want**: before the first Play, click a note to start there, or drag over notes to play only that range. The mark has the colors of the cursor and the selection you see while the music plays, the time says where it starts, and the tempo shows the tempo at that point.
- **Nothing loads yet**: as before, the sounds load at the first Play, not when the tab is drawn.

#### Play on every bar

- **Play shows that the sounds load**: the first Play waits for its sounds, and that can take a while. On every bar (diagrams, strumming and picking patterns, progressions, chord charts, tabs and scores), Play shows a spinner while they load, and its title says "Loading the sounds…". It shows only after 150 ms, so sounds already loaded never flash it, and the spinner stays still when your system asks for reduced motion.
- **Cancel the start**: a second click on Play, or Stop, cancels. The sounds go on loading, so the next Play starts quickly. Before, two quick clicks on Play under a tab could start the music and pause it at once.
- **Play stands out**: Play is a round button filled with your accent color, with a white icon. It stays easy to see with any accent color, on a light or a dark theme, and you have nothing to set.
- **Larger buttons**: the buttons and menus of the bars are 24 px with a mouse (they were 18 px, and Play is 28 px) and 44 px on a touch screen. Sliders get a 44 px tall touch area.
- **Clear states**: a pressed button (Loop, Metronome, a choice in the Settings panel) shows a ring and a light tint, and keyboard focus shows a clear outline. A slider's thumb takes Play's color, so a very dark or very light accent no longer hides it.

#### Fixed

- **Turning the plugin off and on**: with a note of tabs open, the developer console no longer shows an error for each tab.
- **Theme changes**: open tabs take the colors of the new theme at once. Before, they stayed pale on a light theme until you opened the note again. A tab that plays keeps playing.
- **Text and Show as tab**: **Text** closes the Settings panel and puts the keyboard focus on **Show as tab**, under the text. **Show as tab** gives it back to the Settings button. Before, the focus fell to the page.
- **Keep this view**: the tab is drawn again, and the focus goes to its Settings button. Before, it fell to the page.

#### Other changes

- **In French too**: the Settings button reads "Réglages", the Reset link "Réinitialiser", and Play says "Chargement des sons…" while the sounds load.
- **Chord theory update**: the library's chord theory got an update. Nothing changes for you.

## [0.30.2](https://github.com/dsebastien/obsidian-music-practice/compare/0.30.1...0.30.2) (2026-12-15)

### Fixed

- Lists keep their bullets when you export a note to PDF. The plugin's styles reset some of Obsidian's own styles. Now they apply only to the plugin itself.
- The "What's new" tab has its layout back.

## [0.30.1](https://github.com/dsebastien/obsidian-music-practice/compare/0.30.0...0.30.1) (2026-11-30)

Music Practice now reads chords written the lead sheet way, with "mi" for minor and "ma" for major. It bundles music-notation 0.26.1, the library that draws and plays the blocks.

#### Lead sheet spellings

- **Cmi7, Cma7 and CMI7**: lead sheets and fake books write minor as "mi" and major as "ma", in capitals too. Chords written this way now draw and play in blocks like the other spellings.
- **Identify this chord**: when a chord note has no chord symbol, frets or pitches, the command reads the note's name. Before, a note named "Cmi" got nothing, and a note named "Cmi7" got "mi7" in its `chord_quality` property. Now Cmi7 gets "Minor 7", Cma7 "Major 7" and Cmi7b5 "Minor 7 flat 5", the same as Cm7, Cmaj7 and Cm7b5. Cmin7b5 reads too. The chord symbol stays as written.
- **In solfège, notes take a capital**: "Do Mi" is two notes, C and E. "Do mi" reads as C minor, and "Do mi7" as C minor 7.

#### Other changes

- **Chord theory update**: the library now uses tonal 6.8.0 for its chord theory. Nothing else changes for you.

## [0.30.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.29.0...0.30.0) (2026-11-24)

Everything Music Practice plays now sounds in a light room, and a hard strum is no longer cut flat. Four new settings in **Settings → Playback**, right after **Volume**, set the room or turn it off, and add an amplifier to the two electric guitars. The room and the amplifier come from music-notation 0.26.0, the library the plugin bundles. There's nothing to download: the room is computed as the notes play.

#### The room

- **Everything sounds in one room**: chord, keyboard and fretboard diagrams, strumming and picking patterns, progressions, chord charts, tabs and scores, the backing loop, **Play this chord or scale** and the note drill's sounds all play in the same small room. Before, the notes went straight to the speakers. The room is the same with the sound pack, the built-in soundfont and the light synthesizer.
- **Light by default**: the room sits 18 dB under the notes, so don't expect a big change. Listen at the end of a strum, or between two notes.
- **Loud strums are no longer cut flat**: after the room, the sound goes through a soft ceiling. Sound under 0.9 of full scale passes unchanged. Louder sound, like a hard strum on six strings or several things playing at once, bends toward full scale and never goes past it. It isn't a compressor.
- **Room level**: from 0 to 100, 12.5 by default. How loud the room is against the notes.
- **Room length**: how long the room rings, in seconds, from 0.2 (a small room) to 3 (a hall), 1.2 by default.
- **What doesn't change**: the metronome's click and the play-along recording don't go through the room.

#### Turn the room off

- **Room level at 0**: with no amplifier on either, the plugin plays exactly as before this release. No room, no ceiling, and no room is computed at all.
- **On a slow device**: if the sound stutters, set **Room level** to 0.
- **With an amplifier on**: at 0, the room is silent, but the ceiling stays.

#### The amplifier

- **For the two electric guitars**: **Amplifier cabinet** and **Amplifier drive** change only the **Clean electric** and **Overdriven electric** guitars, chosen in **Settings → Playback → Guitar sound**, with a note's `guitar_sound` property or with a block's `guitar:` line. The steel-string and classical guitars, the piano, and tabs and scores (which keep the instruments of their tracks) never go through it.
- **Off by default**: the cabinet is off and the drive is 0, so the electric guitars get no amplifier until you turn one on.
- **Amplifier cabinet**: a speaker cabinet's sound: less deep bass and less fizz, more mids.
- **Amplifier drive**: from 0 to 100, how hard the amplifier is driven. The drive is matched in level: more drive changes the tone, not the loudness.

#### When you hear a change

- **At the next Play**: a change of any of the four settings is heard at the next Play, and nothing on screen is drawn again. A diagram that loops takes it at its next pass. A tab or a score takes it when it starts to play: press Pause or Stop, then Play.

#### Other changes

- **In French too**: the new settings are translated. They read "Niveau de la reverb", "Durée de la reverb", "Baffle de l'ampli" and "Gain de l'ampli".

## [0.29.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.28.0...0.29.0) (2026-11-18)

**Simplify this chart** is a new command: on a note with a chord chart, it says which chords have an easier one and which capo gives the most open shapes, then switches them on in the chart or writes a simpler copy below it. The play bars get two things from music-notation 0.25.0, the library the plugin bundles: a **Simplify** switch on guitar charts, and the four guitars in the **Sound** menu.

#### Simplify this chart

- **What the window says**: on a note with a chord chart (a `chords` block), the command lists the chords that have an easier one ("Easier chords: Cmaj9 → Cmaj7, G5 → G, E9 → E7") and the best capo, with the shapes to play. For Bb, Eb, F and Gm: "Best capo: fret 3. Play G, C, D, Em (4 of 4 open shapes)." Under it, a preview of the chart with both on (#68).
- **Switch on in the chart**: writes `{simplify}` and `{capo: auto}` at the top of the block, each one only when it helps. The chart then draws and plays its easier version, and the chords you wrote stay in the block.
- **Insert a simpler copy**: adds a new chart below the first one, written out: the easier chords in the lyrics, or the capo's shapes with a `{capo: 3}` line. The original chart doesn't change.
- **Only when it's easier**: a chord changes only when a plainer chord of its family is easier to play. Am7 stays, because its open shape is easier than Am.
- **In the chart's own naming**: the window names the chords as the chart draws them, in its `{naming: …}` line, else in **Settings → Notation blocks → Note names**. The copy keeps the chart's naming, so a chord that changes is written in it.
- **Several charts, piano charts, a capo already there**: a note with several charts gets a list to pick one. A piano chart has nothing to offer: "Easier chords and the best capo are for guitar charts." A chart with its own capo (`{capo: 2}`) already holds the shapes you play, so the window looks for no other capo.

#### Play bars

- **The Simplify switch**: the bar of a guitar chart gets a **Simplify** switch when one of its chords has an easier one. One click shows the easier chords in the lyrics and in the chords used row, and the switch reads **Simplified**. A second click brings back the chords as written. Nothing is written in the note.
- **Easier charts by hand**: you can write `{simplify}` and `{capo: auto}` in a chart yourself, without the command. With both, `[Bbmaj9]One [Eb]two [F]three [Gm]four` draws Gmaj7, C, D and Em, with a capo on fret 3.
- **Four guitars in the Sound menu**: the **Sound** menu on the bars of diagrams, strumming and picking patterns, progressions and charts lists "Guitar (steel)", "Guitar (nylon)", "Guitar (clean)", "Guitar (overdrive)" and "Piano". In 0.27.0, it still offered only guitar and piano.
- **It shows what plays**: the menu shows the guitar in effect, from the block's `guitar:` line, else the note's `guitar_sound` property, else **Settings → Playback → Guitar sound**. A guitar you pick there plays for that block until the note is drawn again, and it changes neither the setting nor the note.

#### Other changes

- **In French too**: the new texts are translated. The command reads "Simplifier cette grille", the switch "Simplifier" and "Simplifié", and the Sound menu "Guitare (folk)", "Guitare (classique)", "Guitare (son clair)" and "Guitare (son saturé)".

## [0.28.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.27.0...0.28.0) (2026-11-17)

**Identify this chord** now reads a chord note's name. A note made from a template, with a name like "A Minor 7 - Open" and empty properties, gets its chord and its shape in one click.

#### Identify this chord

- **From the note's name**: on a chord note with no chord symbol, no frets and no pitches, the command reads the note's name. "A Minor 7 - Open" gives the symbol Am7, its root, quality and alias, and the shape Open (#119).
- **One click on guitar and piano**: the click window opens, with the name's chord above the drawing ("The note's name says A Minor 7 (Am7), with the shape Open.") and the button **Name it Am7, from the note's name**. The button has the focus, so Enter names the note too. You can still click the notes instead: the chord and the frets or keys are written, and the name's shape too when they make the name's chord. Other instruments have no click window: there, the name applies at once.
- **The names it reads**: the chord alone ("Am7", "A Minor 7"), the chord, a dash and the shape ("A Minor 7 - Open"), or the shape in brackets when the note type lists it ("A Minor 7 (Open)"). The chord can be a symbol or words, in any case, with its root stuck to its quality too ("AMinor 7 - Open"). The type's prefix and suffix are left out ("A Minor 7 - Open (Guitar Chord)").
- **What it leaves alone**: the shape is written only when the note type has the shape property and the note has no shape yet. Frets or pitches on the note come first: then the name isn't read. Nothing is renamed.

#### Other changes

- **In French too**: the new texts are translated. The button reads "Nommer Am7, d'après le nom de la note".

## [0.27.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.26.0...0.27.0) (2026-11-17)

Music Practice can now play better recorded instruments: the sound pack, GeneralUser GS, is an optional download in the settings. You can also choose the guitar that plays your diagrams, for all your notes, for one note or for one block. The guitar choice comes from music-notation 0.24.0.

#### Sound

- **Sound pack**: **Settings → Playback → Sound pack** downloads better recorded instruments, GeneralUser GS 2.0.3 by S. Christian Collins, cut into one small file per instrument: 132 files, 14.9 MB in all. Chords, scales, strumming and picking patterns, progressions, chord charts, tabs and scores then play with it, and a score loads only the instruments it uses (#100).
- **Nothing is downloaded without your click**: the files come from jsDelivr (`cdn.jsdelivr.net`) only when you click **Download**. Each file is checked (its size and SHA-256 hash) before it's saved in the plugin's own folder, and a file that doesn't match is refused. A download that stopped (no network, **Cancel**) goes on from where it stopped. **Remove** deletes the files. This is the only time the plugin uses the network, and the README says so in its Network use section.
- **Without the pack, nothing changes**: the plugin plays offline with the built-in soundfont, as before. The pack's files are not in `main.js`, so the plugin doesn't get bigger.
- **One download per device**: Obsidian Sync doesn't sync the plugin's `sounds` folder, so download the pack on each device where you want it. Other sync tools and Git do copy it. On a device without the files, the built-in soundfont plays and a notice says so once. On a phone or a tablet, the row also shows the size, with the advice to download on Wi-Fi.
- **Sound has three values**: **Settings → Playback → Sound** offers **Sound pack (GeneralUser GS)**, **Built-in soundfont** (the old **Soundfont**, still the default) and **Light synthesizer**. A finished download switches Sound to the pack, and **Remove** switches it back to the built-in soundfont. Tabs and scores play the pack or the built-in soundfont, never the light synthesizer. When Sound changes, the diagrams, tabs and scores on screen are drawn again with the new sound, and what was playing stops.
- **A block can choose its sound**: the plugin now reads a block's `engine:` line: `engine: generaluser` (the sound pack), `engine: sonivox` (the built-in soundfont) or `engine: light` (the light synthesizer). In a tab or a score, write it among the settings lines at the top; in a chord chart, as a directive (`{engine: light}`). The block's line comes before the Sound setting. Without the pack, `engine: generaluser` plays the built-in soundfont.

#### Guitar sound

- **Four guitars**: **Settings → Playback → Guitar sound** chooses the guitar that plays chord diagrams, fretboards, strumming and picking patterns, progressions and chord charts: **Steel-string acoustic** (the default, the guitar you heard so far), **Nylon-string classical**, **Clean electric** or **Overdriven electric**. A change is heard at the next Play, and nothing on screen is drawn again (#108).
- **A guitar for one note**: a note can name its own guitar with its `guitar_sound` property: `steel`, `nylon`, `clean` or `overdrive`. A classical piece's note with `guitar_sound: nylon` plays all its blocks on the nylon guitar, and so do **Play this chord or scale** and **Practice this progression in time** for that note. As for the other properties, you can rename it in **Settings → Property names**.
- **A guitar for one block**: a `guitar:` line chooses for one block (`guitar: nylon`, or `{guitar: nylon}` in a chord chart), and a wrong value shows a message in the block. The order, first wins: the block's line, the note's property, the setting.
- **Only the guitar changes**: keyboards and piano chords still play the piano, the bar's sound menu still offers guitar and piano, and tabs and scores keep the instruments of their tracks. It works with every Sound: with the sound pack, each guitar is one of its recorded instruments; with the built-in soundfont, that soundfont's guitar; the light synthesizer has its own version of each. The guitars play as they are, with no effects (no amplifier, no reverb).

#### Other changes

- **In French too**: the new settings are translated: "Pack de sons", "Son de guitare" and its four guitars, "Folk (cordes acier)", "Classique (cordes nylon)", "Électrique, son clair" and "Électrique, son saturé".

## [0.26.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.25.1...0.26.0) (2026-11-16)

Music Practice now follows Obsidian's language, and French is the first translation. The notation blocks speak French too, and tabs and scores can follow the music, fit on one line and show the names of their notes. These come from music-notation 0.23.0 and 0.23.1.

#### Languages

- **French**: when Obsidian is in French, the plugin is in French too, and so are the notation blocks. Every other language shows it in English. There is no setting for it: change the language in Obsidian's **Settings → General → Language**, then restart Obsidian (#112, #50).
- **What's in French**: the command names, the settings tab, the Log practice dialog, practice plans, the timer, the metronome, the ear-training and note drills, the practice panel and views, play-along, the backing loop, the import dialogs, the notices and error messages, the tooltips and the texts for screen readers.
- **The notation blocks in French**: the bars under the blocks (Play, Loop, Count-in, Metronome, the tempo, Copy as image, Full screen, Follow the music, Note names), the Tab / Score / Both and Guitar / Piano switches, the playback choices, the texts for screen readers and the messages a block shows when its text has a mistake.
- **What stays in English, on purpose**: the block syntax (`chord`, `chords`, `tab` and their keywords), the property names in your notes, and the values the plugin stores in your notes (chord roots and qualities, scale types, drill kinds, tags). Only what you see is translated, so a note written in a French vault works in any vault, in any language. In the blocks, note names in letters, chord symbols, scale names inside titles, and what a message quotes from your text or tells you to write stay in English too.
- **Your own words don't change**: your level names, your rubric lines and the activity name in the settings are your data, so they stay as you typed them. The headings the plugin writes into your notes don't change either.
- **French wording, checked against real players**: the French texts use the words French-speaking guitarists and teachers use. A strumming pattern is a "rythmique", a scale box is a "position", the speed trainer is "Montée en tempo", Practice next is "Que pratiquer ensuite" and the current focus is "Focus actuel" everywhere. Picking, fingerpicking, power chord, swing, feeling and tap tempo stay in English, as French players say them.
- **The user guide and the README** stay in English for now.
- **A French wording looks wrong or odd?** Report it in the [GitHub issues](https://github.com/dsebastien/obsidian-music-practice/issues).

#### Tabs and scores

- **Follow the music**: a new button on the bar under a tab or a score (a target icon). It's off by default. Turn it on, and the note scrolls by itself while the music plays, by the smallest step that keeps the line that plays, and the next one, in view. A scroll by hand pauses it: the button stays on, dim, until the next Play or a click on it. In full screen the score follows by default, and the same button turns that off and on there.
- **Tabs on one line**: `layout: line` at the top of a `tab` or `score` block draws the music on one line that scrolls sideways under the cursor, in its own area. It follows the music by default. Good for a riff or an exercise you loop.
- **Note names on tabs and scores**: `names: on` at the top of a `tab` or `score` block writes the name of every note above the tablature. A chord's names are stacked in the order of the strings. The new **Note names** button (a letter A) turns them on and off while you read. The names follow **Settings → Notation blocks → Note names** (letters, solfège or German), as the diagrams do. Rests, tied notes, dead notes and drums have no name.

#### Fixes

- **The line with the mistake, in French too**: when a tab or a score has a mistake, the faulty line is still marked in the block text under the message, whatever the language. The plugin no longer reads the line number out of the English message.

#### Other changes

- **Lists in messages**: a list of three or more names in a message now reads "A, B, and C", in English too.

## [0.25.1](https://github.com/dsebastien/obsidian-music-practice/compare/0.25.0...0.25.1) (2026-11-16)

A fix for the tempo control of 0.25.0. From music-notation 0.22.1.

#### Fixes

- **Fixed: the tempo field cut off three-digit tempos**: in the bar under a tab or a score, the tempo field was too narrow for three digits, so 100 BPM showed as "10"; it now shows the whole number. From music-notation 0.22.1.

## [0.25.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.24.0...0.25.0) (2026-11-16)

You can now set the tempo of tabs and scores in BPM, and renamed properties reach the empty blocks. From music-notation 0.22.0.

#### Tabs and scores

- **Tempo in BPM**: the speed slider of the bar under a tab or a score is now a tempo control, such as "− 60 BPM + · 71 %". It shows the tempo the music plays at (the score's tempo times the speed), with the speed in percent next to it, dim.
- − and + step by 1 BPM. Type a number and press Enter, or step with the Up and Down arrow keys; Escape gives the value back. A click on the percent goes back to 100 %.
- The unit button switches to percent, where − and + step by 5 %. The range is the same as before: 25 to 150 % of the written tempo.
- When the score changes tempo, the BPM follows the bar that plays. A score without a tempo shows percent only.
- New setting, **Settings → Playback → Tab tempo**: BPM (the default) or Percent, the unit the bar shows first. The unit button on a bar saves your choice there, so the scores drawn after that start with it.

#### Property names

- When you rename a chord's root or quality, or a strumming or picking pattern property (pattern, time signature, feel, current BPM, picking pattern) in **Settings → Property names**, the empty blocks now read the new names too. Before, those names didn't reach them.

#### Fixes

- The circle of fifths shows the whole outline of the chord that plays. Other cells covered part of it.
- A chord note without `chord_symbol` draws the chord its `chord_root` and `chord_quality` name: "A" and "Minor 7" give Am7 (music-notation #132). Notes made from the Obsidian Starter Kit's chord and arpeggio templates, which leave `chord_symbol` empty, now draw their chord.

## [0.24.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.23.0...0.24.0) (2026-11-16)

Every block now has a full screen mode, and tabs and scores make better use of the screen. From music-notation 0.21.0.

#### Full screen on every block

- **Full screen**: a new button at the end of the bar under each block, after **Copy as image**. Chord diagrams, keyboards, fretboards, the circle of fifths, strumming and picking patterns, progressions and chord charts get it; tabs and scores had it since 0.23.0.
- The block grows to the largest size that fits your screen, in width and in height, centered. The bar stays at the bottom, at its usual size. A block too long to fit at any size, such as a long chord chart, is shown up to 1.5 times larger and scrolls.
- The space bar plays and pauses, wherever the focus is (in a text field, Space still types a space).
- More room on the sides, and rows of diagrams are centered.
- Escape, or the button again, takes you back to the note, right where you were.

#### Tabs and scores

- In full screen, the last line is stretched to the full width. A short score is drawn larger, step by step, as long as it still fits, so a one-bar score fills the width. A long score keeps its size.

#### Bars

- The sliders are a little narrower, so a bar fits on one line more often.

## [0.23.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.22.1...0.23.0) (2026-11-15)

Tabs and scores get a full screen mode, and a click on a chord diagram no longer sends the note to its end. From music-notation 0.20.0.

#### Tabs and scores

- **Full screen**: a new button at the end of the player bar. The music is drawn again at the width of your screen, so a wide screen shows many more bars on a line and several lines at once.
- In full screen, you can scroll by hand, and the music follows the bar that plays on its own. Scroll by hand and it stops following until your next **Play**. Escape takes you back to the note, right where you were.

#### Fixes

- In a note with a tab or a score, the first click on a chord diagram could scroll the note to its end. It no longer moves the page (#109).

## [0.22.1](https://github.com/dsebastien/obsidian-music-practice/compare/0.22.0...0.22.1) (2026-11-10)

Tabs and scores now use alphaTab 1.9.0, through music-notation 0.19.1.

#### Tabs and scores

- alphaTab 1.9.0: notes are spaced a little tighter, bar numbers sit at the start of each line, and hammer-on, pull-off and slide labels are placed above the staff. Playback, the bar, Export and Guitar Pro files work as before.
- If another plugin in your vault loads its own alphaTab, it must be 1.9.0 too, as before with 1.8.4.

## [0.22.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.21.0...0.22.0) (2026-11-10)

Save a diagram or a whole block as a PNG or SVG file: right-click it, and it goes into your attachments or a folder you choose, with an optional link after the block. Also a clearer ear training question.

#### Save diagrams as images

- Right-click a diagram (long-press on a phone): **Save diagram as PNG** or **Save diagram as SVG**, with its title and captions, in your theme's colors on its background. On a block with several diagrams, **Save block as PNG** and **Save block as SVG** save the whole block (#51).
- Chord diagrams, keyboards, fretboards, chord charts, strumming and picking patterns, progressions and the circle of fifths, with playback on or off. Not tabs and scores.
- The file is named after the note and the diagram (`Wonderwall - Em7.png`; sharps spelled out) and goes where Obsidian puts the note's attachments, or in **Settings → Notation blocks → Diagram images folder**.
- **Embed saved images** (off by default) puts a link to the file right after the block.

#### Ear training

- The question is easier to read: **Play again** (or R) is the main button, with **Key** for degrees and **Show me** set apart, and the answers are large buttons in a grid. All seven degrees fit on one row.

## [0.21.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.20.0...0.21.0) (2026-11-10)

Ear training: hear an interval, a chord, a scale or a scale degree and name it, with your weak spots asked most and a guided start. Also Copy as image on every block, root marks you can tell without colors, formulas under diagrams, and descriptions for screen readers. From music-notation 0.19.0.

#### Ear training

Run **Ear training: intervals, chords, scales and degrees**, or **Drill** then **Ear training** in the practice panel (#72).

- **Intervals by ear** (up, down or together, up to two octaves), **Chords by ear** (block or arpeggio), **Scales by ear** (scales and modes) and **Degrees by ear** (a cadence sets the key, then name the degree of one note).
- Piano or guitar sound. **Play again** (or R), **Key** for degrees, and **Show me**, which counts as a miss.
- **Guided** (on by default): start with two items and get the next one once you know them all. Ear training has its own **Fast answer** time, 4 seconds by default, as naming what you hear takes longer.
- As in the other drills: 20 questions, your weak spots asked most, and the map of your weak spots when you save. The drill notes are music exercise notes (`type/music/exercise`) with `exercise_kind: Ear training`; they use four new `drill_kind` values, `Intervals by ear`, `Chords by ear`, `Scales by ear` and `Degrees by ear`: add them, and `drill_kind`, `drill_setting` and `drill_stats`, to your music exercise type.
- With playback off (**Settings → Playback**), ear training can't start.

#### Diagrams

- **Copy as image**: a button on the bar under each block copies the selected diagram (Shift+click: the whole block) as a picture, with its title and captions, to paste in a chat or a document. With playback off, each block gets a small bar with only this button (#11 in music-notation).
- **Settings → Notation blocks → Root marks**: **Color and shape** draws the root as a square dot, a square ring on an open string and a small square on its key, so you can tell it without seeing colors. Drills follow it. A block can say `root-mark: shape` (#14 in music-notation).
- `caption: formula` under a chord or scale: its notes, its formula (1 b3 5 b7), the other ways to write it, and a scale's steps. `caption: fingering, formula` gives both (#52 in music-notation).
- Screen readers read a description of each diagram: the fingering, the keys and the root, or the notes string by string.
- On a phone, the drill setup shows one field per line.

## [0.20.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.19.0...0.20.0) (2026-11-10)

Drills by ear: hear a note, then find it on the fretboard or the keyboard. Also tabs and scores with the same play bar as every other block, fingering in words under the chords of a progression, and the usual names for two seventh chords. From music-notation 0.18.1.

#### Drills by ear

Run **Drill notes, chords or scales** and pick **Fretboard by ear** or **Keyboard by ear** (#91).

- A note sounds; click where it is on the neck or the keys. **Play again** (or R) plays it again, and **Reference** plays a reference note.
- By default any octave of the note is right. Turn on **Exact octave** to ask for the very note you heard, and **Reference note first** to hear C4 (or the lowest note of your strings and frets) before each question.
- As in the other drills: 20 questions, your weak spots asked most, and the map of your weak spots on the drill's note when you save. The drill notes use two new `drill_kind` values, `Fretboard by ear` and `Keyboard by ear`: add them to your guitar and piano exercise types.
- With playback off (**Settings → Playback**), drills by ear can't start.

#### Also new

- **Tabs and scores**: their play bar now looks and works like the other bars: the same buttons, the speed with its value ("100 %"), always shown below the score. It has no volume slider anymore: tabs and scores play at **Settings → Playback → Volume**, and a change is heard at once.
- **Fingering in words under a progression**: `caption: fingering` in a `progression` block writes how to play each chord, in the voicing the progression picked.
- **Usual chord names**: harmonize and numerals write Am(maj7) and `i(maj7)`, C+maj7 and `bIII+maj7`, as method books do. Your progressions still read the old spellings.
- **Chord change tips** in drop D and other tunings with two strings of one name say "the 4th string (D)".

#### Fixed

- The options of the new drills showed as empty boxes; they are checkboxes now.

## [0.19.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.18.0...0.19.0) (2026-11-09)

Note names in solfège or German for every diagram and drill, a capo chord named by its sound, and a volume you can change while the music plays. From music-notation 0.17.0.

#### Note names: letters, solfège or German

**Settings → Notation → Note names**: Letters (C D E), Solfège (Do Ré Mi) or German (H for B, B for B flat).

- Every diagram follows it: titles, dots, keys, string names, chord charts, progressions and the circle of fifths. A block with its own `naming:` line keeps it.
- The drills too: the questions ("Find Do on string 5"), the note buttons, the chord and scale choices, the answer ("It was La♯.") and the map of your weak spots. So do the fretboard and keyboard you click in Add a learning note, and the titles in Easiest way and Triads.
- Only the display changes. Your blocks are read as you wrote them, and note titles, properties and drill notes stay in letters, so nothing in your vault changes (#92).

#### Also new

- **A capo chord named by its sound**: `sounds: title` in a chord block titles an Em shape with `capo: 3` "Gm (Em shape)".
- **Volume, at once**: a change of **Settings → Playback → Volume** is heard right away, in what plays too: diagrams, patterns, progressions, charts and the backing loop. Before, it was heard from the next play or loop pass, and a change stopped what played (#95).
- **Phones**: keyboard drills start on one octave (C4-B4) on a phone, so the keys are large enough to tap; the clickable fretboards and keyboards are larger on touch screens, and a tap on them no longer moves the note's cursor (#94).

#### Fixed

- Blocks with their own `naming: solfege` or `naming: german` line are read right for your drills, the key of a piece and the backing loop. Before, "Do Fa Sol7" gave only "Do", read as D diminished (#93).
- With `naming: solfege`, "Do major" draws the C major scale, not an arpeggio, and `scale: Ré minor` works.
- Tabs and scores no longer scroll the page when you press Play.

## [0.18.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.17.0...0.18.0) (2026-11-09)

Drill the notes on the neck and on the keys, name chords and scales at a glance, and enter chords by clicking a fretboard or a keyboard.

#### Note, chord and scale drills

Run **Drill notes, chords or scales**, or **Drill** then **Notes, chords and scales** in the practice panel.

- **Fretboard notes**: pick the strings and the frets. "Find C on string 5": click it on the neck. "Name the marked note": click its name.
- **Keyboard notes**: pick the lowest and highest key. Find a key, or name the marked one.
- **Chord names**: name a chord from its diagram, among 4. The chords come from your chord notes (your current focus first), from your pieces (chords they play that have no note yet), from what your focus needs, or from the library, in one chord family if you want.
- **Scale shapes**: name a scale from its shape, or find its notes on the drawing.
- **Your weak spots come back most**: 6 questions in 10 are about the places you miss or answer slowly. A spot stops being weak after 3 right answers in a row, each under 2 seconds. These numbers, and the 20 questions of a drill, are settings.
- **Hear what you click**: each click plays its note when playback is on.
- **The score**: your right answers, your time, and a map of your weak spots with the right answers in each spot.
- **Save** keeps the drill in its own exercise note ("Fretboard notes, string 5, frets 0-5"): its kind and setting, the map of weak spots, and a review. A new drill note is private (`public_note: false`). **Log this drill** logs it with your practice timer.
- **Create note**: a chord or a scale that has no note yet gets one from the drill, made from its note type's template.

The drill notes use three properties: `drill_kind`, `drill_setting` and `drill_stats`. Add them to your guitar and piano exercise note types, or rename them in Settings → Property names.

#### Click to enter a chord

- **Add a learning note**: click the frets of a guitar chord on a fretboard, or the keys of a piano chord on a keyboard. The field and the drawing follow each other, and the chord is named for you.
- **Near matches**: when your notes make no chord, the chords that hold them are listed, with the missing notes named and marked. In Add a learning note and Voicings of a chord, click one to use it.
- **Identify this chord** opens a fretboard or a keyboard when the note has no frets or keys yet, and **Voicings of a chord** takes clicked frets.
- Piano chords take typed keys too (`C4 E4 G4`), and keep your spelling.

#### Also

- The music notation library is now 0.16.0. Blocks can show note names in solfège (Do Ré Mi) or German (H): write `naming: solfege` or `naming: german` in a block.

## [0.17.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.16.0...0.17.0) (2026-11-07)

Play along with the recording of a song: a new ` ```playalong ` block plays an audio or a video file of your vault, loops a passage, slows it down without changing its pitch and counts you in before each pass.

- **The block**: a `file: [[Song.mp3]]` line, then the song's sections, one a line (`0:12 Verse`, `0:45.5 Chorus`). Audio (mp3, m4a, wav, flac, ogg, opus…) and video files (mp4, webm, mov…) work; a video shows its picture.
- **A-B loop**: set A and B at the playhead, and the passage plays again and again. Each pass starts a little before A, so the first note isn't cut (Settings → Play-along → Pre-roll).
- **Slow it down**: from 50 % to 125 %, in steps of 5 %, without a pitch change.
- **Sections**: select a section to jump there, or its loop button to loop it. **Add a section** writes a new one at the playhead into the block, while the music plays on.
- **Count-in before each pass**: the metronome clicks a bar at the recording's tempo times the speed, and the passage starts on the next beat. The tempo is the block's `tempo:` line, else the note's target BPM. Tap it on the player once: it is written as the `tempo:` line.
- **Practice**: Play puts a learning note in the practice panel's list, and **Save BPM** keeps the tempo you reached. One player plays at a time, and never together with the metronome or the backing loop.
- **Keyboard**: select the player, then Space plays and pauses, `[` and `]` set A and B, L loops, the arrows move 5 s, − and + change the speed, C, T and M turn the count-in on or off, tap the tempo and add a section.

## [0.16.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.15.2...0.16.0) (2026-11-05)

A new way to play the diagrams, from music-notation 0.14.0: one play bar under each block, and a click on a diagram plays it.

- **Click a diagram to hear it**: a click on a chord, keyboard or fretboard diagram plays it, and a second click stops it. A click on a dot or a key still plays only that note. With the keyboard, Tab to a diagram and press Space or Enter; Escape stops it.
- **One play bar under each block**: the bar no longer covers the bottom of each diagram when the mouse is over it. Each block has one bar under it, a single diagram too. In a row of voicings or the positions of a scale, the bar plays the diagram you clicked last (it is outlined and named on the bar), and **Play all in turn** plays every diagram, with a beat of silence between two. With loop on, it starts again after the last one. Choosing piano or guitar on the bar redraws every diagram of the block for that instrument.
- **The volume is in Settings → Playback only**: no bar has a volume slider any more. A change in the settings applies at once, also to the bars already on the page.
- **Every bar under what it plays**: the bars of strumming and picking patterns, progressions and chord charts now sit under them, always shown. In a progression or a chart, a click on a chord diagram plays that chord.
- **Readable speeds**: the sliders show their value, such as "90 BPM" or "12 ms", instead of a small music sign.
- **The hand cursor on everything you can click**: diagrams, dots, keys, the bars' buttons and lists, and the cells of the voicing, triad and transition grids.

## [0.15.2](https://github.com/dsebastien/obsidian-music-practice/compare/0.15.1...0.15.2) (2026-11-04)

### Bug Fixes

* **build:** build with NODE_ENV=production in every setup, keep building without network ([2341af2](https://github.com/dsebastien/obsidian-music-practice/commit/2341af20851f17ace51b16850568e958464162cf))

## [0.15.1](https://github.com/dsebastien/obsidian-music-practice/compare/0.15.0...0.15.1) (2026-11-04)

- **Reliable reload, for good**: when Obsidian reloaded the plugin twice in quick succession (an update and a restart of the plugin close together), it could run two copies at once and the newer one drew no music blocks until Obsidian restarted. The plugin now replaces an older copy that is still running before it starts (#90).

## [0.15.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.14.0...0.15.0) (2026-11-04)

Fingering in words, both hands' scale fingering and the chords of any scale, from music-notation 0.13.0. The plugin also loads reliably after a quick reload.

- **Fingering in words**: `caption: fingering` on a `chord` block writes how to play the chord under its diagram: "Strum from the 5th string (A). Index on the D string, 2nd fret. Middle on the G string, 2nd fret." It names barres, the thumb, muted and open strings and the capo. In drop D, DADGAD and open tunings, strings go by number and note ("the 4th string (D)"). Piano chords say each hand's fingers on their keys. Put it in a first part before `---` to caption a whole row.
- **Both hands' scale fingering**: `fingering: auto both` on a keyboard scale draws two keyboards, the right hand's standard fingering, then the left hand's an octave lower, each playable on its own.
- **The chords of any scale**: a `progression` block with `key:` and `harmonize: triads`, `sevenths`, `sus` or `power`, and no chords, draws the chord on each degree with its numeral, diagrams and the play bar. It works for any 7-note scale: major, minor, the modes, harmonic and melodic minor. Several scales go in one block, separated by `---`.
- **Reliable reload**: when Obsidian reloaded the plugin while it was still starting (a quick disable and enable, or an update while it loaded), the plugin could fail to load ("Failed to load plugin"), and an older copy kept drawing the music blocks until Obsidian restarted. It now stops the older copy's start-up, and a leftover `obsidian://music-practice` link handler no longer stops the plugin from loading (#90).

## [0.14.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.13.0...0.14.0) (2026-11-04)

Chord charts play bar by bar, the play bars of a learning note's patterns, progressions and charts get Save BPM, and voicing grids keep their necks in line. From music-notation 0.12.0.

- **Practice this progression in time follows a chart's bars**: a chart line with bar lines plays each chord for its beats (dots, slashes, `%` bars), and a bar of N.C. is a bar of silence. A line without bar lines still plays one chord a bar. A chart without `{time}` counts its beats in the note's time signature. Each chord is lit while it sounds, a silent bar shows as N.C., and the status counts the bars: "3 bars of 4/4, as the chart's bar lines say" (#89).
- **`{define}` shapes and the capo in the loop**: a chord with a `{define}` shape plays that shape, and under `{capo}` the chords sound where the capo puts them. Before, the loop played each chord from its name, as if there were no capo (#89).
- **Chord charts play bar by bar**: write bar lines `|` in a chart line to say how long its chords last in the chart's play bar. `| [G5]. . [D5]. [A5]. |` is two beats of G5, then one of D5 and one of A5. A bar with no chord (or only `%`) holds the chord before it, and a bar of N.C. is a bar of silence. The chart looks the same. A chart that already has bar lines, such as a 12-bar blues grid, now plays with those lengths. Before, each chord played for one bar.
- **Save BPM in strumming, picking, progression and chart bars**: in a learning note, these play bars end with **Save BPM** (the gauge icon). It opens Set BPM with the tempo set on the bar, rounded. In 6/8, 9/8 and 12/8, that tempo counts dotted beats, as the note's BPM does. Before, you typed the tempo in Set BPM (#88).
- **Voicing grids keep their necks in line**: in **Voicings of this chord**, **Triads of a chord or key**, the voicings of **Add a learning note** and its **More voicings…**, **Easiest way between these chords** and **Smooth this progression**, a long voicing name (such as "E shape (strings 1-4)") wraps onto two lines, and every diagram of the grid keeps its neck in line with the others. Before, that diagram was drawn smaller (#87).
- **Long titles wrap in blocks too**: a long title on a chord diagram or a fretboard, such as "F#m7b5, Drop 3 (strings 2-4, 6)", wraps onto two or three lines instead of making the diagram wider. The other diagrams of the block keep the same room above them, so their necks stay in line. A diagram you titled at length is now narrower and a little taller.
- **Tab exercises with a capo**: in a fretboard block, `exercise:` now works with `capo:`. The tab shows the frets the diagram shows, counted from the capo, and sounds where the capo puts it. `frets-from: nut` shows the real neck's frets. Before, the block said to leave the capo out.
- **Larger diagrams on touch screens**: on phones and tablets, chord diagrams and fretboards are a third larger, so each string is easier to tap. They still fit the page.
- **Import a text tab**: the dialog says the rhythm comes from the spacing, which is what the import does. Before, it said every note was an eighth. This shipped in 0.13.0, but its notes didn't say so.
- **Publish**: pin the library at 0.12.0 for bars in a chart, tab exercises with a capo and long titles that wrap.

## [0.13.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.12.0...0.13.0) (2026-11-04)

Log practice now follows the same session rules as the Obsidian Starter Kit: a session counts for the activity that lists its type, items get their minutes from their sessions, and logging the same session twice never counts it twice.

- **Sessions count for the activity that lists their type**: an activity's `session_types` lists the session note types that count for it (for example `guitar-practice-sessions`). One activity per type: a type listed by two activities counts for neither. Archived activities are ignored. Without the Obsidian Starter Kit, and as long as no note uses `session_types`, the activity is found as before.
- **Log practice asks when no activity counts the session**: pick an existing activity (closest names first), **New activity…** (the **Activity name** setting proposes the name, and you can change it), or **No activity**. An existing activity gets the session type in its `session_types`; other activities that list it lose it, and the dialog names them. A new activity is created only when you select **Log practice**, with a `created` date.
- **Minutes per item**: the session note lists the minutes each item got in `practiced_minutes` (`"13 [[A Minor]]"`), when its session type has that property.
- **Item minutes come from the sessions**: an item's `time_spent` is computed from its session notes (its `practiced_minutes` value, or an even share of the session for older sessions that only list it). Nothing is added to it anymore, and it's never lowered on its own: when an item stores more, it stays and a notice tells you.
- **Activity minutes are never lowered on their own**: when an activity stores more minutes than its time entries and sessions give, a notice asks you. **Keep** adds the difference as a "Manual adjustment" time entry starting at midnight on the day the activity was created (earlier if it would otherwise end in the future). **Drop** lowers the minutes.
- **Safe to log twice**: log the same session again (same items, date, minutes and start time) and its session note is reused; a review isn't counted twice. Without a start time from a timer, only a session note Music Practice created on this device in the last 15 minutes is reused, so two real sessions stay two notes. A rerun with other values (mastery, BPM, review) is refused.
- **Undo**: **Undo last practice log** also undoes a Keep or Drop, and after a rerun it still undoes the first log. Your activity choice stays: an activity it created, or a session type it added to `session_types`, isn't removed.
- **Settings**: **Minutes per item** (`practiced_minutes`) and **Session types** (`session_types`) in the property names.
- **API**: `logPractice` takes `activity` (an activity note's name or path, or `null` for none) and returns `reused`, `createdActivity` and `activity.decision`.

## [0.12.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.11.1...0.12.0) (2026-11-04)

Practice in time: a backing loop for a song's progression, tab exercises of your scales and arpeggios, and fingerpicking patterns as learning notes. From music-notation 0.11.0.

- **Practice this progression in time**: the note's chords play one a bar as a backing loop, to practice the changes or to solo over them. The loop reads each progression block, the note's chord charts (one bar per chord) and the chord notes it links in `chords`. Pick the strum: a strum on each beat, one strum a bar, an arpeggio, the block's own pattern, or a strumming pattern note it links. The tempo starts at the note's current BPM. The click, a count-in and the speed trainer (up to the target BPM) work as in the metronome. The chord that plays is lit, and **Save BPM** opens Set BPM with the loop's tempo. Starting the metronome stops the loop, and starting the loop stops the metronome. The loop's window closes when you turn the plugin off (#69).
- **Progressions and chord charts play in time**: progression blocks and ChordPro charts have a play bar, through your playback settings (soundfont or light synthesizer). It plays one chord a bar, with loop, a count-in, a click, tempo, volume and the strum, and lights the chord that plays. A chart plays at its `{tempo}` and `{time}`, and a progression block takes `time:`, `tempo:` and `strum:` (#69).
- **Insert a tab exercise of this scale or arpeggio**: on a guitar scale or arpeggio note, pick a position (the note's shape is selected first), the direction (up and down, up, down), the rhythm (8th notes, triplets, 16th notes) and the tempo (the note's current BPM). The preview draws the position and its tab. **Insert** puts the run at the cursor as a tab block that plays in time, with the count-in, the metronome and the speed control. The command needs tab blocks turned on (#70).
- **Tab exercises on fretboards**: `exercise: up-down` (or `up`, `down`) on a fretboard with one position draws the run as a tab under the diagram. `rhythm:` and `tempo:` set the rhythm and the tempo (#70).
- **Save BPM in tab player bars**: in a learning note, every tab and score bar has **Save BPM**. It opens Set BPM with the tempo the music plays at: the tab's tempo times the speed set on the bar, so a 72 BPM tab at 125% saves 90. It reads the speed from the bar, even before the first Play (#70).
- **Fingerpicking pattern notes**: in **Add a learning note**, type the pattern (Travis, Alternate bass, 1-2-3-4, or the fingers: `p i m a`), the time signature and the chord, with a preview. The note's empty picking block plays the pattern over its chord at your current BPM. You need a note type for it first: a learning type with `picking_pattern`, and `time_signature` and `chord_symbol` if you want them (#71).
- **Picking blocks**: a ` ```picking ` block draws a fingerpicking pattern as a small tab and plays it in time over a chord, or one chord a bar (`chords: C Am F G`). Write PIMA letters, string numbers, pinches (`p+a`) and rests, or name a pattern: `travis`, `alternate bass`, `1-2-3-4`. Its bar has loop, a count-in, a click (off by default), tempo and volume. The new **Picking patterns** switch in **Settings → Music Practice → Notation blocks** turns them on or off (on by default), and **Picking pattern** in the property names sets the property (#71).
- **A name for every voicing**: every diagram of a `voicings:` list now has a name, and so does every voicing in **Voicings of this chord**. Bb x1033x and A x0222x are "Open": an open chord no longer needs its top string. Other new names are "Drop 2", "Drop 3", "Hendrix chord", "Open bass", "Open strings" and the strings they sound ("Strings 3-6"). Before, 121 of 643 diagrams in `voicings: 6` lists (12 roots, 9 common chord kinds) had the chord's name alone. The order of the list doesn't change.
- **The Hendrix grip in 7#9 lists**: `voicings:` for C7#9 now shows the Hendrix grip x3234x. Before, the list drew x32340: the same grip with its top string sounding.
- **Publish**: add `'picking'` to the block languages in your `publish.js`, and pin the library at 0.11.0. A fingerpicking pattern note's empty picking block draws from its properties there too.

## [0.11.1](https://github.com/dsebastien/obsidian-music-practice/compare/0.11.0...0.11.1) (2026-11-03)

A practice timer you forgot can now be discarded and shows as forgotten, and long text tab lines are fast again. From music-notation 0.10.1.

- **Discard a forgotten timer**: throw away a timer you forgot, without logging it. Use **Discard practice timer**, the **Discard** button in the practice panel, **Discard timer** in Log practice when you stop the timer, or a right-click on the timer in the status bar. It always asks first and says how long the timer ran. Before, only logging it cleared it.
- **Forgotten timers stand out**: a timer that started more than 4 hours ago (pauses included) shows "forgotten?" in the status bar and the practice panel. If you try to start a new timer while it runs, the notice says how to discard the old one.
- **Shortcut**: `obsidian://music-practice?do=discard-timer` asks, then discards the timer.
- **Long text tab lines are fast again**: a text tab line with no bar lines is split into bars quickly again, in your notes, in **Import a text tab** and in **Edit as alphaTex**. In 0.11.0, a long palm mute (PM) or slide line got slower the longer it was: a palm mute line of 50,000 columns took 499 ms. It now takes 64 ms, and the output is the same. Real tabs (about 100 columns) were not slowed down in practice.

## [0.11.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.10.0...0.11.0) (2026-11-03)

Two new kinds of learning notes (arpeggios and strumming patterns), the key and the hardest chord changes of a piece, a metronome that counts in, and shortcuts that start practice from outside Obsidian. From music-notation 0.10.0.

- **Arpeggio notes**: learn a chord's arpeggio one CAGED shape at a time. In **Add a learning note**, type the chord and pick its shape. The note gets an empty fretboard block (a keyboard block on piano) that draws the arpeggio from its chord and shape. You need a note type for it first: a learning type tagged `type/music/<instrument>/arpeggio`, with `chord_symbol`, `chord_root`, `chord_quality` and, on guitar, `shape` (C, A, G, E or D). The Obsidian Starter Kit doesn't ship one yet. Arpeggio notes draw in Obsidian only, not yet on Obsidian Publish (#56).
- **Strumming pattern notes**: type the pattern (`D DU UDU`), the time signature and the feel. The note's empty strum block plays the pattern at your current BPM, with its time signature and feel ("straight", "swing" or "60%"). You need a note type for it first: a learning type with `strum_pattern`, `time_signature` and `strum_feel` (and `chord_symbol` if you want one). The Obsidian Starter Kit doesn't ship one yet. Strumming pattern notes draw in Obsidian only, not yet on Obsidian Publish (#58).
- **Chord notes draw their arpeggio**: a guitar chord note's empty fretboard block now draws the chord's arpeggio.
- **Find the key and scales of this piece**: the key or mode of a song, from its chord charts and the chord notes it links, the scales that fit, and the best one on a fretboard or keyboard. One click fills the piece's `key` (#67).
- **Suggest chord change drills from this piece**: the song's chord changes, hardest first (how much your hand moves), then the most played. Each one is a click from a chord change drill (#74).
- **Count-in and beat flash**: the metronome counts in a bar (or up to 4, or none) before the music starts, and the chord change drill counts 3, 2, 1. Turn on **Flash** to see each beat, beat one in another color (#77).
- **The piece's time signature**: a piece with `time_signature: 3/4` opens the metronome in 3/4, and 6/8 as 2 beats of triplets (#77).
- **Shortcuts from outside Obsidian**: `obsidian://music-practice?do=start-timer` (or `stop-timer`, `log`, `plan`, `practice-next`, with `minutes=` for log and plan) works from a phone shortcut, a Stream Deck or an NFC tag. Only starting the timer happens without a window; the other actions open the window you'd use anyway (#47).
- **One diagram per shape in voicing lists**: `voicings:` now draws one diagram per shape: the easiest ones, in a row up the neck. Before, it drew every voicing, easiest first. A shape with its highest strings muted is the same shape, so it's left out. A `voicings:` block you already wrote can draw other diagrams, in another order. A now gets its D shape `x-x-7-9-10-9` and its C shape.
- **First voicings you can strum**: the first voicing of a chord in the database is now one you can strum. A grip with a muted string inside the shape comes after the others: Bdim starts with x2343x, not x20x01. The exception is the jazz grips that mute the A string under a root on the low E. 37 chords changed their first voicing, so a `chord` block with only a symbol, or a ChordPro chart's `{diagrams}` row, can draw another shape than before. **Add a learning note** offers that first voicing too, for a new guitar chord note.
- **Jazz grips in voicing lists**: the Hendrix grip (C7#9 x3234x), m7b5 (F#m7b5 2x221x) and dim7 (Gdim7 3x232x) from the low E, and the 13 (G13 3x345x), now show up without `gaps: yes`. They mute strings inside the shape, and that's how players use them. C7#9, F#m7b5, Gdim7 and Bm7b5 start with them.
- **Shell means three notes**: a diagram is titled "Shell" only when it has three notes: the root lowest, then the third and the seventh or sixth (x3x45x). Cmaj7 x3250x is no longer called a shell, so a title in a note you already wrote can change.
- **Barres from frets alone**: frets written without fingers now show a full barre (F `133211`). Before, only `fingers` made a barre. A small barre (`xx3211`) still shows none. A chord diagram you already wrote without fingers can now draw a barre.
- **Single positions get a title**: one position on a fretboard gets the same kind of title as the diagrams of `positions: all`. `shape: E` on G major is "G major, E shape", and `position: 2` on A minor pentatonic is "A minor pentatonic, box 2". Before, it had no title.
- **More tunings**: `tuning:` takes `Drop C`, `Drop B`, `Drop A`, `Double Drop D`, `Open C`, `Open A`, `Whole step down` and `Modal C6` (also `C6`).
- **Text tabs land in the right bars**: in the text tabs drawn as tablature in your notes, and in **Edit as alphaTex**, a line with no bar lines is split into bars of the meter. A 3-bar line was one bar of 13 sixteenths; it is now `4 4 8 8 4 | 8 8 8 8 4 4 | 2 2` (alphaTex durations). In a Nothing Else Matters arrangement, a 21-column bar is now two full 6/8 bars. When a bar would overflow, a hammer-on, pull-off or slide pair shares one eighth: Nothing Else Matters `7-----7p0----` in 6/8 is now `8 8 8 16 16 8 8`. And bars of the same width put the same columns on the same beats: `-----0---3---6-5-` was `r8 4 4 8 4`, and it is now `r4 4 4 8 8`.

## [0.10.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.9.0...0.10.0) (2026-11-03)

Practice time lives in the session note, text tabs draw as tablature, and diagrams sound and look more like the real instrument. From music-notation 0.9.0.

- **The session note carries the practice time**: a practice log no longer writes a time entry on the activity (Learn Guitar, Learn Piano…), and it never adds minutes to it. The session note links to the activity and holds the minutes. The activity's minutes and last session date are worked out again from its time entries and the session notes linked to it, so the same practice never counts twice. When the log takes over a running Kanban Action Planner timer, it removes the timer's own entry from the activity, because the session holds that time. Undo puts it back. If Obsidian hasn't indexed the new session's link yet, the log says so and writes nothing on the activity.
- **Text tabs draw as tablature**: a plain-text tab the library can read now draws as tablature, with a player. This includes the text tabs already in your notes. It opens in the tab view, unless a `staves:` line says otherwise. Its bar has **Text** (the block as you wrote it), a note that the rhythm is guessed from the tab, and **Edit as alphaTex**. Edit as alphaTex is the former Convert to a playable tab, and its command is renamed too. Text tabs the library can't read, and blank staves, stay as text (#84).
- **More blocks that can change in your notes**: a strum pattern that doesn't fit its bars now shows a message instead of drawing. A keyboard `chord:` now lights and plays one voicing. With `functions: yes`, some labels change: Gm7 C7 F in C reads ii7/IV V7/IV IV, a diminished chord that goes down a half step reads "passing", and VII in a minor key is a dominant. A ChordPro `{transpose}` without `{key}` now moves every chord the same way.
- **Tabs that drew nothing now draw**: every part of a tab or score block now draws right away. Before, a block opened while the Obsidian window wasn't on screen stayed empty (#82).
- **Tab, Score or Both**: the tab player bar switches between tablature, notation and both without stopping playback. **Keep this view** writes the `staves:` line at the top of the block (#83).
- **Chords that sound like a guitar or a piano**: guitar chords strum at 12 ms a string, and piano chords sound together. A Strum setting left at the old default (40 ms) now reads as the new one. Notes fade out instead of stopping dead, and each note has its own loudness.
- **6/8, 9/8 and 12/8 count the beat you tap**: in these times, `tempo:` counts the dotted quarter you tap your foot to. Before, it counted 8ths, so a `tempo:` already in your notes now plays three times as fast. Music Practice's tempo keeps its speed in that beat.
- **Swing in strumming patterns**: `swing: yes` (or `swing: 60%`) plays a shuffle feel.
- **The play command runs a scale from its tonic**, as the diagram's own play bar does.
- **Piano**: `fingering: auto` fingers every major and minor scale, and seventh chords. Voice-led progressions work with both hands, and a bass line written with slash chords keeps its steps. Rootless voicings follow the key. Each hand gets one bracket (LH, RH), and inverted chords are titled with their slash name (C/E). Keyboard scales without a range now go from tonic to tonic, and `arpeggio:` works on keyboards.
- **Progressions and the circle of fifths**: `functions: yes` names neapolitan, passing and tonicizing chords, and the ii of a secondary dominant. Figured bass (`V65`) is read as an inversion. A minor key's circle now marks the harmonic V, and `dominant: minor` marks v instead.
- **Guitar diagrams**: voicings are checked, with the shapes teachers use first. Barres and muted strings are clearer, shapes are named "C shape" to "D shape", and every dot is easy to click. A chord note type made before this release keeps its shape values (E-shape barre, CAGED C…): the new names map to them.

## [0.9.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.8.2...0.9.0) (2026-11-03)

Strumming patterns, progressions and the circle of fifths, notes that light up as they play, and capo, arpeggios and piano voicings. From music-notation 0.8.0.

- **Three new blocks**: ` ```strum `, ` ```progression ` and ` ```circle `. Each has its own toggle in Settings → Notation blocks (Strumming patterns, Progressions, Circle of fifths), on by default. Turn one off and its blocks show as code.
- **Notes light up as they play**: while a chord, keyboard or fretboard plays, each note lights up on the drawing when you hear it: the dot, the key or the string's mark. A strummed chord lights its strings from the low one up, and a clicked note lights only what you clicked. On the first play, the lights wait for the soundfont to load, so they match the sound. In tabs and scores, a line now follows the beat and the notes that sound light up. Before, neither showed.
- **Strumming patterns**: a ` ```strum ` block draws a pattern on a beat grid, with the counts, an arrow for each strum, accents (`D>`), muted strums (`X`), ghost strums (`(U)`) and chord changes (`[G]`). Paste it the way you find it on the web: `D - D U - U D U`, `D DU UDU` and `DDUUDU` all work, in 4/4, 3/4, 6/8 or 12/8. The bar under it plays the pattern over its chords, with loop, a count-in, tempo and volume, and lights the slot that plays.
- **Progressions**: a ` ```progression ` block writes a progression once and shows its chords in any key, each with its numeral and a diagram. Roman numerals (`I V vi IV`), Nashville numbers (`1 5 6m 4`) or chord names; `key: G`, `transpose: -2`, `functions: yes`, and `---` for a key change. Guitar diagrams use the voicings that make the whole progression easiest.
- **Circle of fifths**: a ` ```circle ` block draws the keys, their relative minors and the diminished chords, with the chosen key's chords tinted and numbered, in any mode. A click plays a key or a chord, and the play button plays the key's scale.
- **Which scale fits**: `scales-for: G D Em C` on a fretboard or keyboard draws the scale that fits a song's chords. `scale:` with `chord:` keeps the scale drawn and marks the chord's notes: the notes to aim for when you solo over that chord.
- **Capo**: `capo: 2` on a chord or fretboard block draws a capo bar and a "Capo 2" caption. Frets count from the capo, so an A shape is still `x02220`, and playback plays the notes that sound. `sounds: yes` adds the chord you hear ("Capo 2, sounds B").
- **Arpeggios**: `arpeggio: Am7` on a fretboard draws a chord's notes with their intervals; add `positions: all` for its CAGED shapes up the neck.
- **Piano voicings**: piano chords take `inversion: first`, `voicing: shell` (or `open`, `rootless A`, `rootless B`), `hands: left+right` and `fingering: auto`.
- **Chord diagrams in chord charts**: `{diagrams}` in a ` ```chords ` block draws every chord the song uses as a row above it. `{define}` gives a chord your own shape, and `{chord: Am}` draws one chord where you write it. `{instrument: piano}` draws piano chords instead.
- **More text tabs convert**: drum tabs, tabs with numbered strings (`1|` to `6|`) and a single named line now get the **Convert to a playable tab** button. Blank staves stay text: they are templates to fill in.
- **Transposed chords spelled right**: a chart with `{key: G}` and `{transpose: -1}` now shows F# B C#. Before, it showed Gb B Db.
- **Drums in tabs**: tab blocks and Guitar Pro files with drums show tablature for the guitar and notation for the drums, staff by staff, with the percussion clef. Before, the drums drew nothing in a tab block.

## [0.8.2](https://github.com/dsebastien/obsidian-music-practice/compare/0.8.1...0.8.2) (2026-11-03)

The piano plays, and a diagram's sound menu redraws it for the other instrument. From music-notation 0.7.0.

- **Piano sound**: with recorded instruments (the default sound, Settings → Playback), keyboards and piano chords now play their notes. Before, they played nothing, and Piano in a fretboard's sound menu changed nothing.
- **Scales play every note**: a scale on a fretboard or a keyboard now plays every note drawn, from the lowest to the highest and back down, with the top note once. Before, it played only from its lowest root to its highest one, so A minor pentatonic box 1 dropped its top C5, and boxes 2 to 4 played 6 of their 12 dots.
- **The other instrument, drawn**: choosing Piano in a guitar chord's or a fretboard's sound menu redraws it as a keyboard with the same notes, and choosing Guitar on a keyboard redraws it as a fretboard. If something is playing, it stops first. The title, the root and the note, degree or interval labels come along. Choose the diagram's own instrument to get its drawing back. A click on a note plays it on either drawing.
- **Fingering on note lists**: `fingering:` works on keyboard note lists, one finger per note in the order written, so you can draw five-finger and hand positions. `notes: C D E F G` with `fingering: 1 2 3 4 5` puts fingers 1 to 5 on C4 to G4, and `labels:` works as for scales.
- **`root:` in a chord block**: it now shows an error that says it only applies to note lists on fretboards and keyboards. Before, it did nothing.
- **Hand positions aren't chords**: five notes or more that only move by steps within an octave are no longer named as a chord. `C4 D4 E4 F4 G4` is a hand position, not Dm11/C, and gets no root marks. Chords with a step in them keep their names, from Cadd9 and Csus2 to four-note jazz clusters such as Cmaj9/B.

## [0.8.1](https://github.com/dsebastien/obsidian-music-practice/compare/0.8.0...0.8.1) (2026-11-03)

New for the diagrams in your notes, from music-notation 0.6.0.

- **A root for note lists**: add `root: C` to a fretboard or keyboard block that lists notes (`notes: C Eb Gb A`). `labels: intervals` and `labels: degrees` then count from that root, and the root gets the root color when it is in the list. It doesn't have to be.
- **Positions in neck order**: `positions: all` draws a scale's positions up the neck, each one at or above the one before. A minor pentatonic's boxes 4 and 5 now sit at frets 12–15 and 14–17, not 0–3 and 2–5. A list of positions (`positions: 1 3`) keeps those frets.
- **Numbering from the relative minor**: `numbering: minor` counts a major pentatonic's positions from its relative minor, as many courses do. A major pentatonic's position 1 is then box 1 of F# minor pentatonic, and the titles add "(from F#m)".
- **One position where you want it**: a single `position:` with `frets:` is drawn inside those frets, so `position: 4` with `frets: 10-17` is box 4 at frets 12–15. When no octave of it fits, the block says so.

## [0.8.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.7.1...0.8.0) (2026-11-03)

Turn a text tab into a tab you can play, plus fixes for imports and popout windows.

- **Convert a text tab**: a ` ```tab ` or ` ```score ` block that holds a plain-text tab (`e|---0---|` lines) now has a **Convert to a playable tab** button under it (not on canvas cards). The command **Convert this text tab into a playable tab** does the same with the cursor in the block. The block becomes alphaTex, and your original text tab is kept in a comment at its end. Settings lines at the top (`staves:`, `tracks:`, `file:`) stay as they are, and a block in a list or callout stays in it. To go back, select **Undo** in the notice, or press Ctrl+Z (Cmd+Z) in editing view.
- **Mistakes in tabs and scores**: a tab or score block with a mistake shows the error message and, folded under it, **Block text**: open it to see what you wrote, with the wrong line marked.
- **Where blocks go**: inserted and imported blocks never land inside the properties, or inside a code, math, HTML or comment block.
- **Imports into a new arrangement note**: the import fills the note's empty Tab or Chart block.
- **Chord files in UTF-16**: chord and ChordPro files saved in UTF-16 without a byte order mark now import, in any script (Cyrillic, Greek, Chinese, Japanese…). When a file can't be read, the import tells you.
- **Popout windows**: diagrams in a popout window play through that window, and are cleaned up when you close it.
- **Chord symbols from the web**: symbols written the way chord sheets on the web write them work (`C7(b9)`, `Cm(add9)`, `Cmaj7b5`, `C-5`). A chord the voicing database doesn't have gets its 4 easiest voicings instead of an error.

## [0.7.1](https://github.com/dsebastien/obsidian-music-practice/compare/0.7.0...0.7.1) (2026-11-02)

Fixes for the diagrams in your notes, from music-notation 0.5.2.

- **Scale fingering on keyboards**: a `fingering:` no longer disappears when the block also has `labels:`. The labels stay on the keys, and the finger numbers get their own row under them. With a `range:` that leaves out middle C's octave, the fingering now shows too: it starts on the first root inside the range, and every octave in the range stays lit.
- **Chords named from their frets**: a `chord` block with only `frets:` now names maj7 and m7 shell voicings without a fifth (`3x44xx` is Gmaj7, `x313xx` is Cm7). It also names 13th grips that leave out the 5th, 9th and 11th (`020120` is E13, `3x3455` is G13).
- **Slash chords**: the bass is spelled the way the chord spells it, so `x12010` is C7/Bb, not C7/A#.
- **Altered scale**: no more double sharps. G# altered is G# A B C D E F# (R b2 b3 b4 b5 b6 b7), not G# A A## B# C## E F#.
- **Play bar**: the sound dropdown is readable in dark themes, and the speed and volume knobs sit in the middle of their slider.

## [0.7.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.6.0...0.7.0) (2026-11-02)

Tabs, scores, triads and chord transitions, and every diagram plays.

- **Tabs and scores**: `tab` and `score` blocks in alphaTex, or a Guitar Pro / MusicXML file from your vault (`file: [[Song.gp]]`), drawn and played with alphaTab. Play, slow down and loop, with a metronome and a count-in. Export to Guitar Pro 7 or MIDI, or print. Everything is bundled with the plugin, so it works offline.
- **Hear the diagrams**: hover a chord, keyboard or fretboard diagram (tap it on a phone) and a play bar shows up. Chords strum, scales go up and down, and a click plays a note. Speed, loop, volume and sound are right there on the bar. The sound is recorded instruments by default (Settings → Playback). **Play this chord or scale** plays the current note.
- **Triads**: a chord's or a key's triads on a string set, with R, 3, 5 in the dots. Add them as notes ("G Major - Triad (strings 1-3, 1st inversion)"). An inversion comes after its root position.
- **Chord transitions**: **Easiest way between these chords** (on a chord pair note, or in a drill) shows the next chord's voicings that move your hand least. The fingers that stay or slide are marked, with tips in plain words. **Smooth this progression** does the same for a song's chord chart.
- **Imports**: Guitar Pro, MusicXML, Capella and ChordPro files (linked, or as editable text), and pasted text tabs and chord sheets.

Tabs, playback and exports work in popout windows. A `tab` block you wrote as plain text (`e|---0---|` lines) stays text.

The plugin is bigger (about 3 MB): alphaTab, its music font and a soundfont are inside, so nothing is ever downloaded. Their licenses (MPL-2.0, OFL, Apache-2.0) are at the end of main.js.

## [0.6.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.5.0...0.6.0) (2026-10-29)

Every way to play a chord.

- **Voicings of this chord**: on a guitar chord note, every playable voicing of the chord, the easiest first: the open chords you learn first, then E- and A-shape barres, the other CAGED shapes and the rest, each fingered and named. Narrow them down by neck area or by the string the root is on; add inversions or a stretch. The note's own voicing has a dashed border.
- **Add as note**: a new chord note for the voicing you pick ("A Major - E-shape barre"), with its frets, fingers and shape, and a diagram that draws them. Each shape gets its own note and its own mastery.
- **Use for this note**: another fingering or position of the note's own shape (or any voicing, when the note has no shape yet).
- **Voicings of a chord**: the same for any chord you type.
- **Add a learning note**: More voicings… picks one for the new note, and its shape comes along. Frets typed without fingers get their fingers worked out.
- Notation blocks: `voicings: all` in a `chord` block draws every voicing in a row (music-notation 0.4).

Tabs and scores with playback, and playing chords and scales, come in 0.7.

## [0.5.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.4.0...0.5.0) (2026-10-29)

Practice with the instrument in hand.

- **Practice panel**: open it from the ribbon's music icon or the Open practice panel command. The timer (now with pause), your session list (from a practice plan, or add items; tick them off, nudge the BPM you reached), the metronome, and Log this session with everything filled in.
- **Metronome and speed trainer**: accents, subdivisions, tap tempo. The speed trainer starts at a note's BPM and steps up to its target; Save BPM writes the tempo you reached.
- **Chord change drills**: switch between two chords for a minute and count the changes, both diagrams in view. Each pair gets its own exercise note with its best and last counts, so it shows up in practice next like any exercise.
- **Undo the last log**: an Undo button right after logging, and a command. Your notes go back to how they were; the session note goes to the trash.
- Commands for all of it: open the panel, pause the timer, start and stop the metronome, speed trainer, save BPM, drills, undo.

Tabs and scores with playback, and playing chords and scales, come in 0.6.

## [0.4.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.3.0...0.4.0) (2026-10-29)

Chords and scales, easier, and no more writing things twice.

- **Notes draw their own diagram**: in a chord or scale note, the empty diagram block draws what the note's properties say (chord, frets, fingers; scale root, type and shape). Change a property, the diagram follows. New notes keep the block empty, so nothing is written twice. On Obsidian Publish too, with one line in `publish.js` (see the Notation page).
- **Chords in words or frets**: type `A Major`, `F Sharp Minor 7`, or the frets `x02220` in Add a learning note, or in a ` ```chord ` block. **Identify this chord** names a chord note from its frets or pitches.
- **Scales and modes**: Add a learning note picks a scale's root, scale or mode, and shape, with a live preview. Fretboards draw boxes, CAGED shapes and three-notes-per-string positions; modes show their characteristic note; `compare: major` shows what changes; `modes: C major` draws every mode of a key.
- New property names in the settings: position, pitches, fingering, scale root, scale type, scale fingering.

Tabs and scores with playback, and playing chords and scales, come in 0.5.

## [0.3.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.2.0...0.3.0) (2026-10-28)

Diagrams side by side, sideways or mirrored.

- **Several diagrams in one block**: separate them with `---` to draw a song's chords or a scale's positions in a row; `columns: 3` makes a grid.
- **Orientation**: `orientation: horizontal` turns guitar chords sideways, `orientation: vertical` stands fretboards up and draws keyboards with their low notes at the bottom.
- **Left-handed**: `hand: left` mirrors guitar chords and fretboards. A setting makes it the default everywhere, next to a default orientation for chord diagrams, fretboards and keyboards.
- **Add a learning note** shows the four most common voicings of a guitar chord side by side: click one to pick it.

If you sync your vault across devices, update Music Practice on each of them: an older version drops the new settings when it saves its own.

Tabs and scores with playback, and playing chords and scales, come in 0.4.

## [0.2.0](https://github.com/dsebastien/obsidian-music-practice/compare/0.1.1...0.2.0) (2026-10-28)

Notation comes to Music Practice: chords, scales and songs drawn from plain text in your notes.

### Notation blocks

- **Chord diagrams**: write ` ```chord ` then `A x02220 x01230` (symbol, frets, fingers) and get a guitar diagram with barres, the position up the neck and the root notes marked. A symbol alone (`Am`) picks a common voicing. Piano chords too: `C/G` with `instrument: piano`.
- **Keyboards and fretboards**: the notes of a scale, a chord or a list, labeled as notes, degrees or intervals (`D dorian`, `scale: A minor pentatonic` on frets 5 to 8).
- **Chord charts**: songs in ChordPro (chords above the lyrics, verses and choruses), transposable with `{transpose: 2}`.
- A block with a mistake says what to write instead; your note is never changed.
- One switch per kind of block in the settings. If another plugin already draws one of them, Music Practice leaves it alone.

### New chord notes

- **Add a learning note** offers the voicings found for the chord you type, with a preview. The note gets its frets, fingers and a diagram, in the template's empty chord block when it has one.

### On Obsidian Publish

- The blocks are drawn by the open-source [Music Notation](https://github.com/dsebastien/music-notation) library, which also renders them on Publish sites with a small `publish.js` loader.

Tabs and scores with playback, and playing chords and scales, come in 0.3.

## [0.1.1](https://github.com/dsebastien/obsidian-music-practice/compare/0.1.0...0.1.1) (2026-10-28)

Maintenance release: no change in behavior.

- Security updates of development dependencies flagged by the community directory review (`fast-uri`, `moment`). None of them ship in the plugin.
- A small code cleanup flagged by the same review.

## 0.1.0 (2026-10-28)

The first release of Music Practice: learn an instrument in your notes.

### What you can do

- **Practice next**: what's due for review, what to practice next (ranked by priority, staleness, BPM gap and what it unlocks) and what's ready to learn.
- **Plan a practice session**: the minutes you have, split into warm-up, focus, review and fun, with the items to work on.
- **Log practice** in under a minute: minutes, the items you practiced, their mastery, BPM and review results, the session quality and a note. Writes the session note, updates each item and adds the time to your practice activity, without ever counting time twice.
- **Practice timer** in the status bar; stopping it opens Log practice with the minutes.
- **Change mastery** with what each level means for that kind of item, and **set BPM** (reaching the target offers "Can play at tempo").
- **Add a learning note**: type a chord symbol (F#m7, C/G) and get its name, root, quality and alias.
- **Spaced review** that catches what's getting rusty.

### Works with your setup

- With the Obsidian Starter Kit, its note types define your learning notes and sessions. Without it, tag notes `type/music/guitar/chord` and give them a mastery level.
- With the Kanban Action Planner, both plugins write the same time and review properties, and Log practice takes over its running timer.
- Every rule (levels, review intervals, score weights, plan blocks, rubric, property names) is a setting with sensible defaults.
- A public API lets scripts and AI assistants log and plan practice with the same rules.

Notation (chord diagrams, tabs and scores with playback) comes in 0.2.














































