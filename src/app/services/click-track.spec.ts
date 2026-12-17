import { describe, expect, it } from 'bun:test'
import { lightPlayer, type NoteEvent, type NotePlayer } from '@dsebastien/music-notation'
import { createDefaultMetronomeSettings, type MetronomeSettings } from '../domain/metronome'
import { ClickTrack, clickKindOf, LEAD } from './click-track'

const fake = <T>(value: unknown): T => value as T

function harness(settings: Partial<MetronomeSettings> = {}) {
    let now = 2
    let suspends = 0
    const played: { sound: string; kind: string; at: number; level: number }[] = []
    const stopped: number[] = []
    const config = { ...createDefaultMetronomeSettings(), ...settings }
    class FakeContext {
        get currentTime() {
            return now
        }
        destination = {}
        resume = () => Promise.resolve()
        suspend = () => {
            suspends++
            return Promise.resolve()
        }
        close = () => Promise.resolve()
    }
    let clock = 0
    const win = fake<Window>({ AudioContext: FakeContext, performance: { now: () => clock } })
    const track = new ClickTrack(
        () => config,
        (_context, _destination, sound, kind, at, level) => {
            played.push({ sound, kind, at, level })
            return [fake<AudioScheduledSourceNode>({ stop: (t: number) => stopped.push(t) })]
        }
    )
    const given: NoteEvent[][] = []
    let start: (() => void) | undefined
    const inner: NotePlayer = {
        reportsStart: true,
        play: (events, options) => {
            given.push(events)
            start = options.onStart
            return { stop: () => {} }
        }
    }
    return {
        track,
        win,
        inner,
        given,
        played,
        stopped,
        config,
        start: () => start?.(),
        setNow: (t: number) => (now = t),
        setClock: (ms: number) => (clock = ms),
        suspends: () => suspends
    }
}

const pass: NoteEvent[] = [
    { midi: 88, time: 0, duration: 0.05, kind: 'click' },
    { midi: 40, time: 0, duration: 0.4 },
    { midi: 84, time: 0.5, duration: 0.05, kind: 'click' },
    { midi: 81, time: 0.75, duration: 0.05, kind: 'click' }
]

/**
 * An audio context that takes every call and records when each source starts: enough for the
 * library's light synthesizer to play a pass.
 */
function recordingWindow(now: number) {
    const starts: number[] = []
    // Any property, any call: another of itself; `start` is recorded.
    const callable = (): unknown =>
        new Proxy(() => {}, {
            get: (_target, prop) => {
                if (prop === 'then') return undefined
                if (prop === 'start') return (at: number) => starts.push(at)
                return callable()
            },
            apply: () => callable(),
            set: () => true
        })
    class Context {
        currentTime = now
        sampleRate = 48000
        destination = callable()
        resume = () => Promise.resolve()
        createGain = () => callable()
        createOscillator = () => callable()
        createPeriodicWave = () => callable()
        createBufferSource = () => callable()
        createBiquadFilter = () => callable()
    }
    return { win: fake<Window>({ AudioContext: Context, setTimeout: () => 0 }), starts }
}

