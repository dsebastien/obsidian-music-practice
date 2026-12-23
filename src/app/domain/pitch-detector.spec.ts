import { describe, expect, it } from 'bun:test'
import { centsBetween } from './pitch.fixture'
import { PitchDetector } from './pitch-detector'
import { mix, noise, pluck } from './string.fixture'

const RATE = 24_000
const SECONDS = 0.073
const detector = (): PitchDetector => new PitchDetector(RATE, SECONDS, 60, 440)

describe('the pitch of one window', () => {
    it('is read again at the later periods, which makes a high string twice as exact', () => {
        const { length } = detector()
        const errors = Array.from({ length: 20 }, (_, i) => {
            const string = pluck({ hertz: 330, sampleRate: RATE, seconds: 0.2, seed: i + 1 })
            const room = noise(SECONDS, RATE, 0.01, i + 1).subarray(0, length)
            const sound = mix(room, RATE, [0, string.subarray(1200)])
            return Math.abs(centsBetween(detector().detect(sound, 0).frequency, 330))
        })
        // One period alone: 4 cents.
        expect(errors.toSorted((a, b) => a - b)[10]).toBeLessThan(3)
    })

    it('is not found in noise around another level than zero: a constant is no note', () => {
        const room = noise(SECONDS, RATE, 0.01).map((sample) => sample + 0.05)
        expect(detector().detect(room, 0).confidence).toBeLessThan(0.5)
    })
})
