/** Computed strings, noise and hum for the specs of the microphone: the same ones at each run. */

export function seeded(seed: number): () => number {
    let state = seed >>> 0 || 1
    return () => (state = (state * 48271) % 2147483647) / 2147483647
}

const gauss = (random: () => number): number =>
    Math.sqrt(-2 * Math.log(random() + 1e-12)) * Math.cos(2 * Math.PI * random())

const loudness = (sound: Float32Array): number =>
    Math.sqrt(sound.reduce((sum, v) => sum + v * v, 0) / sound.length)

/** The sound at this level (root mean square, 1 is full scale). */
const atLevel = (sound: Float32Array, level: number): Float32Array => {
    const gain = level / loudness(sound)
    return sound.map((v) => v * gain)
}

export interface Pluck {
    hertz: number
    sampleRate: number
    seconds: number
    /** How sharp the string starts, in cents; it settles in about half a second. */
    sharp?: number
    level?: number
    /** How fast it dies away, in dB a second. */
    falls?: number
    seed?: number
}

/** A stiff steel string: partials that get sharp and die sooner as they go up, after a tap. */
export function pluck({
    hertz,
    sampleRate,
    seconds,
    sharp = 0,
    level = 0.1,
    falls = 12.2,
    seed = 1
}: Pluck): Float32Array {
    const random = seeded(seed)
    const sound = new Float32Array(Math.round(seconds * sampleRate))
    const stiffness = hertz < 70 ? 1.5e-4 : 6e-5
    const phases = new Float64Array(sound.length)
    let turned = 0
    for (let i = 0; i < sound.length; i++) {
        phases[i] = turned
        const bent = hertz * 2 ** ((sharp * Math.exp(-i / sampleRate / 0.25)) / 1200)
        turned += (2 * Math.PI * bent) / sampleRate
    }
    for (let n = 1; n <= 20; n++) {
        const ratio = n * Math.sqrt((1 + stiffness * n * n) / (1 + stiffness))
        if (ratio * hertz > Math.min(sampleRate * 0.45, 8000)) break
        const fade = 10 ** (((-falls / 20) * (1 + 0.12 * (n - 1))) / sampleRate)
        const start = random() * 0.6
        let gain = Math.sin(Math.PI * n * 0.18) / n ** 1.2
        for (let i = 0; i < sound.length; i++) {
            sound[i]! += gain * Math.sin(ratio * phases[i]! + start)
            gain *= fade
        }
    }
    for (let i = 0; i < 0.03 * sampleRate && i < sound.length; i++)
        sound[i]! += 0.15 * gauss(random) * Math.exp(-i / (0.006 * sampleRate))
    return atLevel(sound, level)
}

export function noise(seconds: number, sampleRate: number, level: number, seed = 7): Float32Array {
    const random = seeded(seed)
    return atLevel(
        Float32Array.from({ length: Math.round(seconds * sampleRate) }, () => gauss(random)),
        level
    )
}

/** The hum of the mains: a steady, perfect tone with its partials. */
export function hum(seconds: number, sampleRate: number, level: number, hertz = 50): Float32Array {
    const partials = [1, 0.6, 0.8, 0.25, 0.4]
    return atLevel(
        Float32Array.from({ length: Math.round(seconds * sampleRate) }, (_, i) =>
            partials.reduce(
                (sum, gain, k) =>
                    sum + gain * Math.sin((2 * Math.PI * hertz * (k + 1) * i) / sampleRate + k),
                0
            )
        ),
        level
    )
}

/**
 * An amplifier that is switched on: a hum with partials up to 3 kHz, so its start is as bright as a
 * pluck. It comes up in `rise` seconds.
 */
export function buzz(
    seconds: number,
    sampleRate: number,
    level: number,
    rise = 0,
    hertz = 50
): Float32Array {
    const sound = new Float32Array(Math.round(seconds * sampleRate))
    for (let k = 1; k <= 30; k++)
        for (let i = 0; i < sound.length; i++)
            sound[i]! += Math.sin((4 * Math.PI * hertz * k * i) / sampleRate + 0.3 * k) / k
    return atLevel(sound, level).map((v, i) => v * Math.min(1, i / (rise * sampleRate + 1)))
}

/** Sounds on top of the first one, each from its second on. */
export function mix(
    under: Float32Array,
    sampleRate: number,
    ...sounds: (readonly [at: number, sound: Float32Array])[]
): Float32Array {
    const out = under.slice()
    for (const [at, sound] of sounds) {
        const from = Math.round(at * sampleRate)
        for (let i = 0; i < sound.length && from + i < out.length; i++) out[from + i]! += sound[i]!
    }
    return out
}
