/**
 * An offline renderer of the few Web Audio nodes the click sounds use (#161), for specs: bun has no
 * audio context. Oscillators (band-limited and normalized as Chromium builds its basic waves),
 * buffer sources, gains with set and exponential ramps, and biquad filters with the Web Audio
 * spec's coefficients. The graph is linear, so each path from a source to the destination is
 * rendered on its own and the paths are summed.
 */

type ParamEvent = { kind: 'set' | 'exp'; value: number; time: number }

class Param {
    events: ParamEvent[] = []
    constructor(public value: number) {}
    setValueAtTime(value: number, time: number): this {
        this.events.push({ kind: 'set', value, time })
        return this
    }
    exponentialRampToValueAtTime(value: number, time: number): this {
        this.events.push({ kind: 'exp', value, time })
        return this
    }
    /** The value at `t` (seconds), as the Web Audio spec computes it for these two events. */
    at(t: number): number {
        let value = this.value
        let from = { value: this.value, time: 0 }
        for (const e of this.events) {
            if (e.time <= t) {
                value = e.value
                from = e
                continue
            }
            if (e.kind === 'exp' && from.value > 0 && e.value > 0)
                return (
                    from.value *
                    Math.pow(e.value / from.value, (t - from.time) / (e.time - from.time))
                )
            return value
        }
        return value
    }
}

abstract class Node {
    outputs: Node[] = []
    connect<T extends Node>(to: T): T {
        this.outputs.push(to)
        return to
    }
}

class Destination extends Node {}

class Gain extends Node {
    gain = new Param(1)
    process(data: Float32Array, first: number, rate: number): void {
        for (let i = 0; i < data.length; i++) data[i]! *= this.gain.at((first + i) / rate)
    }
}

class Filter extends Node {
    type: BiquadFilterType = 'lowpass'
    frequency = new Param(350)
    Q = new Param(1)
    process(data: Float32Array, rate: number): void {
        const f0 = Math.min(rate / 2, Math.max(0, this.frequency.value))
        const w0 = (2 * Math.PI * f0) / rate
        const cos = Math.cos(w0)
        const q = this.Q.value
        let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number
        if (this.type === 'bandpass') {
            const alpha = Math.sin(w0) / (2 * q)
            ;[b0, b1, b2, a0, a1, a2] = [alpha, 0, -alpha, 1 + alpha, -2 * cos, 1 - alpha]
        } else {
            // Lowpass and highpass: Q is a resonance in dB.
            const alpha = Math.sin(w0) / (2 * Math.pow(10, q / 20))
            const lp = this.type === 'lowpass'
            const b = lp ? (1 - cos) / 2 : (1 + cos) / 2
            ;[b0, b1, b2, a0, a1, a2] = [
                b,
                lp ? 1 - cos : -(1 + cos),
                b,
                1 + alpha,
                -2 * cos,
                1 - alpha
            ]
        }
        let x1 = 0
        let x2 = 0
        let y1 = 0
        let y2 = 0
        for (let i = 0; i < data.length; i++) {
            const x = data[i]!
            const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
            x2 = x1
            x1 = x
            y2 = y1
            y1 = y
            data[i] = y
        }
    }
}

/** A basic wave's partials (sine coefficients) and its normalization, as Chromium makes them. */
function partials(type: OscillatorType, count: number): number[] {
    const out = [0]
    for (let k = 1; k <= count; k++) {
        if (type === 'square') out.push(k % 2 ? 4 / (Math.PI * k) : 0)
        else if (type === 'triangle')
            out.push(k % 2 ? (8 / (Math.PI * Math.PI * k * k)) * (((k - 1) / 2) % 2 ? -1 : 1) : 0)
        else out.push(k === 1 ? 1 : 0)
    }
    return out
}

const scales = new Map<OscillatorType, number>()
/** 1 / the peak of the wave with all its partials (Chromium normalizes basic waves so). */
function scaleOf(type: OscillatorType): number {
    let scale = scales.get(type)
    if (scale === undefined) {
        const p = partials(type, 2047)
        let peak = 0
        const n = 8192
        for (let i = 0; i < n; i++) {
            const x = (2 * Math.PI * i) / n
            let v = 0
            for (let k = 1; k < p.length; k++) if (p[k]) v += p[k]! * Math.sin(k * x)
            peak = Math.max(peak, Math.abs(v))
        }
        scale = 1 / peak
        scales.set(type, scale)
    }
    return scale
}

abstract class Source extends Node {
    begin = Infinity
    end = Infinity
    start(when = 0): void {
        this.begin = when
    }
    stop(when = 0): void {
        this.end = Math.min(this.end, when)
    }
    abstract samples(first: number, length: number, rate: number): Float32Array
}

