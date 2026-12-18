/**
 * The click's sounds (#161), made with the Web Audio API on the context that plays them: no file,
 * no download. Each kind of click (accent, beat, subdivision, count-in) has its own pitch or
 * timbre, so they stay apart at any level. Every sound starts exactly at `at` on the audio clock.
 */
import { knownTickKind, type ClickSound, type TickKind } from '../domain/metronome'

/** A tone of a voice: a wave, its pitch (with a drop for drums) and its share of the level. */
interface Tone {
    type: OscillatorType
    frequency: number
    /** The pitch it falls to over the first half of the decay (a drum), when given. */
    to?: number
    gain: number
    /** Seconds to silence, when shorter than the voice's (a drum's knock over its body). */
    decay?: number
}

/** A burst of noise through a filter: the attack of a stick, the body of a hi-hat. */
interface Noise {
    filter: BiquadFilterType
    frequency: number
    q: number
    gain: number
    /** Seconds; the voice's decay when absent. */
    decay?: number
}

/** One kind of click of one sound. */
export interface Voice {
    tones: readonly Tone[]
    noise?: Noise
    /** A filter after the tones (a cowbell's band), when given. */
    band?: { type: BiquadFilterType; frequency: number; q: number }
    /** Seconds to the peak, then seconds to silence. */
    attack: number
    decay: number
    /** The voice's level next to the others, so every sound is about as loud at one volume. */
    gain: number
}

type Kinds = Readonly<Record<TickKind, Voice>>

const tone = (
    frequency: number,
    gain = 1,
    type: OscillatorType = 'sine',
    to?: number,
    decay?: number
): Tone => ({
    type,
    frequency,
    gain,
    ...(to === undefined ? {} : { to }),
    ...(decay === undefined ? {} : { decay })
})

/** A wood block: two modes of a hollow block, high for the accent, low for the beat. */
const block = (frequency: number, decay: number, gain: number): Voice => ({
    tones: [tone(frequency), tone(frequency * 2.73, 0.35)],
    noise: { filter: 'bandpass', frequency: frequency * 2, q: 2, gain: 0.25, decay: 0.006 },
    attack: 0.001,
    decay,
    gain
})

/** A rim click (side stick): a sharp band of noise and a short knock of the drum's body. */
const rim = (band: number, body: number, gain: number): Voice => ({
    tones: [tone(body, 0.8, 'triangle')],
    noise: { filter: 'bandpass', frequency: band, q: 3, gain: 1, decay: 0.04 },
    attack: 0.0005,
    decay: 0.06,
    gain
})

/** A cowbell: two square waves a little less than a fifth apart, through a band. */
const bell = (frequency: number, decay: number, gain: number): Voice => ({
    tones: [tone(frequency, 0.5, 'square'), tone(frequency * 1.48, 0.5, 'square')],
    band: { type: 'bandpass', frequency: frequency * 2.2, q: 1.2 },
    attack: 0.001,
    decay,
    gain
})

/** A closed hi-hat: noise above a high-pass, longer and fuller for the accent. */
const hat = (cutoff: number, decay: number, gain: number): Voice => ({
    tones: [],
    noise: { filter: 'highpass', frequency: cutoff, q: 0.7, gain: 1 },
    attack: 0.0005,
    decay,
    gain
})

/**
 * A mechanical metronome's tick: a short resonant knock, the ring of its case under it; the
 * accent and the count-in ring a bell instead.
 */
const tick = (frequency: number, gain: number, bell?: number): Voice => ({
    tones: bell ? [tone(bell, 0.6)] : [tone(frequency, 0.5)],
    noise: { filter: 'bandpass', frequency, q: 8, gain: 1.6, decay: 0.012 },
    attack: 0.0005,
    decay: bell ? 0.22 : 0.05,
    gain
})

/**
 * A low drum: a sine whose pitch falls, a shorter shell tone between 300 and 600 Hz (what a
 * laptop or a phone plays of it, and what tells the accent from the beat there), and a short
 * knock for the attack.
 */
const drum = (
    from: number,
    to: number,
    decay: number,
    shell: number,
    shellGain: number,
    gain: number
): Voice => ({
    tones: [
        tone(from, 1, 'sine', to),
        tone(shell, shellGain, 'sine', shell * 0.85, Math.min(decay, 0.1))
    ],
    noise: { filter: 'lowpass', frequency: 1200, q: 0.7, gain: 0.15, decay: 0.006 },
    attack: 0.002,
    decay,
    gain
})

/**
 * Every sound but the beep, by kind of click. The accent is higher (or fuller), the subdivision
 * lower (or thinner) and shorter, the count-in higher still: each kind differs by pitch or timbre,
 * and the levels come on top of that.
 */
export const VOICES: Readonly<Record<Exclude<ClickSound, 'beep'>, Kinds>> = {
    woodBlock: {
        accent: block(1200, 0.07, 0.62),
        beat: block(850, 0.06, 0.68),
        sub: block(600, 0.05, 0.72),
        count: block(1500, 0.07, 0.63)
    },
    rimClick: {
        accent: rim(2600, 520, 1.06),
        beat: rim(1900, 400, 1.05),
        sub: rim(1300, 300, 1.04),
        count: rim(3300, 640, 1.08)
    },
    cowbell: {
        accent: bell(680, 0.25, 0.73),
        beat: bell(540, 0.18, 0.84),
        sub: bell(430, 0.1, 1.16),
        count: bell(800, 0.25, 0.72)
    },
    hiHat: {
        accent: hat(5500, 0.12, 0.63),
        beat: hat(7500, 0.1, 0.71),
        sub: hat(9500, 0.1, 0.6),
        count: hat(4500, 0.12, 0.63)
    },
    softTick: {
        accent: tick(3200, 0.61, 2093),
        beat: tick(2400, 1.54),
        sub: tick(1700, 1.48),
        count: tick(4000, 0.61, 2637)
    },
    lowDrum: {
        accent: drum(120, 50, 0.25, 360, 1.2, 0.29),
        beat: drum(180, 90, 0.18, 560, 1.2, 0.3),
        sub: drum(260, 160, 0.1, 600, 0.5, 0.49),
        count: drum(220, 110, 0.18, 440, 1.2, 0.32)
    }
}

