import { describe, expect, it } from 'bun:test'
import {
    createDefaultMetronomeSettings,
    type MetronomeSettings,
    type TickKind
} from '../domain/metronome'
import { playClick } from './click-sound'
import { Metronome } from './metronome.service'

const fake = <T>(value: unknown): T => value as T

/** A sound of the fake context: when it starts, and each stop asked for. */
interface FakeClick {
    at: number
    frequency: number
    stops: number[]
}

/** The silent node that wakes the metronome from the audio clock (#169). */
interface FakeWake {
    until: number
    onended: (() => void) | null
    /** A new node plays 1, full scale, until the code asks for silence. */
    offset: { value: number }
    /** Where its sound goes. */
    to: unknown
}

/**
 * A window whose timers run by hand, and an audio context whose clock moves by hand. Hidden, its
 * timers run once a second, as a browser slows them; the audio clock goes on. `wakes: false` is a
 * browser with no node to wake from.
 */
function harness(settings: Partial<MetronomeSettings> = {}, options: { wakes?: boolean } = {}) {
    const clicks: FakeClick[] = []
    /** The page's clock and the audio clock, in milliseconds; the audio clock stops while suspended. */
    let page = 0
    let audio = 0
    const now = () => audio / 1000
    let suspends = 0
    let resumes = 0
    /** The nodes to wake from that did not end: the metronome keeps one at most. */
    const wakes = new Set<FakeWake>()
    /** All of them, also those that ended. */
    const wakesMade: FakeWake[] = []
    const destination = {}
    const timeouts = new Map<number, { at: number; run: () => void }>()
    let id = 0
    let interval: (() => void) | null = null
    let contextState = 'suspended'
    class FakeContext {
        get currentTime() {
            return now()
        }
        get state() {
            return contextState
        }
        destination = destination
        resume = () => {
            resumes++
            contextState = 'running'
            return Promise.resolve()
        }
        suspend = () => {
            suspends++
            contextState = 'suspended'
            return Promise.resolve()
        }
        close = () => {
            contextState = 'closed'
            return Promise.resolve()
        }
        createConstantSource =
            options.wakes === false
                ? undefined
                : () => {
                      const wake: FakeWake = {
                          until: Infinity,
                          onended: null,
                          offset: { value: 1 },
                          to: null
                      }
                      wakesMade.push(wake)
                      return Object.assign(wake, {
                          connect: (dest: unknown) => (wake.to = dest),
                          start: () => wakes.add(wake),
                          stop: (at = 0) => (wake.until = at)
                      })
                  }
        createOscillator() {
            const stops: number[] = []
            const node = {
                frequency: {
                    value: 0,
                    setValueAtTime: () => {},
                    exponentialRampToValueAtTime: () => {}
                },
                connect: (gain: unknown) => gain,
                start: (at: number) => clicks.push({ at, frequency: node.frequency.value, stops }),
                stop: (at = now()) => stops.push(at)
            }
            return node
        }
        createGain() {
            return {
                gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
                connect: (dest: unknown) => dest
            }
        }
        sampleRate = 48000
        createBiquadFilter() {
            return { frequency: {}, Q: {}, connect: (dest: unknown) => dest }
        }
        createBufferSource() {
            return { connect: (dest: unknown) => dest, start: () => {}, stop: () => {} }
        }
        createBuffer(_channels: number, length: number) {
            const data = new Float32Array(length)
            return { getChannelData: () => data }
        }
    }
    /** Every click asked for: its sound, kind, time and level (#161). */
    const played: { sound: string; kind: TickKind; at: number; level: number }[] = []
    const play: typeof playClick = (context, destination, sound, kind, at, level) => {
        played.push({ sound, kind, at, level })
        return playClick(context, destination, sound, kind, at, level)
    }
    const watchers = new Set<() => void>()
    const doc = {
        hidden: false,
        addEventListener: (_type: 'visibilitychange', fn: () => void) => watchers.add(fn),
        removeEventListener: (_type: 'visibilitychange', fn: () => void) => watchers.delete(fn)
    }
    const win = {
        AudioContext: FakeContext,
        document: doc,
        setInterval: (fn: () => void) => {
            interval = fn
            return 1
        },
        clearInterval: () => {
            interval = null
        },
        setTimeout: (fn: () => void, ms: number) => {
            timeouts.set(++id, { at: page + ms, run: fn })
            return id
        },
        clearTimeout: (n: number) => timeouts.delete(n)
    }
    let config = { ...createDefaultMetronomeSettings(), ...settings }
    const metronome = new Metronome(fake<Window>(win), () => config, play)
    /** Moves both clocks on; `busy`: the page's thread runs nothing meanwhile. */
    const advance = (seconds: number, busy = false) => {
        const steps = Math.round(seconds * 1000)
        for (let n = 1; n <= steps; n++) {
            page++
            if (contextState === 'running') audio++
            if (busy && n < steps) continue
            for (const wake of [...wakes])
                if (wake.until <= now() && contextState === 'running') {
                    wakes.delete(wake)
                    wake.onended?.()
                }
            if (page % (doc.hidden ? 1000 : 25) === 0) interval?.()
            if (doc.hidden && page % 1000 !== 0) continue
            for (const [key, t] of [...timeouts].sort((a, b) => a[1].at - b[1].at))
                if (t.at <= page + 1e-6 && timeouts.delete(key)) t.run()
        }
    }
    /** Hides or shows the window, as a minimize and a restore do; `said`: the browser says so. */
    const setHidden = (hidden: boolean, said = true) => {
        doc.hidden = hidden
        if (said) for (const watcher of [...watchers]) watcher()
    }
    return {
        metronome,
        clicks,
        played,
        advance,
        config,
        /** New settings, as the plugin stores them: another object. */
        change: (next: Partial<MetronomeSettings>) => (config = { ...config, ...next }),
        suspends: () => suspends,
        resumes: () => resumes,
        /** The system stops the sound (a phone), not the metronome. */
        interrupt: () => (contextState = 'suspended'),
        setHidden,
        wakes,
        wakesMade,
        destination,
        watchers,
        timeouts,
        win,
        now
    }
}

/** Seconds since the first click, to the millisecond. */
const sinceFirst = (clicks: readonly { at: number }[]): number[] =>
    clicks.map((c) => Math.round((c.at - clicks[0]!.at) * 1000) / 1000)

