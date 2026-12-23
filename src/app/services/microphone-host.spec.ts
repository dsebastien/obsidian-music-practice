import { describe, expect, it } from 'bun:test'
import type { Reading } from '../domain/listening'
import { centsBetween } from '../domain/pitch.fixture'
import { hum, mix, noise, pluck } from '../domain/string.fixture'
import { microphoneHost } from './microphone-host'
import { BLOCK, WORKLET_NAME } from './microphone-sound'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

const RATE = 48_000
const RANGE = { lowest: 82, highest: 330 }

function setUp() {
    const answers: Reading[][] = []
    const tell = microphoneHost((readings) => answers.push(readings))
    const sound = { onmessage: null as ((event: { data: Float32Array }) => void) | null }
    tell({ type: 'listen', sampleRate: RATE, range: RANGE, sound: fake<MessagePort>(sound) })
    const play = (samples: Float32Array): Reading[] => {
        const before = answers.length
        for (let i = 0; i < samples.length; i += BLOCK)
            sound.onmessage!({ data: samples.subarray(i, i + BLOCK) })
        return answers.slice(before).flat()
    }
    return { tell, play, answers }
}
/** A string at 0.3 s, over a little noise. */
const string = (hertz: number): Float32Array =>
    mix(noise(1.3, RATE, 0.0005), RATE, [0.3, pluck({ hertz, sampleRate: RATE, seconds: 1 })])
const notes = (readings: Reading[]): Reading[] => readings.filter((r) => r.state === 'note')

describe("the microphone's worker", () => {
    it('says that it is ready, then gives readings', () => {
        const { play, answers } = setUp()
        expect(answers).toEqual([[]])
        expect(notes(play(string(110))).length).toBeGreaterThan(30)
    })

    it('hears nothing while a tone plays, nor its end after', () => {
        const { tell, play } = setUp()
        play(noise(0.5, RATE, 0.0005))
        tell({ type: 'pause' })
        expect(play(string(110))).toEqual([])
        tell({ type: 'resume', after: 0.3 })
        const tail = pluck({ hertz: 110, sampleRate: RATE, seconds: 0.25 })
        expect(play(tail)).toEqual([])
        const after = notes(play(string(165)))
        expect(after.length).toBeGreaterThan(20)
        expect(after.every((r) => Math.abs(centsBetween(r.frequency, 165)) < 5)).toBe(true)
    })

    it('forgets the string that rang before the tone', () => {
        const { tell, play } = setUp()
        expect(notes(play(string(110))).length).toBeGreaterThan(20)
        tell({ type: 'pause' })
        tell({ type: 'resume', after: 0.3 })
        expect(notes(play(noise(1, RATE, 0.0005)))).toEqual([])
    })

    it('keeps the room when the range changes', () => {
        const { tell, play } = setUp()
        const room = (seconds: number) => hum(seconds, RATE, 0.005)
        play(room(1))
        // A string rings while the tuning changes: the new range knows the room before it.
        const ringing = mix(room(2), RATE, [0, pluck({ hertz: 110, sampleRate: RATE, seconds: 2 })])
        play(ringing.subarray(0, RATE / 2))
        tell({ type: 'listen', sampleRate: RATE, range: { lowest: 73.4, highest: 330 } })
        expect(notes(play(ringing.subarray(RATE / 2, RATE))).length).toBeGreaterThan(15)
        play(ringing.subarray(RATE))
        play(room(0.3))
        expect(notes(play(room(1)))).toEqual([])
    })

    it('does not take a string that rang from the start for the room of the new range', () => {
        const { tell, play } = setUp()
        const sound = mix(
            noise(3, RATE, 0.0003),
            RATE,
            [0, pluck({ hertz: 110, sampleRate: RATE, seconds: 3, falls: 20 })],
            [1.5, pluck({ hertz: 146.8, sampleRate: RATE, seconds: 1.5, level: 0.03 })]
        ).subarray(0.1 * RATE)
        play(sound.subarray(0, 0.2 * RATE))
        tell({ type: 'listen', sampleRate: RATE, range: { lowest: 73.4, highest: 330 } })
        const after = notes(play(sound.subarray(0.2 * RATE)))
        const next = after.filter((r) => Math.abs(centsBetween(r.frequency, 146.8)) < 20)
        expect(next.length).toBeGreaterThan(40)
    })

    it('listens to a new range at once', () => {
        const { tell, play } = setUp()
        expect(notes(play(string(41.2)))).toEqual([])
        tell({ type: 'listen', sampleRate: RATE, range: { lowest: 41.2, highest: 98 } })
        expect(notes(play(string(41.2))).length).toBeGreaterThan(20)
    })
})

describe("the microphone's worklet", () => {
    interface Processor {
        port: { onmessage: (event: { data: unknown }) => void }
        process: (inputs: Float32Array[][], outputs: Float32Array[][]) => boolean
    }

    /** The script, loaded as a worklet loads it: a module that registers its processor. */
    async function processor(): Promise<Processor> {
        const made: [string, new () => Processor][] = []
        Object.assign(globalThis, {
            AudioWorkletProcessor: class {
                port = {}
            },
            registerProcessor: (name: string, type: new () => Processor) => made.push([name, type])
        })
        await import('./microphone-worklet')
        const [[name, Type]] = made as [[string, new () => Processor]]
        expect(name).toBe(WORKLET_NAME)
        return new Type()
    }

    it('hands on every sample, in order and in blocks, and writes to no output', async () => {
        const worklet = await processor()
        const got: number[] = []
        const sizes: number[] = []
        const port = {
            postMessage: (block: Float32Array) => {
                got.push(...block)
                sizes.push(block.length)
            },
            close: () => sizes.push(-1)
        }
        const quantum = (from: number) => Float32Array.from({ length: 128 }, (_, i) => from + i)
        const output = new Float32Array(128)
        // Before its port, and with no input yet: nothing, and it stays alive.
        expect(worklet.process([[quantum(-500)]], [[output]])).toBe(true)
        worklet.port.onmessage({ data: port })
        expect(worklet.process([[]], [[output]])).toBe(true)
        for (let i = 0; i < 20; i++) worklet.process([[quantum(i * 128)]], [[output]])
        expect(sizes).toEqual([BLOCK, BLOCK])
        expect(got).toEqual(Array.from({ length: 2 * BLOCK }, (_, i) => i))
        expect(output.every((v) => v === 0)).toBe(true)
        // Told to end: the audio thread lets it go.
        worklet.port.onmessage({ data: null })
        expect(worklet.process([[quantum(0)]], [[output]])).toBe(false)
        expect(sizes.at(-1)).toBe(-1)
    })
})
