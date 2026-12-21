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