describe('Metronome stop (#169)', () => {
    it('silences the clicks that are planned and the one that still rings, no older one', () => {
        const { metronome, clicks, advance, now } = harness({ countInBars: 0, subdivision: 4 })
        // A click each 50 ms: three wait in the look-ahead, one rings (a beep lasts 60 ms).
        metronome.setBpm(300)
        metronome.start()
        advance(1)
        metronome.stop()
        const left = clicks.filter((c) => c.at + 0.06 > now())
        expect(left.filter((c) => c.at > now()).length).toBeGreaterThan(1)
        // The first stop of each is its own end; Stop adds one at once.
        for (const click of left) expect(click.stops.at(-1)).toBe(0)
        expect(clicks[0]!.stops).toHaveLength(1)
    })

    it('silences the click that a change left alone because it was too near', () => {
        const { metronome, clicks, advance, now } = harness({ countInBars: 0, subdivision: 4 })
        metronome.setBpm(300)
        metronome.start()
        // The click at 1.05 s is 20 ms away, the one at 1 s still rings.
        advance(1.03)
        metronome.setBpm(200)
        metronome.stop()
        const left = clicks.filter((c) => c.at + 0.06 > now())
        expect(left.map((c) => Math.round(c.at * 100) / 100)).toContain(1.05)
        for (const click of left) expect(click.stops.at(-1)).toBe(0)
    })

    it('leaves nothing to the next start: only the new clicks sound', () => {
        const { metronome, clicks, advance } = harness({ countInBars: 0, subdivision: 4 })
        metronome.setBpm(300)
        metronome.start()
        advance(1)
        metronome.stop()
        const before = clicks.length
        metronome.start()
        const ghosts = clicks.slice(0, before).filter((c) => c.at > 1 && c.stops.at(-1) !== 0)
        expect(ghosts).toEqual([])
        expect(clicks[before]!.at).toBeCloseTo(1.05)
        metronome.stop()
    })

    it('silences a preview too', () => {
        const { metronome, clicks, advance } = harness({ countInBars: 0 })
        metronome.preview()
        advance(1)
        metronome.stop()
        expect(clicks.length).toBeGreaterThan(0)
        for (const click of clicks) expect(click.stops.at(-1)).toBe(0)
    })
})

describe('Metronome after a busy moment (#169)', () => {
    it('skips the missed clicks and goes on on the grid it left, accents on beat one', () => {
        const { metronome, clicks, advance } = harness({ countInBars: 0, subdivision: 2 })
        // A click each 0.25 s, a bar each 2 s.
        metronome.setBpm(120)
        metronome.start()
        advance(1.1)
        advance(0.75, true)
        advance(3)
        metronome.stop()
        const at = sinceFirst(clicks)
        // Those at 1.25, 1.5 and 1.75 s fell in the busy moment (1.05 to 1.8 s).
        expect(at.slice(0, 7)).toEqual([0, 0.25, 0.5, 0.75, 1, 2, 2.25])
        expect(at.every((s) => s % 0.25 === 0)).toBe(true)
        const accents = clicks.filter((c) => c.frequency === 1600)
        expect(sinceFirst(clicks).filter((_, n) => accents.includes(clicks[n]!))).toEqual([0, 2, 4])
    })

    it('counts the bars it missed: the trainer steps and the silent bars stay in place', () => {
        const { metronome, played, advance } = harness({
            countInBars: 0,
            beatsPerBar: 2,
            silentBars: true,
            playBars: 2,
            muteBars: 1,
            trainerBars: 3,
            trainerStep: 60
        })
        metronome.setBpm(120)
        metronome.setTrainer(true)
        metronome.start()
        // Bars of 1 s: two that sound (one missed in full), a silent one, then 180 BPM.
        advance(0.9)
        advance(1.2, true)
        advance(1.6)
        metronome.stop()
        expect(sinceFirst(played)).toEqual([0, 0.5, 3, 3.333, 3.667])
        expect(metronome.state.bpm).toBe(180)
    })

    it('counts the missed clicks of the count-in: the first bar starts when it was due', () => {
        const { metronome, clicks, advance } = harness({ countInBars: 1, beatsPerBar: 4 })
        metronome.setBpm(120)
        metronome.start()
        advance(0.2)
        advance(1.5, true)
        advance(1)
        metronome.stop()
        expect(sinceFirst(clicks)).toEqual([0, 2, 2.5])
        expect(clicks.map((c) => c.frequency)).toEqual([2000, 1600, 1100])
    })

    it('shows the beat of now at once, with no flash for the beats it missed', () => {
        const { metronome, advance } = harness({ countInBars: 0 })
        metronome.setBpm(120)
        metronome.start()
        // Beats at 0.05, 0.55, 1.05, 1.55, 2.05 s: three shown.
        advance(1.2)
        expect(metronome.state).toMatchObject({ beat: 2, pulse: 3 })
        let changes = 0
        metronome.subscribe(() => changes++)
        advance(1.2, true)
        expect(metronome.state).toMatchObject({ beat: 0, pulse: 3 })
        expect(changes).toBe(1)
        advance(0.2)
        expect(metronome.state).toMatchObject({ beat: 1, pulse: 4 })
        metronome.stop()
    })

    it('does not flash late for a beat that sounded in the busy moment', () => {
        const { metronome, played, advance } = harness({ countInBars: 0 })
        metronome.setBpm(120)
        metronome.start()
        // The beat at 0.55 s is planned already when the busy moment starts.
        advance(0.45)
        expect(played).toHaveLength(2)
        advance(0.4, true)
        expect(metronome.state).toMatchObject({ beat: 1, pulse: 1 })
        advance(0.3)
        expect(metronome.state).toMatchObject({ beat: 2, pulse: 2 })
        metronome.stop()
    })

    it('takes an hour without a call in its stride', () => {
        const { metronome, clicks, advance } = harness({ countInBars: 0, subdivision: 4 })
        metronome.setBpm(300)
        metronome.start()
        advance(1)
        const before = clicks.length
        advance(3600, true)
        // The look-ahead's clicks only, on the grid.
        expect(clicks.length - before).toBeLessThanOrEqual(3)
        for (const at of sinceFirst(clicks)) expect((at * 1000) % 50).toBe(0)
        metronome.stop()
    })
})

