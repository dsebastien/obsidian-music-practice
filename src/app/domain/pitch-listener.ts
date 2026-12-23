/**
 * From sound to readings (#49, #153): filters, half the rate, the detector, then what makes its
 * readings safe to show: the level of the room, the plucks, the jumps, the smoothing. No DOM: it
 * runs in a worker, and in the specs.
 */
import { LISTENING } from './listening'
import type { ListeningRange, Reading } from './listening'
import { Biquad, PitchDetector } from './pitch-detector'
import type { Detection } from './pitch-detector'

/** The detector works at about this rate, in hertz: half of what most devices record. */
const WORKING_RATE = 24_000
/** In dB: no room is said to be quieter. */
const QUIETEST = -100

export class PitchListener {
    private readonly detector: PitchDetector
    private readonly filters: Biquad[]
    private readonly bright: Biquad
    /** One sample out of this many goes to the detector. */
    private readonly every: number
    private readonly hop: number
    private readonly block: number

    private readonly ring: Float32Array
    private at = 0
    /** Samples of the ring that hold sound; no reading before it is full. */
    private filled = 0
    private count = 0
    private sinceReading = 0

    private blockEnergy = 0
    private blockCount = 0
    private blocks: number[] = []
    private pluckedAt = -Infinity

    /** The level of the room, in dB; null before the first reading. */
    private roomLevel: number | null
    /** What sounds since the start can be a string that rang already: `roomLevel` is its own. */
    private doubt = false
    /** How much of a pitch the room itself has: noise has little, a hum a lot. */
    private roomPitch: number | null = null
    private open = false
    /** Since a tone, until a silence, a pluck or a note: what sounds can have rung before it. */
    private rang = false
    /** The gate opened without a pluck: a hum does, and so does a very soft string. */
    private crept = false
    /** The last levels, to tell a steady sound. */
    private levels: number[] = []
    private noteAt = -Infinity
    private jumpedAt: number | null = null
    /** The last pitches, on a logarithmic scale (1 is an octave), and the smoothed one. */
    private pitches: number[] = []
    private smooth: number | null = null

    constructor(
        private readonly sampleRate: number,
        range: ListeningRange,
        /** The level of the room, from a listener before this one. */
        room: number | null = null
    ) {
        this.roomLevel = room
        const { reach, window, filter, rate, pluck } = LISTENING
        const lowest = range.lowest * 2 ** (-reach / 12)
        const highest = range.highest * 2 ** (reach / 12)
        this.every = Math.max(1, Math.round(sampleRate / WORKING_RATE))
        const working = sampleRate / this.every
        const seconds = Math.max(window.shortest, window.periods / range.lowest)
        this.detector = new PitchDetector(working, seconds, lowest, highest)
        this.ring = new Float32Array(this.detector.length)
        const alias = working * 0.36
        this.filters = [
            Biquad.highPass(lowest * filter.highPass, sampleRate),
            Biquad.lowPass(filter.lowPass, sampleRate),
            // Nothing may stay over half the working rate: a fourth-order low pass.
            Biquad.lowPass(alias, sampleRate, 0.5412),
            Biquad.lowPass(alias, sampleRate, 1.3066)
        ]
        this.bright = Biquad.highPass(pluck.above, sampleRate)
        this.hop = Math.round(sampleRate / rate)
        this.block = Math.round(pluck.block * sampleRate)
    }

    /** The level of the room, in dB; null while it is not known. */
    get room(): number | null {
        return this.doubt ? null : this.roomLevel
    }

    /** Sound in, the readings it completes out. */
    push(samples: Float32Array): Reading[] {
        const readings: Reading[] = []
        for (const sample of samples) {
            // A device often starts with pure silence: it says nothing about the room.
            if (sample === 0 && this.filled === 0) {
                this.count++
                continue
            }
            this.watchPluck(sample)
            let filtered = sample
            for (const filter of this.filters) filtered = filter.next(filtered)
            if (this.count % this.every === 0) {
                this.ring[this.at] = filtered
                this.at = (this.at + 1) % this.ring.length
                this.filled++
            }
            this.count++
            if (++this.sinceReading >= this.hop) {
                this.sinceReading = 0
                if (this.filled >= this.ring.length) readings.push(this.read())
            }
        }
        return readings
    }

    /** Forgets the sound, not the level of the room: after a tone the microphone also heard. */
    clear(): void {
        for (const filter of [...this.filters, this.bright]) filter.reset()
        this.ring.fill(0)
        this.at = this.filled = this.sinceReading = 0
        this.blockEnergy = this.blockCount = 0
        this.blocks = []
        this.levels = []
        this.pluckedAt = this.noteAt = -Infinity
        this.open = false
        this.rang = true
        this.forgetPitch()
    }

    private get now(): number {
        return this.count / this.sampleRate
    }

    private forgetPitch(): void {
        this.pitches = []
        this.smooth = null
    }

    /** A pluck is heard in the bright part of the sound, also while the string still rings. */
    private watchPluck(sample: number): void {
        const { ratio, blocks, least, apart } = LISTENING.pluck
        this.blockEnergy += this.bright.next(sample) ** 2
        if (++this.blockCount < this.block) return
        const loud = Math.sqrt(this.blockEnergy / this.blockCount)
        this.blockEnergy = this.blockCount = 0
        if (
            this.blocks.length === blocks &&
            loud > least &&
            loud > ratio * Math.max(...this.blocks) &&
            this.now - this.pluckedAt > apart
        ) {
            this.pluckedAt = this.now
            this.rang = false
            if (!this.open) this.enter(this.doubt)
            this.forgetPitch()
        }
        this.blocks.push(loud)
        if (this.blocks.length > blocks) this.blocks.shift()
    }

