/**
 * The metronome's sound for the clicks the library plays (#161, music-notation#212): the backing
 * loop and the bars of strumming and picking patterns, progressions and chord charts, for their
 * clicks and their count-in, on every engine. The library hands each click a short time before it
 * sounds, with its time on the clock the notes play on and the node the notes go through; the
 * click is made there, so it is in time with the notes and stops with them. Tabs and scores keep
 * alphaTab's own click: the library doesn't hand theirs.
 */
import type { Click, ClickSound as LibraryClickSound } from '@dsebastien/music-notation'
import { clickLevel, type MetronomeSettings } from '../domain/metronome'
import { playClick } from './click-sound'

/**
 * The library's `clickSound` in the metronome's sound, read at each click. The level is the
 * metronome's share for the kind of click (accent, beat, subdivision, count-in), without its
 * volume: the node the library gives applies the play's volume. The library's kinds are the
 * plugin's, name for name (pinned by a spec).
 */
export function libraryClick(
    settings: () => MetronomeSettings,
    play: typeof playClick = playClick
): LibraryClickSound {
    return (click: Click): void => {
        const metronome = settings()
        play(
            click.context,
            click.destination,
            metronome.sound,
            click.kind,
            click.time,
            clickLevel({ ...metronome, volume: 1 }, click.kind)
        )
    }
}