/** The beep (the first versions' click, still the default): one pitch per kind of click. */
export const BEEP_FREQUENCY: Readonly<Record<TickKind, number>> = {
    accent: 1600,
    beat: 1100,
    sub: 800,
    count: 2000
}

/** The longest any click rings, in seconds (its last node stops by then). */
export const LONGEST_CLICK = 0.27

const SILENT = 0.0001
const NOISE_SECONDS = 0.25
const noises = new WeakMap<BaseAudioContext, AudioBuffer>()

/** White noise, the same every time (a fixed seed), made once per audio context. */
function noiseOf(context: BaseAudioContext): AudioBuffer {
    let buffer = noises.get(context)
    if (!buffer) {
        const length = Math.ceil(NOISE_SECONDS * context.sampleRate)
        buffer = context.createBuffer(1, length, context.sampleRate)
        const data = buffer.getChannelData(0)
        let seed = 161
        for (let i = 0; i < length; i++) {
            seed = (seed * 1664525 + 1013904223) >>> 0
            data[i] = (seed / 4294967296) * 2 - 1
        }
        noises.set(context, buffer)
    }
    return buffer
}

/** An envelope on `gain`: silent until `at`, the peak after `attack`, silent after `decay`. */
function envelope(gain: AudioParam, at: number, peak: number, attack: number, decay: number): void {
    gain.setValueAtTime(SILENT, at)
    gain.exponentialRampToValueAtTime(Math.max(SILENT, peak), at + attack)
    gain.exponentialRampToValueAtTime(SILENT, at + decay)
}

/** Today's beep, node for node: a sine at the kind's pitch, 2 ms up, down by 50 ms. */
function beep(
    context: BaseAudioContext,
    destination: AudioNode,
    kind: TickKind,
    at: number,
    level: number
): AudioScheduledSourceNode[] {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.frequency.value = BEEP_FREQUENCY[kind]
    const peak = Math.max(SILENT, level)
    gain.gain.setValueAtTime(SILENT, at)
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.002)
    gain.gain.exponentialRampToValueAtTime(SILENT, at + 0.05)
    oscillator.connect(gain).connect(destination)
    oscillator.start(at)
    oscillator.stop(at + 0.06)
    return [oscillator]
}

/** One voice at `at`: its tones and its noise, each with its envelope, into `destination`. */
function voice(
    context: BaseAudioContext,
    destination: AudioNode,
    v: Voice,
    at: number,
    level: number
): AudioScheduledSourceNode[] {
    const sources: AudioScheduledSourceNode[] = []
    const end = at + v.decay + 0.01
    const out = context.createGain()
    out.gain.value = v.gain
    out.connect(destination)
    let tones: AudioNode = out
    if (v.band) {
        const band = context.createBiquadFilter()
        band.type = v.band.type
        band.frequency.value = v.band.frequency
        band.Q.value = v.band.q
        band.connect(out)
        tones = band
    }
    for (const t of v.tones) {
        const oscillator = context.createOscillator()
        oscillator.type = t.type
        // Both: Chromium plays the default 440 Hz until a little after an event at the start time.
        oscillator.frequency.value = t.frequency
        oscillator.frequency.setValueAtTime(t.frequency, at)
        if (t.to !== undefined)
            oscillator.frequency.exponentialRampToValueAtTime(t.to, at + v.decay / 2)
        const env = context.createGain()
        envelope(env.gain, at, level * t.gain, v.attack, t.decay ?? v.decay)
        oscillator.connect(env).connect(tones)
        oscillator.start(at)
        oscillator.stop(end)
        sources.push(oscillator)
    }
    if (v.noise) {
        const n = v.noise
        const source = context.createBufferSource()
        source.buffer = noiseOf(context)
        const filter = context.createBiquadFilter()
        filter.type = n.filter
        filter.frequency.value = n.frequency
        filter.Q.value = n.q
        const env = context.createGain()
        const decay = n.decay ?? v.decay
        envelope(env.gain, at, level * n.gain, v.attack, decay)
        source.connect(filter).connect(env).connect(out)
        source.start(at)
        source.stop(at + decay + 0.01)
        sources.push(source)
    }
    return sources
}

/**
 * Plays one click of `sound` at `at` (seconds on the context's clock) into `destination`, at
 * `level` (0 to 1). Returns its sources, to stop them early. A kind it doesn't know (a later
 * library's) plays as a beat.
 */
export function playClick(
    context: BaseAudioContext,
    destination: AudioNode,
    sound: ClickSound,
    kind: TickKind,
    at: number,
    level: number
): AudioScheduledSourceNode[] {
    const known = knownTickKind(kind)
    if (sound === 'beep') return beep(context, destination, known, at, level)
    return voice(context, destination, VOICES[sound][known], at, level)
}