    private read(): Reading {
        const { gate, confidence, faint, attack } = LISTENING
        const now = this.now
        const heard = this.detector.detect(this.ring, this.at)
        const goesOn = this.goesOn(heard)
        const strong = this.passesGate(heard, now, goesOn)
        const least = goesOn ? faint.confidence : confidence
        const reading = (state: Reading['state'], frequency = 0): Reading => ({
            time: now,
            frequency,
            confidence: heard.confidence,
            level: heard.level,
            state
        })
        if (!strong) this.rang = false
        if (!strong || heard.confidence < least) {
            if (now - this.noteAt > gate.forget) this.forgetPitch()
            return reading(strong ? 'unclear' : 'quiet')
        }
        if (now - this.pluckedAt < attack) return reading('attack')
        const frequency = this.settle(Math.log2(heard.frequency), now)
        // An `attack` counts as a pluck: a string that rang before the tone had none.
        if (frequency === null) return reading(this.rang ? 'unclear' : 'attack')
        this.rang = false
        return reading('note', frequency)
    }

    /**
     * Whether the sound is a string's. The level of the room is learned only while no string
     * sounds, so a steady hum, which is a perfect tone, becomes part of the room.
     */
    private passesGate({ level, confidence }: Detection, now: number, goesOn: boolean): boolean {
        const { gate, steady, faint } = LISTENING
        if (this.roomLevel === null) {
            this.roomLevel = Math.max(QUIETEST, level)
            this.doubt = true
        }
        this.levels.push(level)
        if (this.levels.length > steady.plucked * LISTENING.rate) this.levels.shift()
        // Noise has no pitch, and a hum does not fade: that is the room, not a string.
        if (confidence < LISTENING.confidence || this.isSteady(steady.start)) this.doubt = false
        if (!this.open && level >= this.roomLevel + gate.open && level > gate.lowest)
            this.enter(true)
        if (this.open && this.isSteady(this.crept ? steady.room : steady.plucked)) {
            this.roomLevel = level
            this.leave()
        }
        if (!this.open) {
            this.roomPitch ??= confidence
            this.roomPitch += 0.05 * (confidence - this.roomPitch)
        }
        const stay = goesOn ? faint.stay : gate.stay
        const strong = this.open && level >= Math.max(gate.lowest, this.roomLevel + stay)
        if (!this.open)
            this.roomLevel = Math.max(
                QUIETEST,
                this.roomLevel + (level < this.roomLevel ? 0.2 : 0.05) * (level - this.roomLevel)
            )
        else if (!strong && now - Math.max(this.noteAt, this.pluckedAt) > gate.forget) this.leave()
        return strong
    }

    /** Whether this is still the string that sounds, over a room of noise. */
    private goesOn({ frequency, confidence }: Detection): boolean {
        const { faint } = LISTENING
        const noise = this.roomPitch !== null && this.roomPitch < faint.confidence
        if (!noise || this.smooth === null || confidence < faint.confidence) return false
        return Math.abs(Math.log2(frequency) - this.smooth) <= faint.cents / 1200
    }

    private enter(crept: boolean): void {
        this.open = true
        this.crept = crept
        this.levels = []
        // The level of a string that rang already says nothing about the room.
        if (this.doubt) this.roomLevel = QUIETEST
        this.doubt = false
    }

    private leave(): void {
        this.open = false
        this.forgetPitch()
    }

    /** Whether the level kept still for so long. The mean of each part takes the noise out. */
    private isSteady(seconds: number): boolean {
        const { part, decibels } = LISTENING.steady
        const size = Math.round(part * LISTENING.rate)
        const last = this.levels.slice(-Math.round(seconds * LISTENING.rate))
        if (last.length < Math.round(seconds * LISTENING.rate)) return false
        const means: number[] = []
        for (let i = 0; i < last.length; i += size)
            means.push(last.slice(i, i + size).reduce((sum, level) => sum + level, 0) / size)
        return Math.max(...means) - Math.min(...means) <= decibels
    }

    /** The smoothed frequency, or null while it is too early to trust the pitch. */
    private settle(pitch: number, now: number): number | null {
        const { jump, smoothing } = LISTENING
        const far = jump.cents / 1200
        // Without a new pluck a string can't jump: an octave slip, unless it stays.
        if (this.smooth !== null && Math.abs(pitch - this.smooth) > far) {
            this.jumpedAt ??= now
            if (now - this.jumpedAt < jump.wait) return null
            this.forgetPitch()
        }
        this.jumpedAt = null
        this.noteAt = now
        this.pitches.push(pitch)
        if (this.pitches.length > smoothing.median) this.pitches.shift()
        if (this.pitches.length < smoothing.least) return null
        const middle = [...this.pitches].sort((a, b) => a - b)[this.pitches.length >> 1]!
        this.smooth =
            this.smooth === null || Math.abs(middle - this.smooth) > far
                ? middle
                : this.smooth + smoothing.factor * (middle - this.smooth)
        return 2 ** this.smooth
    }
}
