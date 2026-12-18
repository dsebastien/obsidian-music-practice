import { describe, expect, it } from 'bun:test'
import {
    CLICK_SOUNDS,
    clickLevel,
    createDefaultMetronomeSettings,
    tickKind,
    type ClickSound,
    type TickKind
} from '../domain/metronome'
import { BEEP_FREQUENCY, LONGEST_CLICK, playClick, VOICES } from './click-sound'
import { peakOf, RenderContext, rmsOf, spectrumOf } from './click-render.fixture'

const fake = <T>(value: unknown): T => value as T

type Call = [string, ...number[]]

/** An audio context that records every node it makes and every call on them. */
function recorder() {
    const calls: { node: string; calls: Call[]; values: Record<string, unknown> }[] = []
    const param = (log: Call[], name: string) => ({
        set value(v: number) {
            log.push([`${name}=`, v])
        },
        setValueAtTime: (v: number, t: number) => log.push([`${name}.set`, v, t]),
        exponentialRampToValueAtTime: (v: number, t: number) => log.push([`${name}.exp`, v, t])
    })
    const node = (kind: string) => {
        const log: Call[] = []
        const values: Record<string, unknown> = {}
        calls.push({ node: kind, calls: log, values })
        const n: Record<string, unknown> = {
            connect: (to: { kind?: string }) => {
                log.push([`connect:${to.kind ?? 'destination'}`])
                return to
            },
            start: (t: number) => log.push(['start', t]),
            stop: (t: number) => log.push(['stop', t]),
            kind
        }
        return { n, log, values }
    }
    const context = {
        sampleRate: 48000,
        createOscillator() {
            const { n, log, values } = node('oscillator')
            n['frequency'] = param(log, 'frequency')
            Object.defineProperty(n, 'type', {
                set: (v: string) => (values['type'] = v)
            })
            return n
        },
        createGain() {
            const { n, log } = node('gain')
            n['gain'] = param(log, 'gain')
            return n
        },
        createBiquadFilter() {
            const { n, log, values } = node('filter')
            n['frequency'] = param(log, 'frequency')
            n['Q'] = param(log, 'Q')
            Object.defineProperty(n, 'type', { set: (v: string) => (values['type'] = v) })
            return n
        },
        createBufferSource() {
            const { n } = node('noise')
            return n
        },
        createBuffer: (_c: number, length: number) => {
            const data = new Float32Array(length)
            return { getChannelData: () => data }
        }
    }
    return { context: fake<BaseAudioContext>(context), calls }
}

const destination = fake<AudioNode>({ kind: 'destination' })
const KINDS: TickKind[] = ['accent', 'beat', 'sub', 'count']

describe('the beep (#161): the first versions click, unchanged', () => {
    it('pins its pitches', () => {
        expect(BEEP_FREQUENCY).toEqual({ accent: 1600, beat: 1100, sub: 800, count: 2000 })
    })

    it('is one sine at the kind pitch, 2 ms up and down by 50 ms, stopped at 60 ms', () => {
        const { context, calls } = recorder()
        const sources = playClick(context, destination, 'beep', 'beat', 10, 0.49)
        expect(sources).toHaveLength(1)
        expect(calls.map((c) => c.node)).toEqual(['oscillator', 'gain'])
        const [osc, gain] = calls
        // No wave type set: the oscillator's own sine, as before.
        expect(osc!.values['type']).toBeUndefined()
        expect(osc!.calls).toEqual([
            ['frequency=', 1100],
            ['connect:gain'],
            ['start', 10],
            ['stop', 10.06]
        ])
        expect(gain!.calls).toEqual([
            ['gain.set', 0.0001, 10],
            ['gain.exp', 0.49, 10.002],
            ['gain.exp', 0.0001, 10.05],
            ['connect:destination']
        ])
    })

    it('never ramps to 0 (an exponential ramp needs a level above 0)', () => {
        const { context, calls } = recorder()
        playClick(context, destination, 'beep', 'sub', 0, 0)
        expect(calls[1]!.calls[1]).toEqual(['gain.exp', 0.0001, 0.002])
    })
})