describe('Metronome in a hidden window (#169)', () => {
    /** The grid from 0 to `seconds`, a click each `step` seconds. */
    const grid = (seconds: number, step: number): number[] =>
        Array.from(
            { length: Math.floor(seconds / step + 1e-9) + 1 },
            (_, n) => Math.round(n * step * 1000) / 1000
        )

    it.each([
        [40, 1],
        [240, 4]
    ] as const)('plays every click at %d BPM, %d a beat, and when it shows again', (bpm, sub) => {
        const { metronome, clicks, advance, setHidden } = harness({
            countInBars: 0,
            subdivision: sub
        })
        metronome.setBpm(bpm)
        metronome.start()
        advance(2)
        setHidden(true)
        advance(60)
        setHidden(false)
        advance(3)
        // The first click is at 0.05 s; the look-ahead may hold one or two more.
        const heard = sinceFirst(clicks.filter((c) => c.at <= 65))
        metronome.stop()
        expect(heard).toEqual(grid(64.95, 60 / bpm / sub))
    })

    it('shows each beat at its time, for a popout that is still on screen', () => {
        const { metronome, advance, setHidden, now } = harness({ countInBars: 1, beatsPerBar: 4 })
        metronome.setBpm(120)
        metronome.start()
        setHidden(true)
        const shown: [number, number, boolean][] = []
        let pulse = 0
        metronome.subscribe(() => {
            const { state } = metronome
            if (state.pulse === pulse) return
            expect(state.pulse).toBe(++pulse)
            shown.push([Math.round((now() - 0.05) * 100) / 100, state.beat, state.countIn])
        })
        advance(2.9)
        metronome.stop()
        expect(shown).toEqual([
            [0, 0, true],
            [0.5, 1, true],
            [1, 2, true],
            [1.5, 3, true],
            [2, 0, false],
            [2.5, 1, false]
        ])
    })

    it('goes on with the page timer alone where the browser has no node to wake from', () => {
        const { metronome, clicks, advance, setHidden } = harness(
            { countInBars: 0 },
            { wakes: false }
        )
        metronome.setBpm(120)
        metronome.start()
        advance(3)
        expect(sinceFirst(clicks)).toEqual(grid(3, 0.5))
        expect(metronome.state.pulse).toBe(6)
        setHidden(true)
        advance(10)
        setHidden(false)
        advance(3)
        metronome.stop()
        // Clicks are lost while hidden, none is doubled, and all are on the grid.
        const at = sinceFirst(clicks)
        expect(new Set(at).size).toBe(at.length)
        expect(at.every((s) => s % 0.5 === 0)).toBe(true)
    })

    it('wakes from a source that is silent, and that leads to the output so that it runs', async () => {
        const { metronome, advance, setHidden, wakesMade, destination } = harness()
        metronome.start()
        advance(1)
        setHidden(true)
        advance(1)
        metronome.stop()
        const own = wakesMade.length
        expect(own).toBeGreaterThan(0)
        // The count-in of a player has its own.
        const count = metronome.countIn({ beats: 2, beatsPerBar: 4, bpm: 120, lead: 0 })
        for (let n = 0; n < 3; n++) await Promise.resolve()
        expect(wakesMade).toHaveLength(own + 1)
        count.cancel()
        for (const wake of wakesMade) {
            expect(wake.offset.value).toBe(0)
            expect(wake.to).toBe(destination)
        }
    })

    it('waits for one wake at a time, and for none after Stop', () => {
        const { metronome, advance, setHidden, wakes, timeouts, watchers } = harness({
            subdivision: 4
        })
        metronome.start()
        let most = 0
        for (let n = 0; n < 40; n++) {
            advance(0.033)
            if (n === 20) setHidden(true)
            most = Math.max(most, [...wakes].filter((w) => w.onended).length)
        }
        expect(most).toBe(1)
        metronome.stop()
        expect([...wakes].filter((w) => w.onended)).toEqual([])
        expect(timeouts.size).toBe(0)
        expect(watchers.size).toBe(0)
        metronome.start()
        metronome.destroy()
        expect([...wakes].filter((w) => w.onended)).toEqual([])
        expect(watchers.size).toBe(0)
    })

    it.each([
        [40, 1],
        [80, 1],
        [160, 4],
        [300, 4]
    ] as const)('in view, asks for one or two wakes a click at %d BPM, %d a beat', (bpm, sub) => {
        const { metronome, advance, wakesMade } = harness({ countInBars: 0, subdivision: sub })
        metronome.setBpm(bpm)
        metronome.start()
        advance(30)
        metronome.stop()
        const clicks = (30 * bpm * sub) / 60
        expect(wakesMade.length).toBeGreaterThanOrEqual(clicks - 1)
        expect(wakesMade.length).toBeLessThanOrEqual(2 * clicks + 2)
    })

    it('plays on when the browser does not say that the window is hidden', () => {
        const { metronome, clicks, advance, setHidden } = harness({ countInBars: 0 })
        metronome.setBpm(48)
        metronome.start()
        // The next click is at 2.55 s, not planned yet; the page's timer comes at 3 s.
        advance(2)
        setHidden(true, false)
        advance(28)
        metronome.stop()
        const at = sinceFirst(clicks.filter((c) => c.at <= 30))
        expect(at).toEqual(grid(29.95, 1.25))
    })

    it('waits again when a wake never came', () => {
        const { metronome, advance, setHidden, wakes } = harness({ countInBars: 0 })
        metronome.setBpm(120)
        metronome.start()
        setHidden(true)
        advance(2.2)
        wakes.clear()
        // The page's timer runs once a second here: it notices, and asks again.
        advance(1)
        expect(wakes.size).toBe(1)
        const { pulse } = metronome.state
        advance(5)
        expect(metronome.state.pulse).toBe(pulse + 10)
        metronome.stop()
    })
})

