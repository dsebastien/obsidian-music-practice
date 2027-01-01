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
