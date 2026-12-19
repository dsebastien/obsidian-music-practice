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