describe('Metronome planned ahead in a hidden window (#169)', () => {
    /** The clicks that are not silenced: those that sound. */
    const heard = (clicks: readonly FakeClick[], until: number): FakeClick[] =>
        clicks.filter((c) => c.at <= until && c.stops.at(-1) !== 0)

    it('plays on while the page gets no time for 3 s, as on a computer with no time to spare', () => {
        const { metronome, clicks, advance, setHidden } = harness({
            countInBars: 0,
            subdivision: 2
        })
        metronome.setBpm(120)
        metronome.start()
        advance(1)
        setHidden(true)
        advance(3, true)
        advance(0.5)
        advance(3, true)
        const at = sinceFirst(heard(clicks, 7.5))
        metronome.stop()
        expect(at).toEqual(Array.from({ length: 30 }, (_, n) => n * 0.25))
    })

    it('plans no more than a slow audio thread can carry, and little once it shows', () => {
        const { metronome, clicks, advance, setHidden, now } = harness({
            countInBars: 0,
            subdivision: 4
        })
        const waiting = () => clicks.filter((c) => c.at > now()).length
        metronome.setBpm(300)
        metronome.start()
        advance(1)
        setHidden(true)
        expect(waiting()).toBeGreaterThan(20)
        expect(waiting()).toBeLessThanOrEqual(48)
        setHidden(false)
        advance(4)
        expect(waiting()).toBeLessThanOrEqual(3)
        metronome.stop()
    })

    it('plans seconds ahead: clicks that wait for 10 s at a slow tempo', () => {
        const { metronome, clicks, advance, setHidden, now } = harness({ countInBars: 0 })
        metronome.setBpm(60)
        metronome.start()
        advance(1)
        setHidden(true)
        expect(clicks.filter((c) => c.at > now())).toHaveLength(10)
        metronome.stop()
    })

    it('counts only the clicks that sound: a silent bar costs the plan nothing', () => {
        const { metronome, clicks, advance, setHidden } = harness({
            countInBars: 0,
            subdivision: 4,
            silentBars: true,
            playBars: 1,
            muteBars: 3
        })
        // Bars of 1 s, 16 clicks each: one that sounds, three silent ones.
        metronome.setBpm(240)
        metronome.start()
        setHidden(true)
        advance(9, true)
        metronome.stop()
        const at = sinceFirst(clicks.filter((c) => c.at <= 9))
        expect(at).toEqual(
            [0, 4, 8]
                .flatMap((s) => Array.from({ length: 16 }, (_, n) => s + n / 16))
                .map((s) => Math.round(s * 1000) / 1000)
        )
    })

    it('stops at once: every click that waits is silenced, and the next start has its own only', () => {
        const { metronome, clicks, advance, setHidden, now } = harness({ countInBars: 0 })
        metronome.setBpm(240)
        metronome.start()
        setHidden(true)
        advance(2.1)
        metronome.stop()
        const before = clicks.length
        expect(heard(clicks, Infinity).filter((c) => c.at > now())).toEqual([])
        metronome.start()
        const from = now()
        expect(clicks[before]!.at).toBeCloseTo(from + 0.05)
        expect(heard(clicks, Infinity).filter((c) => c.at > from)).toEqual(clicks.slice(before))
        metronome.stop()
    })

    it('takes a new tempo from the next beat', () => {
        const { metronome, clicks, advance, setHidden } = harness({ countInBars: 0 })
        metronome.setBpm(60)
        metronome.start()
        setHidden(true)
        // Beats at 0.05, 1.05, 2.05 s; the change comes at 2.3 s.
        advance(2.3)
        metronome.setBpm(120)
        advance(2)
        expect(sinceFirst(heard(clicks, 4.3))).toEqual([0, 1, 2, 3, 3.5, 4])
        metronome.stop()
    })

    it.each([
        ['subdivision', { subdivision: 2 }, [1600, 1100, 1600, 800, 1100, 800]],
        [
            'accents',
            { accents: { '4': ['beat', 'beat', 'beat', 'accent'] } },
            [1600, 1100, 1100, 1600]
        ],
        ['beats per bar', { beatsPerBar: 2 }, [1600, 1100, 1600, 1100]],
        ['silent bars', { silentBars: true, playBars: 1, beatsPerBar: 2 }, [1600, 1100]]
    ] as const)('takes a change of the %s from the next beat, none doubled', (_n, next, sound) => {
        const { metronome, clicks, advance, setHidden, change } = harness({ countInBars: 0 })
        metronome.setBpm(48)
        metronome.start()
        setHidden(true)
        // Beats at 0.05, 1.3, 2.55 s. The change comes at 2.1 s, from a popout; the page's timer runs
        // at 3 s only, so the audio clock must bring it in time.
        advance(2.1)
        change(fake<Partial<MetronomeSettings>>(next))
        advance(2.9)
        const live = heard(clicks, 5)
        expect(live.map((c) => c.frequency)).toEqual([...sound])
        expect(new Set(live.map((c) => c.at)).size).toBe(live.length)
        metronome.stop()
    })

    it("shows the trainer's tempo when it sounds, not when it is planned", () => {
        const { metronome, clicks, advance, setHidden } = harness({
            countInBars: 0,
            beatsPerBar: 2,
            trainerBars: 1,
            trainerStep: 60
        })
        metronome.setBpm(60)
        metronome.setTrainer(true)
        metronome.start()
        setHidden(true)
        // Bar 1 lasts 2 s at 60 BPM, bar 2 1 s at 120, then 180.
        advance(1.9)
        expect(clicks.length).toBeGreaterThan(6)
        expect(metronome.state.bpm).toBe(60)
        advance(0.2)
        expect(metronome.state.bpm).toBe(120)
        // A step by hand and the end of the trainer both start from what sounds now.
        metronome.stepUp()
        expect(metronome.state.bpm).toBe(180)
        advance(0.2)
        metronome.setTrainer(false)
        advance(3)
        expect(metronome.state.bpm).toBe(180)
        const at = sinceFirst(heard(clicks, 5))
        expect(at.slice(0, 5)).toEqual([0, 1, 2, 2.5, 2.833])
        metronome.stop()
    })

    it('counts the bars of the trainer again from a tempo set by hand', () => {
        const { metronome, advance } = harness({
            countInBars: 0,
            beatsPerBar: 2,
            trainerBars: 2,
            trainerStep: 30
        })
        metronome.setBpm(60)
        metronome.setTrainer(true)
        metronome.start()
        // In bar 2 (since 2.05 s): one bar of the two is played.
        advance(2.5)
        metronome.setBpm(120)
        // Bar 3 at 3.55 s would have stepped; now bar 4 does, at 4.55 s.
        advance(1.2)
        expect(metronome.state.bpm).toBe(120)
        advance(1)
        expect(metronome.state.bpm).toBe(150)
        metronome.stop()
    })

    it('keeps a tempo set by hand when the next click is too near to change', () => {
        const { metronome, clicks, advance } = harness({ countInBars: 0 })
        metronome.setBpm(60)
        metronome.setTrainer(true)
        metronome.start()
        // The click at 1.05 s is 20 ms away: it stays, planned at 60 BPM.
        advance(1.03)
        metronome.setBpm(100)
        // Its only stop is its own end, and it is there once.
        const near = clicks.filter((c) => Math.abs(c.at - 1.05) < 0.001)
        expect(near.map((c) => c.stops.length)).toEqual([1])
        advance(0.1)
        expect(metronome.state).toMatchObject({ beat: 1, bpm: 100 })
        metronome.stop()
    })

    it("goes back to the settings' beats from the next beat when they are chosen by hand", () => {
        const { metronome, clicks, advance, setHidden } = harness({ countInBars: 0 })
        metronome.setItem({
            path: 'Jig.md',
            name: 'Jig',
            bpmCurrent: 60,
            bpmTarget: null,
            meter: { beatsPerBar: 2, subdivision: 3, label: '6/8 (2 beats)' }
        })
        metronome.start()
        setHidden(true)
        advance(0.9)
        metronome.clearMeter()
        advance(2)
        expect(heard(clicks, 2.9).map((c) => c.frequency)).toEqual([1600, 800, 800, 1600, 1100])
        metronome.stop()
    })
})

describe('Metronome changed at a hard moment (#169)', () => {
    /** The clicks that sound by `until`, in seconds since the first. */
    const live = (clicks: readonly FakeClick[], until: number): number[] =>
        sinceFirst(clicks.filter((c) => c.at <= until && c.stops.at(-1) !== 0))
    /** Bars of two beats, the first at 60 BPM, the next at 120. */
    const trained = { countInBars: 0, beatsPerBar: 2, trainerBars: 1, trainerStep: 60 }

    it('starts from the tempo that sounds, also before the late call that shows it', () => {
        const { metronome, clicks, advance, setHidden } = harness(trained, { wakes: false })
        metronome.setBpm(60)
        metronome.setTrainer(true)
        metronome.start()
        setHidden(true)
        // Bar 2 sounds at 120 BPM since 2.05 s; the page had its last call at 2 s.
        advance(2.9)
        metronome.setTrainer(false)
        expect(metronome.state.bpm).toBe(120)
        advance(2)
        expect(live(clicks, 4.6)).toEqual([0, 1, 2, 2.5, 3, 3.5, 4, 4.5])
        metronome.stop()
    })

    it('keeps the tempo that sounds at Stop, also before the late call that shows it', () => {
        const { metronome, advance, setHidden } = harness(trained, { wakes: false })
        metronome.setBpm(60)
        metronome.setTrainer(true)
        metronome.start()
        setHidden(true)
        advance(2.9)
        metronome.stop()
        // The next start and Save BPM take it from here.
        expect(metronome.state).toMatchObject({ running: false, bpm: 120, beat: 0 })
    })

    it('takes a tempo set just before a click from that click on', () => {
        const { metronome, clicks, advance } = harness({ countInBars: 0 })
        metronome.setBpm(20)
        metronome.start()
        // The click at 3.05 s is 20 ms away: too near to move.
        advance(3.03)
        metronome.setBpm(300)
        advance(1)
        expect(live(clicks, 3.7)).toEqual([0, 3, 3.2, 3.4, 3.6])
        metronome.stop()
    })

    it('leaves no gap of the next tempo when the trainer stops just before its bar', () => {
        const { metronome, clicks, advance } = harness(trained)
        metronome.setBpm(60)
        metronome.setTrainer(true)
        metronome.start()
        advance(2.03)
        metronome.setTrainer(false)
        advance(2.5)
        expect(metronome.state.bpm).toBe(60)
        expect(live(clicks, 4.5)).toEqual([0, 1, 2, 3, 4])
        metronome.stop()
    })
})

