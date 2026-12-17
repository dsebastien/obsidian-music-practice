/**
 * The backing loop's click in the metronome's sound (#161). The library plays the loop and asks
 * its player for each pass's notes, the clicks among them (`kind: 'click'`). With any sound but
 * the beep, those clicks are taken out and played here, on this track's audio clock, at the times
 * the pass gives; with the beep the library's own click stays, as before.
 */
import type { NoteEvent, NotePlayer, PlayHandle } from '@dsebastien/music-notation'
import { clickLevel, type MetronomeSettings, type TickKind } from '../domain/metronome'
import { playClick } from './click-sound'

/** The library's click pitches: 88 on the bar's first beat, 84 on a counted beat, 81 between. */
export const clickKindOf = (event: NoteEvent): TickKind =>
    event.midi >= 88 ? 'accent' : event.midi >= 84 ? 'beat' : 'sub'

/** Seconds from the play call to the first note, as the library's players schedule it. */
const LEAD = 0.05

type AudioWindow = Window & { AudioContext?: typeof AudioContext }

export class ClickTrack {
    private context: AudioContext | null = null
    private win: AudioWindow | null = null

    constructor(
        private readonly settings: () => MetronomeSettings,
        private readonly play: typeof playClick = playClick
    ) {}

    /**
     * `inner` with the clicks in the metronome's sound. `waitForStart`: the clicks start when
     * `inner` says its notes start (a soundfont player that may load first); else at once, with
     * the lead the library's light player takes.
     */
    player(win: Window, inner: NotePlayer, waitForStart: boolean): NotePlayer {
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
                let scheduled = false
                const called = win.performance.now()
                /** `late`: seconds since the notes were scheduled (a context that had to resume). */
                const schedule = (late = 0): void => {
                    if (stopped || scheduled) return
                    scheduled = true
                    const base = context.currentTime + LEAD - late
                    const levels = { ...settings, volume: options.volume }
                    for (const e of clicks) {
                        const kind = clickKindOf(e)
                        nodes.push(
                            ...this.play(
                                context,
                                context.destination,
                                settings.sound,
                                kind,
                                base + e.time,
                                clickLevel(levels, kind)
                            )
                        )
                    }
                }
                // A resting context's clock stands still until it runs again: the clicks are placed
                // once it runs, less the time that took, so they stay with the notes.
                const resumed = context.resume()
                const handle = inner.play(notes, {
                    ...options,
                    onStart: () => {
                        if (waitForStart) schedule()
                        options.onStart?.()
                    }
                })
                if (!waitForStart) {
                    const late = (): void =>
                        schedule(Math.max(0, (win.performance.now() - called) / 1000))
                    void resumed.then(late, late)
                } else void resumed.catch(() => {})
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