describe('a kind of click the plugin does not know (a later library may add one)', () => {
    const unknown = fake<TickKind>('roll')

    for (const sound of CLICK_SOUNDS) {
        it(`${sound}: plays it as a plain beat, without throwing`, () => {
            const asked = recorder()
            let sources: AudioScheduledSourceNode[] = []
            expect(() => {
                sources = playClick(asked.context, destination, sound, unknown, 2, 0.5)
            }).not.toThrow()
            expect(sources.length).toBeGreaterThan(0)
            const starts = asked.calls.flatMap((c) => c.calls.filter((x) => x[0] === 'start'))
            expect(starts).toEqual(sources.map(() => ['start', 2]))
            // Every value set is a number: no pitch of an unknown kind (undefined).
            for (const call of asked.calls.flatMap((c) => c.calls))
                for (const value of call.slice(1)) expect(Number.isFinite(value)).toBe(true)
            const beat = recorder()
            playClick(beat.context, destination, sound, 'beat', 2, 0.5)
            expect(asked.calls).toEqual(beat.calls)
        })
    }
})

describe('every other sound (#161)', () => {
    const sounds = CLICK_SOUNDS.filter((s) => s !== 'beep')

    /** What tells a kind apart: its pitches and its filter, without the levels. */
    const timbre = (sound: (typeof sounds)[number], kind: TickKind): string => {
        const v = VOICES[sound][kind]
        return JSON.stringify({
            tones: v.tones.map((t) => [t.type, t.frequency, t.to]),
            noise: v.noise ? [v.noise.filter, v.noise.frequency] : null,
            band: v.band ?? null,
            decay: v.decay
        })
    }

    for (const sound of sounds) {
        it(`${sound}: each kind of click differs by pitch or timbre, not by level alone`, () => {
            const seen = new Set(KINDS.map((k) => timbre(sound, k)))
            expect(seen.size).toBe(KINDS.length)
        })

        it(`${sound}: starts exactly at the time asked, and is over within ${LONGEST_CLICK} s`, () => {
            for (const kind of KINDS) {
                const { context, calls } = recorder()
                const at = 3.25
                const sources = playClick(context, destination, sound, kind, at, 0.7)
                expect(sources.length).toBeGreaterThan(0)
                const starts = calls.flatMap((c) => c.calls.filter((x) => x[0] === 'start'))
                const stops = calls.flatMap((c) => c.calls.filter((x) => x[0] === 'stop'))
                expect(starts.length).toBe(sources.length)
                for (const s of starts) expect(s[1]).toBe(at)
                for (const s of stops) expect(s[1]! - at).toBeLessThanOrEqual(LONGEST_CLICK)
                // Every envelope starts silent at `at` and peaks after the attack.
                const sets = calls.flatMap((c) => c.calls.filter((x) => x[0] === 'gain.set'))
                for (const s of sets) expect(s).toEqual(['gain.set', 0.0001, at])
                // One way out, to the destination given.
                const out = calls.flatMap((c) =>
                    c.calls.filter((x) => x[0] === 'connect:destination')
                )
                expect(out).toHaveLength(1)
            }
        })

        it(`${sound}: a louder level gives louder peaks`, () => {
            const peaks = (level: number) => {
                const { context, calls } = recorder()
                playClick(context, destination, sound, 'beat', 0, level)
                return calls.flatMap((c) =>
                    c.calls.filter((x) => x[0] === 'gain.exp' && x[1]! > 0.0001).map((x) => x[1]!)
                )
            }
            const soft = peaks(0.2)
            const loud = peaks(0.8)
            loud.forEach((p, i) => expect(p).toBeGreaterThan(soft[i]!))
        })
    }
})

// Measured: the clicks rendered offline by `click-render.fixture.ts`, which gives Chrome's own
// numbers (peak, RMS, spectrum) to the third decimal for these voices.
const RATE = 48000
const AT = 0.01
const MAX = { volume: 1, accentVolume: 1, subVolume: 1 }
const DEFAULTS = createDefaultMetronomeSettings()
/** Under full scale, with a margin (about 0.9 dB). */
const CEILING = 0.9
const dB = (a: number, b: number): number => 20 * Math.log10(a / b)

/** One click alone at `level`: its samples from its start. */
function rendered(sound: ClickSound, kind: TickKind, level: number): Float32Array {
    const context = new RenderContext(RATE)
    playClick(fake(context), fake(context.destination), sound, kind, AT, level)
    return context.render(0.5).subarray(Math.ceil(AT * RATE))
}

/** Loudness: the RMS of the click's first 50 ms (what the review measured). */
const loudness = (sound: ClickSound, kind: TickKind, level: number): number =>
    rmsOf(rendered(sound, kind, level), 0, 0.05 * RATE)

/** The click's spectrum over its first 8192 samples (170 ms). */
const spectrum = (sound: ClickSound, kind: TickKind, level: number): [number, number][] =>
    spectrumOf(rendered(sound, kind, level), 0, 8192, RATE)