describe('Metronome when the system stopped the sound (#169)', () => {
    it('sounds again when the window shows, from the click where it stopped', () => {
        const { metronome, clicks, advance, setHidden, interrupt, resumes } = harness({
            countInBars: 0
        })
        metronome.setBpm(120)
        metronome.start()
        advance(1.2)
        setHidden(true)
        interrupt()
        const started = resumes()
        // The audio clock stands still: nothing more is planned, nothing is asked for.
        advance(5)
        const planned = clicks.length
        advance(20)
        expect(clicks).toHaveLength(planned)
        expect(resumes()).toBe(started)
        setHidden(false)
        expect(resumes()).toBe(started + 1)
        advance(2)
        metronome.stop()
        expect(sinceFirst(clicks).slice(0, 7)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3])
        expect(metronome.state.running).toBe(false)
    })

    it('stays silent when the metronome was stopped, before or while hidden', () => {
        const { metronome, advance, setHidden, resumes } = harness({ countInBars: 0 })
        metronome.start()
        advance(1)
        setHidden(true)
        advance(1)
        metronome.stop()
        const before = resumes()
        setHidden(false)
        advance(1)
        expect(resumes()).toBe(before)
    })

    it('asks for nothing when the sound went on', () => {
        const { metronome, advance, setHidden, resumes } = harness({ countInBars: 0 })
        metronome.start()
        const before = resumes()
        setHidden(true)
        advance(2)
        setHidden(false)
        expect(resumes()).toBe(before)
        metronome.stop()
    })
})

describe('Metronome sounds (#161)', () => {
    it('clicks the beep by default, at the first versions levels', () => {
        const { metronome, played, advance } = harness({ countInBars: 0, volume: 1 })
        metronome.setBpm(120)
        metronome.start()
        advance(1.9)
        metronome.stop()
        expect(played.slice(0, 4).map((p) => [p.sound, p.kind, p.level])).toEqual([
            ['beep', 'accent', 1],
            ['beep', 'beat', 0.7],
            ['beep', 'beat', 0.7],
            ['beep', 'beat', 0.7]
        ])
    })

    it('clicks the chosen sound, with the accent and subdivision shares', () => {
        const { metronome, played, advance } = harness({
            countInBars: 0,
            sound: 'woodBlock',
            volume: 0.5,
            accentVolume: 0.8,
            subVolume: 0.2,
            subdivision: 2
        })
        metronome.setBpm(120)
        metronome.start()
        advance(0.6)
        metronome.stop()
        expect(played.slice(0, 3).map((p) => [p.sound, p.kind])).toEqual([
            ['woodBlock', 'accent'],
            ['woodBlock', 'sub'],
            ['woodBlock', 'beat']
        ])
        expect(played[0]!.level).toBeCloseTo(0.4)
        expect(played[1]!.level).toBeCloseTo(0.1)
        expect(played[2]!.level).toBeCloseTo(0.35)
    })

    it('a sound changed while it plays is heard from the next click', () => {
        const { metronome, played, advance, config } = harness({ countInBars: 0 })
        metronome.setBpm(120)
        metronome.start()
        advance(0.4)
        config.sound = 'cowbell'
        advance(1)
        metronome.stop()
        expect(played[0]!.sound).toBe('beep')
        expect(played.at(-1)!.sound).toBe('cowbell')
    })

    it('the count-in of another player clicks the chosen sound too', () => {
        const { metronome, played } = harness({ sound: 'rimClick' })
        metronome.countIn({ beats: 4, beatsPerBar: 4, bpm: 120, lead: 0 })
        return Promise.resolve()
            .then(() => Promise.resolve())
            .then(() => {
                expect(played.map((p) => [p.sound, p.kind])).toEqual([
                    ['rimClick', 'count'],
                    ['rimClick', 'beat'],
                    ['rimClick', 'beat'],
                    ['rimClick', 'beat']
                ])
            })
    })
})

describe('Metronome preview (#161)', () => {
    it('plays two bars of the sound without starting the metronome', () => {
        const { metronome, played } = harness({
            sound: 'hiHat',
            beatsPerBar: 3,
            subdivision: 2,
            countInBars: 2
        })
        metronome.setBpm(120)
        metronome.preview()
        expect(metronome.state.running).toBe(false)
        // 2 bars of 3 beats in eighths, no count-in.
        expect(played).toHaveLength(12)
        expect(played.map((p) => p.kind).slice(0, 6)).toEqual([
            'accent',
            'sub',
            'beat',
            'sub',
            'beat',
            'sub'
        ])
        expect(played.every((p) => p.sound === 'hiHat')).toBe(true)
        expect(played[11]!.at - played[0]!.at).toBeCloseTo(11 * 0.25)
    })

    it('follows the accent pattern, and plays nothing while the metronome runs', () => {
        const { metronome, played, advance } = harness({
            beatsPerBar: 2,
            countInBars: 0,
            accents: { '2': ['silent', 'accent'] }
        })
        metronome.preview()
        expect(played.map((p) => p.kind)).toEqual(['accent', 'accent'])
        played.length = 0
        metronome.start()
        advance(0.1)
        const before = played.length
        metronome.preview()
        expect(played.length).toBe(before)
        metronome.stop()
    })

    it('a second preview or a start silences the first one', () => {
        const { metronome, clicks, advance } = harness({ countInBars: 0 })
        metronome.preview()
        const first = clicks.slice()
        // Each beep is stopped once when made (its end); a silenced one a second time.
        expect(first.every((c) => c.stops.length === 1)).toBe(true)
        metronome.preview()
        expect(first.every((c) => c.stops.length === 2)).toBe(true)
        const second = clicks.slice(first.length)
        metronome.start()
        expect(second.every((c) => c.stops.length === 2)).toBe(true)
        advance(0.1)
        metronome.stop()
    })

    it('the rest of an earlier preview never suspends the device during the next one', () => {
        // 80 BPM, 4/4: a preview is 8 clicks over 5.25 s, its rest falls about 6.5 s after it.
        const { metronome, played, advance, suspends } = harness({ countInBars: 0 })
        metronome.preview()
        advance(3)
        played.length = 0
        metronome.preview()
        const lastClick = Math.max(...played.map((p) => p.at))
        // Up to the second preview's last click: the device never rests.
        advance(lastClick - 3 + 0.01)
        expect(suspends()).toBe(0)
        // Once the second preview is over, it rests once.
        advance(2)
        expect(suspends()).toBe(1)
    })

    it('a start clears the rest of a preview (it would not suspend a running metronome anyway)', () => {
        const { metronome, advance, suspends, win } = harness({ countInBars: 0 })
        const cleared: number[] = []
        const clear = win.clearTimeout
        win.clearTimeout = (n: number) => {
            cleared.push(n)
            return clear(n)
        }
        metronome.preview()
        metronome.start()
        expect(cleared.length).toBeGreaterThan(0)
        advance(8)
        expect(suspends()).toBe(0)
        metronome.stop()
    })
})

