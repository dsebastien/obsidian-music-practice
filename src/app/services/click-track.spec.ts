import { describe, expect, it } from 'bun:test'
import type { NoteEvent, NotePlayer } from '@dsebastien/music-notation'
import { createDefaultMetronomeSettings, type MetronomeSettings } from '../domain/metronome'
import { ClickTrack, clickKindOf } from './click-track'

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

describe('ClickTrack: the backing loop click in the metronome sound (#161)', () => {
    it('reads the library click pitches as kinds of click', () => {
        expect(pass.filter((e) => e.kind).map(clickKindOf)).toEqual(['accent', 'beat', 'sub'])
    })

    it('leaves the library click alone with the beep', () => {
        const { track, win, inner, given, played } = harness()
        track.player(win, inner, false).play(pass, { sound: 'guitar', volume: 0.8 })
        expect(given[0]).toEqual(pass)
        expect(played).toHaveLength(0)
    })

    it('takes the clicks out and plays them in the sound, on the grid of the pass', async () => {
        const { track, win, inner, given, played } = harness({ sound: 'woodBlock' })
        track.player(win, inner, false).play(pass, { sound: 'guitar', volume: 0.5 })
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

    it('waits for a soundfont player to start its notes', () => {
        const { track, win, inner, played, start, setNow } = harness({ sound: 'cowbell' })
        track.player(win, inner, true).play(pass, { sound: 'guitar', volume: 1 })
        expect(played).toHaveLength(0)
        setNow(3)
        start()
        expect(played.map((p) => p.at)).toEqual([3.05, 3.55, 3.8])
        start()
        expect(played).toHaveLength(3)
    })

    it('silences its clicks when the pass stops', async () => {
        const { track, win, inner, stopped } = harness({ sound: 'hiHat' })
        const handle = track.player(win, inner, false).play(pass, { sound: 'guitar', volume: 1 })
        await Promise.resolve()
        handle.stop()
        expect(stopped).toEqual([0, 0, 0])
    })

    it('places the clicks once a resting context runs, less the time it took', async () => {
        const { track, win, inner, played, setNow, setClock } = harness({ sound: 'rimClick' })
        track.player(win, inner, false).play(pass, { sound: 'guitar', volume: 1 })
        // The context ran again 20 ms later, its clock where it stood.
        setClock(20)
        setNow(2)
        await Promise.resolve()
        expect(played.map((p) => Math.round(p.at * 1000))).toEqual([2030, 2530, 2780])
    })

    it('plays nothing once stopped before its context runs', async () => {
        const { track, win, inner, played } = harness({ sound: 'rimClick' })
        track.player(win, inner, false).play(pass, { sound: 'guitar', volume: 1 }).stop()
        await Promise.resolve()
        expect(played).toHaveLength(0)
    })

    it('plays a pass of clicks only as the library does (nothing to line them up with)', () => {
        const { track, win, inner, given, played } = harness({ sound: 'hiHat' })
        const clicks = pass.filter((e) => e.kind === 'click')
        track.player(win, inner, false).play(clicks, { sound: 'guitar', volume: 1 })
        expect(given[0]).toEqual(clicks)
        expect(played).toHaveLength(0)
    })

    it('rests the audio device when asked', () => {
        const { track, win, inner, suspends } = harness({ sound: 'hiHat' })
        track.player(win, inner, false).play(pass, { sound: 'guitar', volume: 1 })
        track.rest()
        expect(suspends()).toBe(1)
    })
})
