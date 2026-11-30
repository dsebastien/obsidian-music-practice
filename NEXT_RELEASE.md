Music Practice now reads chords written the lead sheet way, with "mi" for minor and "ma" for major. It bundles music-notation 0.26.1, the library that draws and plays the blocks.

#### Lead sheet spellings

- **Cmi7, Cma7 and CMI7**: lead sheets and fake books write minor as "mi" and major as "ma", in capitals too. Chords written this way now draw and play in blocks like the other spellings.
- **Identify this chord**: when a chord note has no chord symbol, frets or pitches, the command reads the note's name. Before, a note named "Cmi" got nothing, and a note named "Cmi7" got "mi7" in its `chord_quality` property. Now Cmi7 gets "Minor 7", Cma7 "Major 7" and Cmi7b5 "Minor 7 flat 5", the same as Cm7, Cmaj7 and Cm7b5. Cmin7b5 reads too. The chord symbol stays as written.
- **In solfège, notes take a capital**: "Do Mi" is two notes, C and E. "Do mi" reads as C minor, and "Do mi7" as C minor 7.

#### Other changes

- **Chord theory update**: the library now uses tonal 6.8.0 for its chord theory. Nothing else changes for you.