describe('Metronome accent pattern (#161)', () => {
    it('plays a backbeat on 2 and 4 only, subdivisions on', () => {
        const { metronome, played, advance } = harness({
            countInBars: 0,
            beatsPerBar: 4,
            subdivision: 2,
            accents: { '4': ['silent', 'accent', 'silent', 'accent'] }
        })
        metronome.setBpm(120)
        metronome.start()
        advance(1.9)
        metronome.stop()
        expect(played.map((p) => p.kind)).toEqual(['sub', 'accent', 'sub', 'sub', 'accent', 'sub'])
    })

    it('plays 7/8 as 2+2+3', () => {
        const { metronome, played, advance } = harness({
            countInBars: 0,
            beatsPerBar: 7,
            accents: { '7': ['accent', 'beat', 'accent', 'beat', 'accent', 'beat', 'beat'] }
        })
        metronome.setBpm(120)
        metronome.start()
        advance(3.4)
        metronome.stop()
        expect(played.slice(0, 7).map((p) => p.kind)).toEqual([
            'accent',
            'beat',
            'accent',
            'beat',
            'accent',
            'beat',
            'beat'
        ])
    })

    it('still counts bars from beat one when beat one is silent (the speed trainer)', () => {
        const { metronome, advance } = harness({
            countInBars: 0,
            beatsPerBar: 2,
            trainerBars: 1,
            trainerStep: 5,
            accents: { '2': ['silent', 'beat'] }
        })
        metronome.setBpm(120)
        metronome.setTrainer(true)
        metronome.start()
        // Bar 2 starts at 1 s: one bar played, +5.
        advance(1.05)
        expect(metronome.state.bpm).toBe(125)
        metronome.stop()
    })

    it('the count-in clicks every beat whatever the pattern', () => {
        const { metronome, played, advance } = harness({
            countInBars: 1,
            beatsPerBar: 2,
            accents: { '2': ['silent', 'silent'] }
        })
        metronome.setBpm(120)
        metronome.start()
        advance(1.5)
        metronome.stop()
        expect(played.map((p) => p.kind)).toEqual(['count', 'beat'])
    })
})

describe('Metronome silent bars (#161)', () => {
    it('plays N bars, then is silent for M, and says so', () => {
        const { metronome, played, advance } = harness({
            countInBars: 0,
            beatsPerBar: 2,
            silentBars: true,
            playBars: 1,
            muteBars: 1
        })
        metronome.setBpm(120)
        metronome.start()
        // Bar 0 (0.05-1.05 s) clicks, bar 1 is silent, bar 2 clicks.
        advance(0.6)
        expect(metronome.state.silent).toBe(false)
        advance(1)
        expect(metronome.state.silent).toBe(true)
        advance(1)
        expect(metronome.state.silent).toBe(false)
        metronome.stop()
        expect(metronome.state.silent).toBe(false)
        const times = played.map((p) => Math.round((p.at - 0.05) * 100) / 100)
        expect(times.slice(0, 4)).toEqual([0, 0.5, 2, 2.5])
    })

    it('keeps the count-in and the speed trainer counting through silent bars', () => {
        const { metronome, played, advance } = harness({
            countInBars: 1,
            beatsPerBar: 2,
            silentBars: true,
            playBars: 1,
            muteBars: 3,
            trainerBars: 1,
            trainerStep: 1
        })
        metronome.setBpm(120)
        metronome.setTrainer(true)
        metronome.start()
        advance(3.1)
        // Count-in 2 clicks, bar 0 clicks, bars 1 and 2 silent; the trainer still stepped.
        expect(played.map((p) => p.kind)).toEqual(['count', 'beat', 'accent', 'beat'])
        expect(metronome.state.bpm).toBeGreaterThan(120)
        metronome.stop()
    })

    it('never silences anything when off', () => {
        const { metronome, played, advance } = harness({ countInBars: 0, beatsPerBar: 2 })
        metronome.setBpm(120)
        metronome.start()
        advance(3)
        metronome.stop()
        expect(played.length).toBeGreaterThanOrEqual(6)
    })
})

describe('Metronome count-in and pulse (#77)', () => {
    it('clicks one bar of beats before the first bar, then plays the bar', () => {
        const { metronome, clicks, advance } = harness({ countInBars: 1, beatsPerBar: 4 })
        metronome.setBpm(120)
        metronome.start()
        expect(metronome.state.countIn).toBe(true)
        advance(1.9)
        // 4 count-in beats half a second apart, the first in the count-in pitch.
        const countIn = clicks.slice(0, 4)
        expect(countIn.map((c) => c.frequency)).toEqual([2000, 1100, 1100, 1100])
        expect(countIn[1]!.at - countIn[0]!.at).toBeCloseTo(0.5)
        expect(metronome.state.countIn).toBe(true)
        advance(0.3)
        // The first bar's accent comes a beat after the last count-in click.
        expect(clicks[4]!.frequency).toBe(1600)
        expect(clicks[4]!.at - clicks[3]!.at).toBeCloseTo(0.5)
        expect(metronome.state.countIn).toBe(false)
        metronome.stop()
    })

    it('pulses on beats only, count-in included, not on subdivisions', () => {
        const { metronome, advance } = harness({ countInBars: 1, beatsPerBar: 2, subdivision: 2 })
        metronome.setBpm(120)
        metronome.start()
        // Count-in: 2 beats (1 s). Then 2 bars of 2 beats with 8ths (2 s).
        advance(3.01)
        expect(metronome.state.pulse).toBe(6)
        metronome.stop()
    })

    it('plays no count-in when it is off', () => {
        const { metronome, clicks, advance } = harness({ countInBars: 0 })
        metronome.start()
        expect(metronome.state.countIn).toBe(false)
        advance(0.1)
        expect(clicks[0]!.frequency).toBe(1600)
        metronome.stop()
    })

    it('starts the speed trainer counting after the count-in', () => {
        const { metronome, advance } = harness({
            countInBars: 2,
            beatsPerBar: 2,
            trainerBars: 1,
            trainerStep: 5
        })
        metronome.setBpm(120)
        metronome.setTrainer(true)
        metronome.start()
        // The count-in (4 beats, 2 s) and the first bar: no step yet.
        advance(2.9)
        expect(metronome.state.bpm).toBe(120)
        // The second bar's accent steps the tempo.
        advance(0.2)
        expect(metronome.state.bpm).toBe(125)
        metronome.stop()
    })
})

describe('Metronome meter from the item (#77)', () => {
    it("counts the item's time signature instead of the settings, until chosen by hand", () => {
        const { metronome } = harness({ beatsPerBar: 4, subdivision: 2 })
        metronome.setItem({
            path: 'Waltz.md',
            name: 'Waltz',
            bpmCurrent: 90,
            bpmTarget: 120,
            meter: { beatsPerBar: 3, subdivision: null, label: '3/4' }
        })
        expect(metronome.meterNow()).toEqual({ beatsPerBar: 3, subdivision: 2 })
        metronome.setItem({
            path: 'Jig.md',
            name: 'Jig',
            bpmCurrent: null,
            bpmTarget: null,
            meter: { beatsPerBar: 2, subdivision: 3, label: '6/8 (2 beats)' }
        })
        expect(metronome.meterNow()).toEqual({ beatsPerBar: 2, subdivision: 3 })
        metronome.clearMeter()
        expect(metronome.meterNow()).toEqual({ beatsPerBar: 4, subdivision: 2 })
    })

    it('keeps the meter it plays while running, and an item without one uses the settings', () => {
        const { metronome } = harness({ beatsPerBar: 4 })
        metronome.setItem({
            path: 'A.md',
            name: 'A',
            bpmCurrent: null,
            bpmTarget: null,
            meter: { beatsPerBar: 3, subdivision: null, label: '3/4' }
        })
        metronome.start()
        metronome.setItem({ path: 'B.md', name: 'B', bpmCurrent: null, bpmTarget: null })
        expect(metronome.meterNow().beatsPerBar).toBe(3)
        metronome.stop()
        metronome.setItem({ path: 'B.md', name: 'B', bpmCurrent: null, bpmTarget: null })
        expect(metronome.meterNow().beatsPerBar).toBe(4)
    })
})

