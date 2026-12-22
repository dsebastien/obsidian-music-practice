import { describe, expect, it } from 'bun:test'
import { centsBetween, measuredPitch } from '../domain/pitch.fixture'
import { frequencyOf } from '../domain/tuner'
import type { GuitarSound } from '../domain/playback'
import { TunerTone } from './tuner-tone'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

class Param {
    glides: { value: number; at: number; time: number }[] = []
    constructor(public value: number) {}
    setTargetAtTime(value: number, at: number, time: number): void {
        this.glides.push({ value, at, time })
    }
}

class Source {
    buffer: { data: Float32Array; sampleRate: number } | null = null
    loop = false
    playbackRate = new Param(1)
    started: number | null = null
    stopped: number | null = null
    onended: (() => void) | null = null
    to: Gain | null = null
    connect(to: Gain): void {
        this.to = to
    }
    start(at = 0): void {
        this.started = at
    }
    stop(at = 0): void {
        this.stopped = at
    }
}

class Gain {
    gain = new Param(1)
    connected = false
    connect(): void {
        this.connected = true
    }
    disconnect(): void {
        this.connected = false
    }
}

class Context {
    currentTime = 5
    sampleRate = 48000
    destination = {}
    state = 'running'
    sources: Source[] = []
    buffers = 0
    resumed = 0
    createBufferSource(): Source {
        const source = new Source()
        this.sources.push(source)
        return source
    }
    createGain(): Gain {
        return new Gain()
    }
    createBuffer(_channels: number, length: number, sampleRate: number): unknown {
        this.buffers++
        const data = new Float32Array(length)
        return { data, sampleRate, getChannelData: () => data }
    }
    resume(): Promise<void> {
        this.resumed++
        return Promise.resolve()
    }
    close(): Promise<void> {
        this.state = 'closed'
        return Promise.resolve()
    }
}

function setUp(guitar: GuitarSound = 'steel') {
    const made: Context[] = []
    const timers: (() => void)[] = []
    const sound = { volume: 0.8, guitar }
    const win = fake<Window>({
        AudioContext: class extends Context {
            constructor() {
                super()
                made.push(this)
            }
        },
        setTimeout: (run: () => void) => timers.push(run)
    })
    const tone = new TunerTone(win, { volume: () => sound.volume, guitar: () => sound.guitar })
    const playing = (): Source[] => made.flatMap((c) => c.sources).filter((s) => !s.stopped)
    /** The pitch heard: the recording's, at the speed it plays. */
    const heard = (midi: number): number => {
        const source = playing()[0]!
        const { data, sampleRate } = source.buffer!
        const rate = source.playbackRate.glides.at(-1)?.value ?? source.playbackRate.value
        return measuredPitch(data, sampleRate, frequencyOf(midi, 440)) * rate
    }
    return { tone, made, timers, sound, playing, heard }
}

describe('the tuner tone', () => {
    it('makes no audio context before the first string', () => {
        const { made, tone } = setUp()
        tone.stop()
        tone.setReference(442)
        expect(made).toHaveLength(0)
    })

    it('plays a string in a loop, at the exact note of the reference', () => {
        for (const reference of [440, 432, 415]) {
            const { tone, made, playing, heard } = setUp()
            tone.play(40, reference)
            expect(playing()).toHaveLength(1)
            expect(playing()[0]!.loop).toBe(true)
            // A phone makes the context suspended, and suspends it when it comes back.
            expect(made[0]!.resumed).toBe(1)
            expect(playing()[0]!.to!.connected).toBe(true)
            expect(Math.abs(centsBetween(heard(40), frequencyOf(40, reference)))).toBeLessThan(0.5)
        }
    })

    it('comes to silence at the end of each turn, so the next pluck starts clean', () => {
        const { tone, playing } = setUp()
        // The low string: the high one may have died away by then.
        tone.play(40, 440)
        const { data } = playing()[0]!.buffer!
        expect(data.length / 48000).toBe(3)
        expect(Math.abs(data.at(-1)!)).toBeLessThan(0.001)
        // It still sounds just before.
        const late = data.slice(Math.round(2.7 * 48000), Math.round(2.9 * 48000))
        expect(late.some((v) => Math.abs(v) > 0.005)).toBe(true)
    })

    it('replaces the string that plays, and stops it with a short fade', () => {
        const { tone, made, playing } = setUp()
        tone.play(40, 440)
        tone.play(45, 440)
        expect(made).toHaveLength(1)
        expect(made[0]!.sources).toHaveLength(2)
        expect(playing()).toEqual([made[0]!.sources[1]!])
        const first = made[0]!.sources[0]!
        expect(first.to!.gain.glides.at(-1)!.value).toBe(0)
        expect(first.stopped! - 5).toBeLessThan(0.1)
        first.onended?.()
        expect(first.to!.connected).toBe(false)
        tone.stop()
        expect(playing()).toHaveLength(0)
    })

    it('moves a sounding string to a new reference without a new pluck', () => {
        const { tone, made, heard } = setUp()
        tone.play(45, 440)
        tone.setReference(432)
        expect(made[0]!.sources).toHaveLength(1)
        expect(Math.abs(centsBetween(heard(45), 108))).toBeLessThan(0.5)
    })

    it('glides to a new reference, a new volume and silence, without a click', () => {
        const { tone, playing } = setUp()
        tone.play(45, 440)
        const { playbackRate, to } = playing()[0]!
        tone.setReference(432)
        tone.setVolume(0.2)
        tone.stop()
        const glides = [...playbackRate.glides, ...to!.gain.glides]
        expect(glides).toHaveLength(3)
        for (const { at, time } of glides) {
            expect(at).toBe(5)
            expect(time).toBeGreaterThanOrEqual(0.005)
            expect(time).toBeLessThanOrEqual(0.05)
        }
    })

    it('follows the volume, at the start and while it sounds', () => {
        const { tone, playing, sound } = setUp()
        sound.volume = 0.3
        tone.play(40, 440)
        expect(playing()[0]!.to!.gain.value).toBe(0.3)
        tone.setVolume(0.6)
        expect(playing()[0]!.to!.gain.glides.at(-1)!.value).toBe(0.6)
    })

    it('plucks each string once per guitar sound', () => {
        const { tone, made, sound } = setUp()
        tone.play(40, 440)
        tone.play(45, 440)
        tone.play(40, 432)
        expect(made[0]!.buffers).toBe(2)
        sound.guitar = 'nylon'
        tone.play(40, 440)
        expect(made[0]!.buffers).toBe(3)
    })

    it('stops every sound and closes its audio context when the window closes', () => {
        const { tone, made, playing, timers } = setUp()
        tone.play(40, 440)
        tone.destroy()
        expect(playing()).toHaveLength(0)
        for (const run of timers) run()
        expect(made[0]!.state).toBe('closed')
        // Gone for good: a late tap makes no sound and no context.
        tone.play(40, 440)
        expect(playing()).toHaveLength(0)
        expect(made).toHaveLength(1)
    })

    it('says when the device has no Web Audio', () => {
        const tone = new TunerTone(fake<Window>({}), { volume: () => 1, guitar: () => 'steel' })
        expect(() => tone.play(40, 440)).toThrow('Web Audio')
    })
})