class Oscillator extends Source {
    type: OscillatorType = 'sine'
    frequency = new Param(440)
    samples(first: number, length: number, rate: number): Float32Array {
        const out = new Float32Array(length)
        const f = this.frequency.at(this.begin)
        const p = partials(this.type, Math.max(1, Math.floor(rate / 2 / f)))
        const scale = this.type === 'sine' ? 1 : scaleOf(this.type)
        let phase = 0
        for (let i = 0; i < length; i++) {
            const t = (first + i) / rate
            if (t >= this.end) break
            let v = 0
            for (let k = 1; k < p.length; k++) if (p[k]) v += p[k]! * Math.sin(k * phase)
            out[i] = v * scale
            phase += (2 * Math.PI * this.frequency.at(t)) / rate
        }
        return out
    }
}

class BufferSource extends Source {
    buffer: { getChannelData(channel: number): Float32Array } | null = null
    samples(first: number, length: number, rate: number): Float32Array {
        const out = new Float32Array(length)
        const data = this.buffer?.getChannelData(0)
        if (!data) return out
        for (let i = 0; i < length && i < data.length; i++) {
            if ((first + i) / rate >= this.end) break
            out[i] = data[i]!
        }
        return out
    }
}

/** An audio context that renders offline: make clicks on it, then `render`. */
export class RenderContext {
    readonly destination = new Destination()
    readonly currentTime = 0
    private readonly sources: Source[] = []

    constructor(readonly sampleRate = 48000) {}

    createOscillator(): Oscillator {
        const o = new Oscillator()
        this.sources.push(o)
        return o
    }
    createBufferSource(): BufferSource {
        const b = new BufferSource()
        this.sources.push(b)
        return b
    }
    createGain(): Gain {
        return new Gain()
    }
    createBiquadFilter(): Filter {
        return new Filter()
    }
    createBuffer(_channels: number, length: number): { getChannelData(c: number): Float32Array } {
        const data = new Float32Array(length)
        return { getChannelData: () => data }
    }

    /** The mix at the destination, `seconds` long. */
    render(seconds: number): Float32Array {
        const rate = this.sampleRate
        const total = Math.ceil(seconds * rate)
        const out = new Float32Array(total)
        const paths = (node: Node): Node[][] =>
            node === this.destination
                ? [[]]
                : node.outputs.flatMap((next) => paths(next).map((rest) => [next, ...rest]))
        for (const source of this.sources) {
            if (!Number.isFinite(source.begin)) continue
            const first = Math.ceil(source.begin * rate)
            // The source, then the filters' ring after it stops.
            const last = Math.min(
                total,
                Math.ceil(Math.min(source.end, seconds) * rate + 0.05 * rate)
            )
            if (last <= first) continue
            const raw = source.samples(first, last - first, rate)
            for (const path of paths(source)) {
                const data = raw.slice()
                for (const node of path) {
                    if (node instanceof Filter) node.process(data, rate)
                    else if (node instanceof Gain) node.process(data, first, rate)
                }
                for (let i = 0; i < data.length; i++) out[first + i]! += data[i]!
            }
        }
        return out
    }
}

/** The largest absolute sample. */
export const peakOf = (data: Float32Array): number =>
    data.reduce((m, v) => Math.max(m, Math.abs(v)), 0)

/** RMS over `seconds` from sample `from`. */
export function rmsOf(data: Float32Array, from: number, length: number): number {
    let sum = 0
    for (let i = from; i < from + length; i++) sum += (data[i] ?? 0) ** 2
    return Math.sqrt(sum / length)
}

/** Energy by frequency of `length` (a power of 2) samples from `from`: [hz, power][]. */
export function spectrumOf(
    data: Float32Array,
    from: number,
    length: number,
    rate: number
): [number, number][] {
    const re = new Float64Array(length)
    const im = new Float64Array(length)
    for (let i = 0; i < length; i++) re[i] = data[from + i] ?? 0
    for (let i = 1, j = 0; i < length; i++) {
        let bit = length >> 1
        for (; j & bit; bit >>= 1) j ^= bit
        j ^= bit
        if (i < j) {
            ;[re[i], re[j]] = [re[j]!, re[i]!]
            ;[im[i], im[j]] = [im[j]!, im[i]!]
        }
    }
    for (let size = 2; size <= length; size <<= 1) {
        const angle = (-2 * Math.PI) / size
        for (let i = 0; i < length; i += size)
            for (let k = 0; k < size / 2; k++) {
                const wr = Math.cos(angle * k)
                const wi = Math.sin(angle * k)
                const a = i + k
                const b = a + size / 2
                const xr = re[b]! * wr - im[b]! * wi
                const xi = re[b]! * wi + im[b]! * wr
                re[b] = re[a]! - xr
                im[b] = im[a]! - xi
                re[a] = re[a]! + xr
                im[a] = im[a]! + xi
            }
    }
    const out: [number, number][] = []
    for (let k = 1; k < length / 2; k++) out.push([(k * rate) / length, re[k]! ** 2 + im[k]! ** 2])
    return out
}