const energy = (bins: [number, number][], from = 0): number =>
    bins.filter(([hz]) => hz >= from).reduce((sum, [, power]) => sum + power, 0)

describe('click levels and peaks (#161, measured)', () => {
    const sounds = CLICK_SOUNDS.filter((s) => s !== 'beep')

    it("the renderer gives Chrome's numbers (OfflineAudioContext) for the beep's beat", () => {
        const level = clickLevel(MAX, 'beat')
        expect(peakOf(rendered('beep', 'beat', level))).toBeCloseTo(0.694, 3)
        expect(loudness('beep', 'beat', level)).toBeCloseTo(0.1185, 4)
    })

    it('the beep still peaks under full scale at the maximum settings', () => {
        for (const kind of KINDS)
            expect(peakOf(rendered('beep', kind, clickLevel(MAX, kind)))).toBeLessThan(1)
    })

    for (const sound of sounds) {
        it(`${sound}: every kind peaks under ${CEILING} at the maximum settings`, () => {
            for (const kind of KINDS)
                expect(peakOf(rendered(sound, kind, clickLevel(MAX, kind)))).toBeLessThan(CEILING)
        })

        it(`${sound}: its beat is within 3 dB of the beep's beat`, () => {
            const level = clickLevel(DEFAULTS, 'beat')
            const gap = dB(loudness(sound, 'beat', level), loudness('beep', 'beat', level))
            expect(Math.abs(gap)).toBeLessThanOrEqual(3)
        })

        it(`${sound}: accent, beat and subdivision step as the beep's do (within 2 dB), clearly`, () => {
            const step = (s: ClickSound, upper: TickKind, lower: TickKind): number =>
                dB(
                    loudness(s, upper, clickLevel(DEFAULTS, upper)),
                    loudness(s, lower, clickLevel(DEFAULTS, lower))
                )
            for (const [upper, lower] of [
                ['accent', 'beat'],
                ['beat', 'sub']
            ] as const) {
                const own = step(sound, upper, lower)
                expect(Math.abs(own - step('beep', upper, lower))).toBeLessThanOrEqual(2)
                expect(own).toBeGreaterThanOrEqual(1.5)
            }
            // The count-in as loud as the beep's, within 3 dB.
            const level = clickLevel(DEFAULTS, 'count')
            expect(
                Math.abs(dB(loudness(sound, 'count', level), loudness('beep', 'count', level)))
            ).toBeLessThanOrEqual(3)
        })

        it(`${sound}: a dense run (300 BPM in sixteenths, maximum settings) stays under ${CEILING}`, () => {
            // Tails overlap: a click every 50 ms, after a bar of count-in.
            const context = new RenderContext(RATE)
            const beat = 60 / 300
            let at = 0.05
            for (let n = 0; n < 4; n++, at += beat) {
                const kind: TickKind = n ? 'beat' : 'count'
                playClick(
                    fake(context),
                    fake(context.destination),
                    sound,
                    kind,
                    at,
                    clickLevel(MAX, kind)
                )
            }
            for (let n = 0; at < 6; n++, at += beat / 4) {
                const kind = tickKind(n, 4, 4)
                playClick(
                    fake(context),
                    fake(context.destination),
                    sound,
                    kind,
                    at,
                    clickLevel(MAX, kind)
                )
            }
            expect(peakOf(context.render(6.5))).toBeLessThan(CEILING)
        })
    }

    it('lowDrum: the accent and the beat are heard on small speakers, and differ there', () => {
        const above = (kind: TickKind) => {
            const bins = spectrum('lowDrum', kind, clickLevel(DEFAULTS, kind))
            const high = bins.filter(([hz]) => hz >= 200 && hz <= 1000)
            const main = high.reduce((best, bin) => (bin[1] > best[1] ? bin : best))[0]
            return { share: energy(bins, 200) / energy(bins), power: energy(bins, 200), main }
        }
        const accent = above('accent')
        const beat = above('beat')
        // At least a third of the energy above 200 Hz (it was 1 % and 6 %).
        expect(accent.share).toBeGreaterThanOrEqual(1 / 3)
        expect(beat.share).toBeGreaterThanOrEqual(1 / 3)
        // There, a pitch apart (at least a major third) and the accent louder.
        expect(Math.max(accent.main, beat.main) / Math.min(accent.main, beat.main)).toBeGreaterThan(
            1.25
        )
        expect(dB(Math.sqrt(accent.power), Math.sqrt(beat.power))).toBeGreaterThanOrEqual(1.5)
    })
})