describe('ClickTrack: the backing loop click in the metronome sound (#161)', () => {
    it('reads the library click pitches as kinds of click', () => {
        expect(pass.filter((e) => e.kind).map(clickKindOf)).toEqual(['accent', 'beat', 'sub'])
    })

    it('places the clicks where the light synthesizer places its notes: LEAD after the call', () => {
        const { win, starts } = recordingWindow(7)
        lightPlayer(win).play([{ midi: 60, time: 0, duration: 0.5 }], {
            sound: 'piano',
            volume: 1,
            effects: { dry: true }
        })
        expect(starts.length).toBeGreaterThan(0)
        expect(Math.min(...starts)).toBeCloseTo(7 + LEAD, 9)
    })

    it('leaves the library click alone with the beep', () => {
        const { track, win, inner, given, played } = harness()
        track.player(win, inner, true).play(pass, { sound: 'guitar', volume: 0.8 })
        expect(given[0]).toEqual(pass)
        expect(played).toHaveLength(0)
    })

    it('keeps the library click on a soundfont engine, for every sound', () => {
        for (const sound of ['woodBlock', 'cowbell', 'lowDrum', 'beep'] as const) {
            const { track, win, inner, given, played, start } = harness({ sound })
            const player = track.player(win, inner, false)
            expect(player).toBe(inner)
            player.play(pass, { sound: 'guitar', volume: 1 })
            start()
            expect(given[0]).toEqual(pass)
            expect(played).toHaveLength(0)
        }
    })

    it('takes the clicks out and plays them in the sound, on the grid of the pass', async () => {
        const { track, win, inner, given, played } = harness({ sound: 'woodBlock' })
        track.player(win, inner, true).play(pass, { sound: 'guitar', volume: 0.5 })
        await Promise.resolve()
        expect(given[0]).toEqual([{ midi: 40, time: 0, duration: 0.4 }])
        expect(played.map((p) => [p.sound, p.kind, p.at])).toEqual([
            ['woodBlock', 'accent', 2.05],
            ['woodBlock', 'beat', 2.55],
            ['woodBlock', 'sub', 2.8]
        ])
        // The loop's volume times the metronome's shares.
        expect(played.map((p) => p.level)).toEqual([0.5, 0.35, 0.175])
    })

    it('silences its clicks when the pass stops', async () => {
        const { track, win, inner, stopped } = harness({ sound: 'hiHat' })
        const handle = track.player(win, inner, true).play(pass, { sound: 'guitar', volume: 1 })
        await Promise.resolve()
        handle.stop()
        expect(stopped).toEqual([0, 0, 0])
    })

    it('places the clicks once a resting context runs, less the time it took', async () => {
        const { track, win, inner, played, setNow, setClock } = harness({ sound: 'rimClick' })
        track.player(win, inner, true).play(pass, { sound: 'guitar', volume: 1 })
        // The context ran again 20 ms later, its clock where it stood.
        setClock(20)
        setNow(2)
        await Promise.resolve()
        expect(played.map((p) => Math.round(p.at * 1000))).toEqual([2030, 2530, 2780])
    })

    it('drops the clicks whose time passed while the context resumed, and plays the others', async () => {
        const { track, win, inner, played, setClock } = harness({ sound: 'rimClick' })
        track.player(win, inner, true).play(pass, { sound: 'guitar', volume: 1 })
        // 120 ms to resume: the first click was due 70 ms ago.
        setClock(120)
        await Promise.resolve()
        expect(played.map((p) => [p.kind, Math.round(p.at * 1000)])).toEqual([
            ['beat', 2430],
            ['sub', 2680]
        ])
        for (const p of played) expect(p.at).toBeGreaterThanOrEqual(2)
    })

    it('plays nothing once stopped before its context runs', async () => {
        const { track, win, inner, played } = harness({ sound: 'rimClick' })
        track.player(win, inner, true).play(pass, { sound: 'guitar', volume: 1 }).stop()
        await Promise.resolve()
        expect(played).toHaveLength(0)
    })

    it('plays a pass of clicks only as the library does (nothing to line them up with)', () => {
        const { track, win, inner, given, played } = harness({ sound: 'hiHat' })
        const clicks = pass.filter((e) => e.kind === 'click')
        track.player(win, inner, true).play(clicks, { sound: 'guitar', volume: 1 })
        expect(given[0]).toEqual(clicks)
        expect(played).toHaveLength(0)
    })

    it('rests the audio device when asked', () => {
        const { track, win, inner, suspends } = harness({ sound: 'hiHat' })
        track.player(win, inner, true).play(pass, { sound: 'guitar', volume: 1 })
        track.rest()
        expect(suspends()).toBe(1)
    })
})
