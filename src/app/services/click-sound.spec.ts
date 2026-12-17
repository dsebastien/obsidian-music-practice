import { describe, expect, it } from 'bun:test'
import { CLICK_SOUNDS, type TickKind } from '../domain/metronome'
import { BEEP_FREQUENCY, LONGEST_CLICK, playClick, VOICES } from './click-sound'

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