describe('Metronome.countIn (#75, the play-along player)', () => {
    it('clicks the beats at the tempo, the first of each bar in the count-in pitch', async () => {
        const { metronome, clicks, advance } = harness({ volume: 0.5 })
        const count = metronome.countIn({ beats: 6, beatsPerBar: 3, bpm: 120, lead: 0 })
        await Promise.resolve()
        await Promise.resolve()
        expect(clicks.map((c) => c.frequency)).toEqual([2000, 1100, 1100, 2000, 1100, 1100])
        const gaps = clicks.slice(1).map((c, i) => c.at - clicks[i]!.at)
        for (const gap of gaps) expect(gap).toBeCloseTo(0.5)
        let done = null as boolean | null
        void count.done.then((ok) => (done = ok))
        advance(clicks[0]!.at + 2.9)
        await Promise.resolve()
        expect(done).toBeNull()
        advance(0.2)
        await Promise.resolve()
        expect(done).toBe(true)
        // The metronome itself did not start.
        expect(metronome.state.running).toBe(false)
    })
    it('ends `lead` seconds before the beat after the last click', async () => {
        const { metronome, clicks, advance } = harness()
        const count = metronome.countIn({ beats: 4, beatsPerBar: 4, bpm: 60, lead: 0.4 })
        await Promise.resolve()
        await Promise.resolve()
        const downbeat = clicks[0]!.at + 4
        let doneAt: number | null = null
        let now = 0
        void count.done.then(() => (doneAt = now))
        while (doneAt === null && now < 10) {
            advance(0.025)
            now += 0.025
            await Promise.resolve()
        }
        expect(doneAt).not.toBeNull()
        expect(Math.abs(doneAt! - (downbeat - 0.4))).toBeLessThan(0.06)
    })
    it('a lead longer than the count-in ends it at once', async () => {
        const { metronome, advance } = harness()
        const count = metronome.countIn({ beats: 1, beatsPerBar: 4, bpm: 300, lead: 4 })
        let done = null as boolean | null
        void count.done.then((ok) => (done = ok))
        await Promise.resolve()
        await Promise.resolve()
        advance(0.05)
        await Promise.resolve()
        expect(done).toBe(true)
    })
    it('cancel silences the clicks still to come and ends it with false', async () => {
        const { metronome, clicks, advance } = harness()
        const count = metronome.countIn({ beats: 4, beatsPerBar: 4, bpm: 60, lead: 0 })
        await Promise.resolve()
        await Promise.resolve()
        let done = null as boolean | null
        void count.done.then((ok) => (done = ok))
        count.cancel()
        await Promise.resolve()
        expect(done).toBe(false)
        // Each click was stopped again at once (its own stop came first).
        expect(clicks).toHaveLength(4)
        for (const click of clicks) expect(click.stops.at(-1)).toBe(0)
        advance(5)
        await Promise.resolve()
        expect(done).toBe(false)
    })
    it('a cancel before the clicks are scheduled schedules none', async () => {
        const { metronome, clicks } = harness()
        const count = metronome.countIn({ beats: 4, beatsPerBar: 4, bpm: 60, lead: 0 })
        count.cancel()
        await Promise.resolve()
        await Promise.resolve()
        expect(clicks).toEqual([])
        expect(await count.done).toBe(false)
    })
})

describe('Metronome.countIn: review fixes (#75)', () => {
    it('a lead longer than the clicks starts them later, so the next beat still comes `lead` after the end', async () => {
        const { metronome, clicks } = harness()
        // 1 beat at 120 BPM lasts 0.5 s; the player needs 2 s before the beat.
        metronome.countIn({ beats: 1, beatsPerBar: 4, bpm: 120, lead: 2 })
        await Promise.resolve()
        await Promise.resolve()
        // The beat after the click (click + 0.5 s) comes 2 s after now at least.
        expect(clicks[0]!.at + 0.5).toBeGreaterThanOrEqual(2)
    })
    it('lets the audio device rest after the count-in when the metronome is not running', async () => {
        const { metronome, advance, suspends } = harness()
        const count = metronome.countIn({ beats: 2, beatsPerBar: 2, bpm: 120, lead: 0 })
        await Promise.resolve()
        await Promise.resolve()
        let done = false
        void count.done.then(() => (done = true))
        const before = suspends()
        advance(1.1)
        await Promise.resolve()
        expect(done).toBe(true)
        expect(suspends()).toBe(before)
        advance(0.3)
        expect(suspends()).toBe(before + 1)
    })
    it('ends on the timer of the window it is given (a popout player)', async () => {
        const { metronome } = harness()
        const set: number[] = []
        const popout = {
            setTimeout: (fn: () => void, ms: number) => {
                set.push(ms)
                fn()
                return 1
            },
            clearTimeout: () => {}
        }
        const count = metronome.countIn({
            beats: 1,
            beatsPerBar: 4,
            bpm: 120,
            lead: 0,
            window: fake<Window>(popout)
        })
        await Promise.resolve()
        await Promise.resolve()
        expect(await count.done).toBe(true)
        expect(set.length).toBeGreaterThan(0)
    })
})

describe('Metronome.countIn: a cancel after the end', () => {
    it('changes nothing: the next count-in still lets the device rest', async () => {
        const { metronome, advance, suspends } = harness()
        const first = metronome.countIn({ beats: 1, beatsPerBar: 4, bpm: 120, lead: 0 })
        await Promise.resolve()
        await Promise.resolve()
        advance(1)
        await Promise.resolve()
        first.cancel()
        expect(await first.done).toBe(true)
        const second = metronome.countIn({ beats: 1, beatsPerBar: 4, bpm: 120, lead: 0 })
        await Promise.resolve()
        await Promise.resolve()
        void second.done
        const before = suspends()
        advance(1.5)
        expect(suspends()).toBe(before + 1)
    })
})

describe('Metronome.countIn in a hidden window (#169)', () => {
    /** Lets the promises of the count-in run. */
    const settle = async (): Promise<void> => {
        for (let n = 0; n < 3; n++) await Promise.resolve()
    }

    it('ends in time, so the recording starts on its beat', async () => {
        const { metronome, clicks, advance, setHidden, wakes, timeouts } = harness()
        setHidden(true)
        const count = metronome.countIn({ beats: 4, beatsPerBar: 4, bpm: 150, lead: 0 })
        let done = null as boolean | null
        void count.done.then((ok) => (done = ok))
        await settle()
        // 4 beats of 0.4 s after the first click; the page's timers run at whole seconds here.
        advance(clicks[0]!.at + 1.59)
        await settle()
        expect(done).toBeNull()
        advance(0.02)
        await settle()
        expect(done).toBe(true)
        // Only the rest of the audio device is still to come.
        expect([...wakes].filter((w) => w.onended)).toEqual([])
        expect(timeouts.size).toBe(1)
    })

    it('a cancel leaves nothing that waits', async () => {
        const { metronome, advance, wakes, timeouts } = harness()
        const count = metronome.countIn({ beats: 4, beatsPerBar: 4, bpm: 150, lead: 0 })
        await settle()
        advance(0.5)
        count.cancel()
        expect(await count.done).toBe(false)
        advance(0.1)
        expect([...wakes].filter((w) => w.onended)).toEqual([])
        expect(timeouts.size).toBe(0)
    })

    it("ends on the window's timer where the browser has no node to wake from", async () => {
        const { metronome, advance } = harness({}, { wakes: false })
        const count = metronome.countIn({ beats: 2, beatsPerBar: 4, bpm: 120, lead: 0 })
        await settle()
        advance(1.1)
        expect(await count.done).toBe(true)
    })
})

