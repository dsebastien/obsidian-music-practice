/**
 * The pitch of a recording near `expected` hertz, for specs: how far the phase of its first
 * partial moves between two windows, on hops that grow so the phase never turns a full circle
 * unseen. Exact to about 0.01 cent on a steady tone.
 */
export function measuredPitch(data: Float32Array, sampleRate: number, expected: number): number {
    const length = Math.round(sampleRate * 0.25)
    const first = Math.round(sampleRate * 0.2)
    const phaseAt = (from: number, hertz: number): number => {
        let re = 0
        let im = 0
        for (let i = 0; i < length; i++) {
            const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / length)
            const angle = (2 * Math.PI * hertz * (from + i)) / sampleRate
            re += (data[from + i] ?? 0) * window * Math.cos(angle)
            im -= (data[from + i] ?? 0) * window * Math.sin(angle)
        }
        return Math.atan2(im, re)
    }
    let pitch = expected
    for (const seconds of [0.004, 0.02, 0.1, 0.5]) {
        const hop = Math.round(seconds * sampleRate)
        const turned = (phaseAt(first + hop, pitch) - phaseAt(first, pitch)) / (2 * Math.PI)
        pitch += ((turned - Math.round(turned)) * sampleRate) / hop
    }
    return pitch
}

export const centsBetween = (a: number, b: number): number => 1200 * Math.log2(a / b)
