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