describe('Metronome trainer and steps by hand (#169)', () => {
    /** Bars of 1 s at 120 BPM; 10 BPM more every 4 bars. */
    const trained = () => {
        const h = harness({ beatsPerBar: 2, countInBars: 0, trainerStep: 10, trainerBars: 4 })
        h.metronome.setBpm(120)
        return h
    }

    it('keeps the steps by hand when the next bar starts', () => {
        const { metronome, advance } = trained()
        metronome.setTrainer(true)
        metronome.start()
        advance(0.5)
        metronome.stepUp()
        metronome.stepUp()
        advance(1)
        expect(metronome.state.bpm).toBe(140)
    })

    it('counts no step twice at the next start', () => {
        const { metronome, advance } = trained()
        metronome.setTrainer(true)
        metronome.start()
        advance(0.5)
        metronome.stepUp()
        metronome.stepUp()
        metronome.stop()
        metronome.start()
        advance(1.5)
        expect(metronome.state.bpm).toBe(140)
    })

    it('drops the steps by hand at a tempo set by hand', () => {
        const { metronome, advance } = trained()
        metronome.setTrainer(true)
        metronome.start()
        advance(0.5)
        metronome.stepUp()
        metronome.stepUp()
        metronome.setBpm(100)
        advance(2)
        expect(metronome.state.bpm).toBe(100)
    })

    it('counts its bars from the moment it is turned on', () => {
        const { metronome, advance } = trained()
        metronome.start()
        advance(7.5)
        metronome.setTrainer(true)
        advance(2)
        expect(metronome.state.bpm).toBe(120)
    })
})

describe('Metronome kept right by each call (#169)', () => {
    it('rests the audio device at Stop', () => {
        const { metronome, advance, suspends } = harness()
        metronome.start()
        advance(1)
        const before = suspends()
        metronome.stop()
        expect(suspends()).toBe(before + 1)
    })

    it('tells of a tempo and a trainer set while it is stopped', () => {
        const { metronome } = harness()
        let told = 0
        metronome.subscribe(() => told++)
        metronome.setBpm(99)
        metronome.setTrainer(true)
        expect(told).toBe(2)
    })

    it('loses no click to a change, whatever the moment, while hidden', () => {
        for (let ms = 0; ms < 80; ms += 3) {
            const { metronome, clicks, advance, setHidden } = harness({ countInBars: 0 })
            metronome.setBpm(240)
            metronome.start()
            setHidden(true)
            advance(1 + ms / 1000)
            metronome.setBpm(240)
            // At once: the next call can come after the click. One that was taken back has a stop.
            const sounding = clicks.filter((c) => c.at < 2 && c.stops.at(-1) !== 0)
            expect(sounding.map((c) => Math.round(c.at * 1000)).sort((a, b) => a - b)).toEqual([
                50, 300, 550, 800, 1050, 1300, 1550, 1800
            ])
            metronome.stop()
        }
    })

    it('hears a change made 60 ms before a click', () => {
        const { metronome, played, advance, change } = harness({ countInBars: 0, volume: 1 })
        metronome.setBpm(120)
        metronome.start()
        // The click at 1.05 s is planned; the page's next call is at 1 s.
        advance(0.99)
        change({ volume: 0.5 })
        advance(0.2)
        metronome.stop()
        const last = played.filter((c) => Math.abs(c.at - 1.05) < 0.001).at(-1)!
        expect(last.level).toBeCloseTo(0.35)
    })

    it('keeps its one wake when the window hides and shows', () => {
        const { metronome, advance, setHidden, wakesMade } = harness({ countInBars: 0 })
        metronome.start()
        // Hidden in the middle of a beat: the wake that waits for the click is too late now.
        for (let n = 0; n < 5; n++) {
            advance(0.2)
            setHidden(true)
            advance(0.2)
            setHidden(false)
        }
        setHidden(true)
        const before = wakesMade.length
        advance(2)
        // One each 50 ms at most, and one more for each click.
        expect(wakesMade.length - before).toBeLessThan(50)
        metronome.stop()
    })

    it('fills the plan by the clicks that sound, also later on', () => {
        const { metronome, played, advance, setHidden, now } = harness({
            countInBars: 0,
            subdivision: 4,
            silentBars: true,
            playBars: 1,
            muteBars: 1
        })
        metronome.setBpm(240)
        metronome.start()
        setHidden(true)
        for (let n = 0; n < 20; n++) {
            advance(0.5)
            expect(played.at(-1)!.at - now()).toBeGreaterThan(4)
        }
        metronome.stop()
    })

    it('flashes for a beat shown a little late', () => {
        const { metronome, advance } = harness({ countInBars: 0 })
        metronome.setBpm(120)
        metronome.start()
        advance(0.5)
        // The beat at 0.55 s is shown 50 ms late.
        advance(0.1, true)
        expect(metronome.state.pulse).toBe(2)
        metronome.stop()
    })

    it("leaves a player's count-in alone at Stop: its clicks sound now, not at the next start", async () => {
        const { metronome, clicks, advance, suspends, now } = harness({ countInBars: 0 })
        const before = suspends()
        const handle = metronome.countIn({ beats: 4, beatsPerBar: 4, bpm: 60, lead: 0 })
        await new Promise((resolve) => setTimeout(resolve, 0))
        advance(1.5)
        metronome.stop()
        expect(suspends()).toBe(before)
        advance(3)
        expect(await handle.done).toBe(true)
        expect(clicks.every((c) => c.at < now())).toBe(true)
        // The device rests once it is over.
        advance(1)
        expect(suspends()).toBe(before + 1)
    })

    it('lets the last clicks of a count-in sound after it said it is done, then rests the device', async () => {
        for (const then of ['stop', 'cancel another'] as const) {
            const { metronome, clicks, advance, suspends, now } = harness({ countInBars: 0 })
            const before = suspends()
            const handle = metronome.countIn({ beats: 4, beatsPerBar: 4, bpm: 60, lead: 2 })
            await new Promise((resolve) => setTimeout(resolve, 0))
            // Done two beats early: the clicks at 2.05 and 3.05 s still wait.
            advance(2.06)
            expect(await handle.done).toBe(true)
            if (then === 'stop') metronome.stop()
            else metronome.countIn({ beats: 4, beatsPerBar: 4, bpm: 60, lead: 0 }).cancel()
            advance(1.5)
            expect(suspends()).toBe(before)
            expect(clicks.every((c) => c.at < now())).toBe(true)
            advance(1)
            expect(suspends()).toBeGreaterThan(before)
        }
    })

    it('waits for no last click when the system stopped the sound', async () => {
        const { metronome, advance, suspends, interrupt, timeouts } = harness({ countInBars: 0 })
        const handle = metronome.countIn({ beats: 4, beatsPerBar: 4, bpm: 60, lead: 2 })
        await new Promise((resolve) => setTimeout(resolve, 0))
        advance(2.06)
        expect(await handle.done).toBe(true)
        interrupt()
        const before = suspends()
        metronome.stop()
        // Its clock stands still: a wait for it would never end.
        expect(suspends()).toBe(before + 1)
        expect(timeouts.size).toBe(0)
    })
})
