/**
 * The metronome's sound for the clicks the library plays (#161, music-notation#212): the backing
 * loop and the bars of strumming and picking patterns, progressions and chord charts, for their
 * clicks and their count-in, on every engine. The library hands each click a short time before it
 * sounds, with its time on the clock the notes play on and the node the notes go through; the
 * click is made there, so it is in time with the notes and stops with them. Tabs and scores keep
 * alphaTab's own click: the library doesn't hand theirs.
 */
import type { Click, ClickSound as LibraryClickSound } from '@dsebastien/music-notation'
import {
    clickLevel,
    createDefaultMetronomeSettings,
    knownTickKind,
    type MetronomeSettings,
    type TickKind
} from '../domain/metronome'
import { playClick } from './click-sound'

/** The metronome's share for each kind at the default settings (accent 1, beat 0.7, ...). */
const DEFAULT_SHARES = createDefaultMetronomeSettings()

/**
 * The level of a click the library hands: the level of the library's tick for it (`level`, from
 * the click's velocity) times the metronome's share for its kind over the default share. With the
 * default settings the click is about as loud as the tick it replaces, for every kind (within
 * 3.4 dB, measured offline), so it stays under the notes and the count-in stays the loud one;
 * Accent volume and Subdivision volume still act. The metronome's volume does not: the node the
 * library gives applies the play's volume.
 */
export function clickLevelOf(kind: TickKind, level: number, settings: MetronomeSettings): number {
    const share = clickLevel({ ...settings, volume: 1 }, kind)
    return level * (share / clickLevel({ ...DEFAULT_SHARES, volume: 1 }, kind))
}

/**
 * The library's `clickSound` in the metronome's sound, read at each click, at `clickLevelOf`.
 * The library's kinds are the plugin's, name for name (pinned by a spec); a kind the plugin
 * doesn't know (a later library's) plays as a beat.
 */
export function libraryClick(
    settings: () => MetronomeSettings,
    play: typeof playClick = playClick
): LibraryClickSound {
    return (click: Click): void => {
        const metronome = settings()
        const kind = knownTickKind(click.kind)
        play(
            click.context,
            click.destination,
            metronome.sound,
            kind,
            click.time,
            clickLevelOf(kind, click.level, metronome)
        )
    }
}
