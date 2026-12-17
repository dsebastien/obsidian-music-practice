/**
 * The backing loop's click in the metronome's sound (#161). The library plays the loop and asks
 * its player for each pass's notes, the clicks among them (`kind: 'click'`). On the light
 * synthesizer, with any sound but the beep, those clicks are taken out and played here, on this
 * track's audio clock, at the times the pass gives; with the beep the library's own click stays.
 *
 * On a soundfont engine the library's click stays for every sound: nothing there says when the
 * pass's notes are heard. alphaTab's player reports its start in a microtask after it takes the
 * notes, before its synthesizer has filled its output buffer (500 ms by default); when alphaTab
 * cannot load, its fallback reports it once the first note is heard, after the output delay. A
 * click placed from either is off by an amount nobody knows. A click hook in the library (music-notation#212) will let the loop play its own clicks
 * in the metronome's sound on every engine.
 */
import type { NoteEvent, NotePlayer, PlayHandle } from '@dsebastien/music-notation'
import { clickLevel, type MetronomeSettings, type TickKind } from '../domain/metronome'
import { playClick } from './click-sound'

/** The library's click pitches: 88 on the bar's first beat, 84 on a counted beat, 81 between. */
export const clickKindOf = (event: NoteEvent): TickKind =>
    event.midi >= 88 ? 'accent' : event.midi >= 84 ? 'beat' : 'sub'

/**
 * Seconds from the play call to the first note, as the library's light synthesizer schedules it
 * (`ctx.currentTime + 0.05` in its `lightPlayer`).
 */
export const LEAD = 0.05

type AudioWindow = Window & { AudioContext?: typeof AudioContext }

export class ClickTrack {
    private context: AudioContext | null = null
    private win: AudioWindow | null = null

    constructor(
        private readonly settings: () => MetronomeSettings,
        private readonly play: typeof playClick = playClick
    ) {}

    /**
     * `inner` with the clicks in the metronome's sound when `light` (the library's light
     * synthesizer, which places its notes `LEAD` after the play call); any other engine plays the
     * pass as it is, with the library's click.
     */
    player(win: Window, inner: NotePlayer, light: boolean): NotePlayer {
        if (!light) return inner
        return {
            get reportsStart() {
                return inner.reportsStart
            },
            play: (events, options): PlayHandle => {
                const settings = this.settings()
                const clicks = events.filter((e) => e.kind === 'click')
                const notes = events.filter((e) => e.kind !== 'click')
                const context = settings.sound === 'beep' ? null : this.contextOf(win)
                // The beep, no clicks, or nothing else to play: the library's click, as before.
                if (!context || !clicks.length || !notes.length) return inner.play(events, options)
                const nodes: AudioScheduledSourceNode[] = []
                let stopped = false
                const called = win.performance.now()
                // A resting context's clock stands still until it runs again: the clicks are placed
                // once it runs, less the time that took, so they stay with the notes. A click whose
                // time has passed by then (a context slow to resume) is dropped, never played late
                // together with the others.
                const schedule = (): void => {
                    if (stopped) return
                    const late = Math.max(0, (win.performance.now() - called) / 1000)
                    const now = context.currentTime
                    const base = now + LEAD - late
                    const levels = { ...settings, volume: options.volume }
                    for (const e of clicks) {
                        const at = base + e.time
                        if (at < now) continue
                        const kind = clickKindOf(e)
                        nodes.push(
                            ...this.play(
                                context,
                                context.destination,
                                settings.sound,
                                kind,
                                at,
                                clickLevel(levels, kind)
                            )
                        )
                    }
                }
                const resumed = context.resume()
                const handle = inner.play(notes, options)
                void resumed.then(schedule, schedule)
                return {
                    stop: () => {
                        stopped = true
                        handle.stop()
                        for (const node of nodes) {
                            try {
                                node.stop(0)
                            } catch {
                                // Already over.
                            }
                        }
                        nodes.length = 0
                    },
                    ...(handle.setVolume
                        ? { setVolume: (volume: number) => handle.setVolume?.(volume) }
                        : {})
                }
            }
        }
    }

    /** The audio context of `win`, made on the first click there (a new window makes a new one). */
    private contextOf(win: Window): AudioContext | null {
        if (this.win !== win) {
            void this.context?.close().catch(() => {})
            this.context = null
            this.win = win
        }
        const Context = (win as AudioWindow).AudioContext
        if (!Context) return null
        this.context ??= new Context()
        return this.context
    }

    /** The loop stopped: the audio device rests until the next click. */
    rest(): void {
        this.context?.suspend().catch(() => {})
    }

    /** Plugin unload. */
    destroy(): void {
        void this.context?.close().catch(() => {})
        this.context = null
        this.win = null
    }
}
