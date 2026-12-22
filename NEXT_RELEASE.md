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
