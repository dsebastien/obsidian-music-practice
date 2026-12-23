/**
 * The pitch of one window of sound (#49, #153): a normalized autocorrelation by FFT, searched only
 * among the notes the instrument can play. No clock, no gate: `PitchListener` adds them.
 */
import FFT from 'fft.js'
import { LISTENING } from './listening'

/** A second-order filter, one sample at a time. */
export class Biquad {
    private x1 = 0
    private x2 = 0
    private y1 = 0
    private y2 = 0

    private constructor(
        private readonly b0: number,
        private readonly b1: number,
        private readonly a1: number,
        private readonly a2: number
    ) {}

    static highPass(hertz: number, sampleRate: number, q = Math.SQRT1_2): Biquad {
        return Biquad.of(hertz, sampleRate, q, -1)
    }

    static lowPass(hertz: number, sampleRate: number, q = Math.SQRT1_2): Biquad {
        return Biquad.of(hertz, sampleRate, q, 1)
    }

    /** `side` is 1 for a low pass, -1 for a high pass. */
    private static of(hertz: number, sampleRate: number, q: number, side: 1 | -1): Biquad {
        const angle = (2 * Math.PI * hertz) / sampleRate
        const alpha = Math.sin(angle) / (2 * q)
        const cos = Math.cos(angle)
        const a0 = 1 + alpha
        const b0 = (1 - side * cos) / 2 / a0
        return new Biquad(b0, 2 * side * b0, (-2 * cos) / a0, (1 - alpha) / a0)
    }

    next(x: number): number {
        const y =
            this.b0 * (x + this.x2) + this.b1 * this.x1 - this.a1 * this.y1 - this.a2 * this.y2
        this.x2 = this.x1
        this.x1 = x
        this.y2 = this.y1
        this.y1 = y
        return y
    }

    reset(): void {
        this.x1 = this.x2 = this.y1 = this.y2 = 0
    }
}

export interface Detection {
    /** In hertz; 0 when the window repeats at no pitch of the range. */
    frequency: number
    confidence: number
    /** In dB under full scale. */
    level: number
}

const decibels = (amplitude: number): number => 20 * Math.log10(amplitude + 1e-9)

export class PitchDetector {
    /** Samples in a window. */
    readonly length: number
    private readonly fft: FFT
    private readonly window: Float32Array
    private readonly spectrum: Float32Array
    private readonly correlation: Float32Array
    /** The energy of the first `i` samples. */
    private readonly energy: Float64Array
    /** How well the window repeats after each number of samples: 1 is perfectly. */
    private readonly match: Float32Array
    private readonly shortest: number
    private readonly longest: number

    /** `lowest` and `highest` are the limits of the search, in hertz. */
    constructor(
        private readonly sampleRate: number,
        seconds: number,
        lowest: number,
        highest: number
    ) {
        this.length = Math.round(seconds * sampleRate)
        this.shortest = Math.max(2, Math.floor(sampleRate / highest) - 1)
        this.longest = Math.min(this.length - 2, Math.ceil(sampleRate / lowest) + 1)
        let size = 2
        while (size < this.length + this.longest + 2) size *= 2
        this.fft = new FFT(size)
        this.window = new Float32Array(size)
        this.spectrum = new Float32Array(2 * size)
        this.correlation = new Float32Array(2 * size)
        this.energy = new Float64Array(this.length + 1)
        this.match = new Float32Array(this.longest + 2)
    }

    /** `ring` holds `length` samples, the oldest at `start`. */
    detect(ring: Float32Array, start: number): Detection {
        const { energy, length, match, shortest, longest } = this
        this.load(ring, start)
        const total = energy[length]!
        const level = decibels(Math.sqrt(total / length))
        const none: Detection = { frequency: 0, confidence: 0, level }
        if (total < 1e-12) return none
        this.correlate()

        let best = 0
        for (let lag = shortest; lag <= longest; lag++)
            if (match[lag]! > best && this.isPeak(lag)) best = match[lag]!
        if (best <= 0) return none
        // The first peak close to the best one: a string also repeats after 2, 3... periods.
        const { clear, share, unclearShare } = LISTENING.peak
        const enough = best * (best > clear ? share : unclearShare)
        let first = shortest
        while (!(this.isPeak(first) && match[first]! >= enough)) first++

        const aside = this.offset(first)
        const top = match[first]! - 0.25 * (match[first - 1]! - match[first + 1]!) * aside
        const confidence = Math.min(1, top)
        const period = this.refine(first + aside, confidence)
        return { frequency: this.sampleRate / period, confidence, level }
    }

    /** The window without its mean, then silence, and its running energy. */
    private load(ring: Float32Array, start: number): void {
        const { window, energy, length } = this
        let mean = 0
        for (let i = 0; i < length; i++) mean += window[i] = ring[(start + i) % length]!
        mean /= length
        window.fill(0, length)
        for (let i = 0; i < length; i++) {
            window[i]! -= mean
            energy[i + 1] = energy[i]! + window[i]! * window[i]!
        }
    }

    private correlate(): void {
        const { spectrum, correlation, energy, length, match } = this
        this.fft.realTransform(spectrum, this.window)
        this.fft.completeSpectrum(spectrum)
        for (let i = 0; i < spectrum.length; i += 2) {
            spectrum[i] = spectrum[i]! ** 2 + spectrum[i + 1]! ** 2
            spectrum[i + 1] = 0
        }
        this.fft.inverseTransform(correlation, spectrum)
        for (let lag = this.shortest - 1; lag <= this.longest + 1; lag++) {
            const both = energy[length - lag]! + energy[length]! - energy[lag]!
            match[lag] = (2 * correlation[2 * lag]!) / (both + 1e-12)
        }
    }

    private isPeak(lag: number): boolean {
        const { match } = this
        return match[lag]! >= match[lag - 1]! && match[lag]! >= match[lag + 1]!
    }

    /** Where the top is around a peak, in samples from it: a parabola through three points. */
    private offset(lag: number): number {
        const [before, at, after] = [this.match[lag - 1]!, this.match[lag]!, this.match[lag + 1]!]
        const bend = before - 2 * at + after
        return bend ? (0.5 * (before - after)) / bend : 0
    }

    /** The period, more exact: read again at each later multiple that still repeats well. */
    private refine(found: number, confidence: number): number {
        const { match, longest, length } = this
        let period = found
        for (let k = 2; k * period < longest - 1 && k * period < length * 0.67; k++) {
            const around = Math.round(k * period)
            const reach = Math.max(1, Math.round(period * 0.04))
            let peak = around
            for (let lag = around - reach; lag <= Math.min(longest, around + reach); lag++)
                if (match[lag]! > match[peak]!) peak = lag
            const moved = Math.abs(peak / k - period)
            if (
                match[peak]! < 0.8 * confidence ||
                !this.isPeak(peak) ||
                moved > period * 0.012 + 0.6 / k
            )
                break
            period = (peak + this.offset(peak)) / k
        }
        return period
    }
}
