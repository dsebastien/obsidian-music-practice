import { describe, expect, it } from 'bun:test'
import { lightPlayer, type Click, type ClickKind, type NoteEvent } from '@dsebastien/music-notation'
import {
    CLICK_SOUNDS,
    createDefaultMetronomeSettings,
    type ClickSound,
    type MetronomeSettings,
    type TickKind
} from '../domain/metronome'
import { clickLevelOf, libraryClick } from './library-click'

const fake = <T>(value: unknown): T => value as T

/** True only when both unions hold the same names: `tsc` fails here when they part. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
const SAME_KINDS: Same<ClickKind, TickKind> = true
const KINDS: readonly ClickKind[] = ['accent', 'beat', 'sub', 'count']

interface Played {
    destination: unknown
    sound: ClickSound
    kind: TickKind
    at: number
    level: number
}

function harness(settings: Partial<MetronomeSettings> = {}) {
    const config: MetronomeSettings = { ...createDefaultMetronomeSettings(), ...settings }
    const played: Played[] = []
    const click = libraryClick(
        () => config,
        (_context, destination, sound, kind, at, level) => {
            played.push({ destination, sound, kind, at, level })
            return []
        }
    )
    return { click, played, config }
}

const destination = fake<AudioNode>({ name: 'the notes' })
const context = fake<BaseAudioContext>({ destination: { name: 'the speakers' } })
const given = (kind: ClickKind, time: number, level = 0.46): Click => ({
    kind,
    time,
    level,
    context,
    destination
})

describe('libraryClick: the metronome sound for the clicks the library plays (#161)', () => {
    it("has the plugin's kinds of click, name for name", () => {
        expect(SAME_KINDS).toBe(true)
        const { click, played } = harness({ sound: 'woodBlock' })
        for (const kind of KINDS) void click(given(kind, 1))
        expect(played.map((p) => p.kind)).toEqual(['accent', 'beat', 'sub', 'count'])
    })

    it('plays the chosen sound at the time it is given, into the node it is given', () => {
        const { click, played } = harness({ sound: 'cowbell' })
        void click(given('accent', 3.25))
        expect(played).toEqual([
            { destination, sound: 'cowbell', kind: 'accent', at: 3.25, level: 0.46 }
        ])
    })

    it("plays the plugin's beep with the beep, so one choice is one sound everywhere", () => {
        const { click, played } = harness({ sound: 'beep' })
        void click(given('beat', 2))
        expect(played[0]?.sound).toBe('beep')
    })

    it("is as loud as the library's tick with the default shares, for every kind", () => {
        // The tick's level is the library's, from the click's velocity: the count-in stays
        // the loud one, and the click stays under the notes as the tick does.
        const { click, played } = harness()
        const levels = { accent: 0.46, beat: 0.38, sub: 0.3, count: 0.575 }
        for (const kind of KINDS) void click(given(kind, 1, levels[kind]))
        expect(played.map((p) => p.level)).toEqual([0.46, 0.38, 0.3, 0.575])
    })

    it("scales the tick's level by the metronome's share over the default share, never by its volume", () => {
        const { click, played } = harness({ volume: 0.3, accentVolume: 0.5, subVolume: 0.7 })
        for (const kind of KINDS) void click(given(kind, 1, 0.4))
        // accent 0.5 / 1, beat 0.7 / 0.7, subdivision 0.7 / 0.35, count-in 0.8 / 0.8.
        const levels = played.map((p) => p.level)
        expect(levels[0]).toBeCloseTo(0.2, 12)
        expect(levels[1]).toBeCloseTo(0.4, 12)
        expect(levels[2]).toBeCloseTo(0.8, 12)
        expect(levels[3]).toBeCloseTo(0.4, 12)
        // The pure function, kind by kind, with the same numbers.
        const settings = { ...createDefaultMetronomeSettings(), accentVolume: 0.5, subVolume: 0.7 }
        expect(clickLevelOf('accent', 0.4, settings)).toBeCloseTo(0.2, 12)
        expect(clickLevelOf('beat', 0.4, settings)).toBeCloseTo(0.4, 12)
        expect(clickLevelOf('sub', 0.4, settings)).toBeCloseTo(0.8, 12)
        expect(clickLevelOf('count', 0.4, settings)).toBeCloseTo(0.4, 12)
    })

    it('makes the accent or the subdivisions silent when their share is 0', () => {
        const { click, played } = harness({ accentVolume: 0, subVolume: 0 })
        for (const kind of KINDS) void click(given(kind, 1, 0.4))
        expect(played.map((p) => p.level)).toEqual([0, 0.4, 0, 0.4])
    })

    it('reads the sound at each click: a new choice is heard at the next one', () => {
        const { click, played, config } = harness({ sound: 'hiHat' })
        void click(given('beat', 1))
        config.sound = 'lowDrum'
        void click(given('beat', 1.5))
        expect(played.map((p) => p.sound)).toEqual(['hiHat', 'lowDrum'])
    })

    it('hands a kind it does not know (a later library may add one) as a plain beat', () => {
        const { click, played } = harness({ sound: 'woodBlock' })
        void click(given(fake<ClickKind>('roll'), 2, 0.4))
        expect(played).toEqual([
            { destination, sound: 'woodBlock', kind: 'beat', at: 2, level: 0.4 }
        ])
    })
})

/**
 * An audio context that records the start of every source and every value set on a node, and
 * takes any other call: enough for the plugin's real sounds.
 */
function soundContext() {
    const starts: number[] = []
    const values: unknown[] = []
    const callable = (): unknown =>
        new Proxy(() => {}, {
            get: (_target, prop) => {
                if (prop === 'then') return undefined
                if (prop === 'start') return (at: number) => starts.push(at)
                if (prop === 'getChannelData') return () => new Float32Array(16)
                return callable()
            },
            apply: () => callable(),
            set: (_target, _prop, value) => {
                values.push(value)
                return true
            }
        })
    const context = fake<BaseAudioContext>({
        sampleRate: 48000,
        createGain: callable,
        createOscillator: callable,
        createBiquadFilter: callable,
        createBufferSource: callable,
        createBuffer: callable
    })
    return { context, starts, values }
}

describe('libraryClick with a kind of click it does not know, in every sound', () => {
    for (const sound of CLICK_SOUNDS) {
        it(`${sound}: schedules a click at its time, without throwing`, () => {
            const { context: audio, starts, values } = soundContext()
            const click = libraryClick(() => ({ ...createDefaultMetronomeSettings(), sound }))
            expect(() => {
                void click({
                    kind: fake<ClickKind>('roll'),
                    time: 2,
                    level: 0.4,
                    context: audio,
                    destination
                })
            }).not.toThrow()
            expect(starts.length).toBeGreaterThan(0)
            for (const at of starts) expect(at).toBe(2)
            // Numbers and wave or filter types only: no pitch of an unknown kind (undefined).
            for (const value of values)
                if (typeof value === 'number' || value === undefined)
                    expect(Number.isFinite(value)).toBe(true)
        })
    }
})

/**
 * An audio context that takes every call: enough for the library's light synthesizer to play a
 * pass. Its `destination` is a marked object, to tell it from the notes' node.
 */
function lightWindow(now: number) {
    const callable = (): unknown =>
        new Proxy(() => {}, {
            get: (_target, prop) => (prop === 'then' ? undefined : callable()),
            apply: () => callable(),
            set: () => true
        })
    const speakers = { speakers: true }
    class Context {
        currentTime = now
        sampleRate = 48000
        destination = speakers
        resume = () => Promise.resolve()
        createGain = () => callable()
        createOscillator = () => callable()
        createPeriodicWave = () => callable()
        createBufferSource = () => callable()
        createBiquadFilter = () => callable()
        createConvolver = () => callable()
        createBuffer = () => callable()
    }
    const win = fake<Window>({
        AudioContext: Context,
        setTimeout: () => 0,
        clearTimeout: () => {}
    })
    return { win, speakers }
}

describe("libraryClick through the library's light synthesizer", () => {
    it('gets the time on the clock the notes play on, and their node, never the speakers', () => {
        const { win, speakers } = lightWindow(7)
        const clicks: Click[] = []
        const events: NoteEvent[] = [
            { midi: 40, time: 0, duration: 0.4 },
            { midi: 88, time: 0, duration: 0.05, velocity: 92, kind: 'click' },
            { midi: 84, time: 0.5, duration: 0.05, velocity: 76, kind: 'click' }
        ]
        lightPlayer(win).play(events, {
            sound: 'guitar',
            volume: 0.5,
            effects: { dry: true },
            clickSound: (click) => {
                clicks.push(click)
            }
        })
        expect(clicks.map((c) => c.kind)).toEqual(['accent', 'beat'])
        // The library's lead before the first note, then the click's own time in the pass.
        expect(clicks[0]?.time).toBeCloseTo(7.05, 9)
        expect(clicks[1]?.time).toBeCloseTo(7.55, 9)
        for (const c of clicks) expect(c.destination).not.toBe(speakers)
    })
})
