import { describe, expect, it } from 'bun:test'
import { tunings } from '@dsebastien/music-notation'
import { LISTENING } from './listening'
import type { Reading } from './listening'
import { centsBetween } from './pitch.fixture'
import { PitchListener } from './pitch-listener'
import { hum, mix, noise, pluck } from './string.fixture'
import { frequencyOf } from './tuner'

const RATE = 48_000
const pitchesOf = (id: string): number[] => tunings().find((t) => t.id === id)!.pitches
const hz = (midi: number): number => frequencyOf(midi, 440)

function listenerFor(id: string, rate = RATE): PitchListener {
    const pitches = pitchesOf(id)
    return new PitchListener(rate, {
        lowest: hz(Math.min(...pitches)),
        highest: hz(Math.max(...pitches))
    })
}

/** Sound as it comes from the microphone: a block at a time. */
function heard(listener: PitchListener, sound: Float32Array): Reading[] {
    const readings: Reading[] = []
    for (let i = 0; i < sound.length; i += 1024)
        readings.push(...listener.push(sound.subarray(i, i + 1024)))
    return readings
}
const notes = (readings: Reading[]): Reading[] => readings.filter((r) => r.state === 'note')
const worst = (readings: Reading[], hertz: number): number =>
    Math.max(...readings.map((r) => Math.abs(centsBetween(r.frequency, hertz))))

describe('the pitch of a string', () => {
    // The stiff low strings of a bass read a little sharp: their partials are.
    for (const [id, cents] of [
        ['standard', 2.5],
        ['seven-string', 4],
        ['ukulele', 2.5],
        ['bass', 5]
    ] as const)
        it(`is read on every open string of ${id}, with noise 20 dB under`, () => {
            for (const midi of pitchesOf(id)) {
                const string = pluck({ hertz: hz(midi), sampleRate: RATE, seconds: 1, seed: midi })
                const room = noise(1.6, RATE, 0.01, midi)
                const read = notes(heard(listenerFor(id), mix(room, RATE, [0.5, string])))
                expect(read.length).toBeGreaterThan(25)
                const settled = read.filter((r) => r.time > 0.85)
                const middle = settled
                    .map((r) => centsBetween(r.frequency, hz(midi)))
                    .toSorted((a, b) => a - b)
                expect(Math.abs(middle[middle.length >> 1]!)).toBeLessThan(cents)
                expect(worst(read, hz(midi))).toBeLessThan(25)
            }
        }, 30_000)

    it('is the same at 44.1 and 48 kHz, and at the low rate of a headset', () => {
        for (const rate of [16_000, 44_100, 48_000, 96_000]) {
            const string = pluck({ hertz: 110, sampleRate: rate, seconds: 0.8 })
            const read = notes(
                heard(
                    listenerFor('standard', rate),
                    mix(noise(1.2, rate, 0.001), rate, [0.4, string])
                )
            )
            expect(read.length).toBeGreaterThan(20)
            expect(worst(read, 110)).toBeLessThan(3)
        }
    })

    it('comes about 50 times a second, soon after the pluck, with its confidence', () => {
        const string = pluck({ hertz: hz(45), sampleRate: RATE, seconds: 1 })
        const all = heard(
            listenerFor('standard'),
            mix(noise(1.5, RATE, 0.001), RATE, [0.5, string])
        )
        expect(all.length).toBeGreaterThan(68)
        expect(all.length).toBeLessThan(76)
        const first = notes(all)[0]!
        expect(first.time - 0.5).toBeGreaterThan(LISTENING.attack)
        expect(first.time - 0.5).toBeLessThan(0.25)
        expect(first.confidence).toBeGreaterThan(0.95)
        // The frequency is there for a note only.
        expect(all.every((r) => r.frequency > 0 === (r.state === 'note'))).toBe(true)
        expect(all.some((r) => r.state === 'attack')).toBe(true)
    })
})

describe('what is not a string', () => {
    it('gives no note: noise alone, silence, a steady hum', () => {
        const steady = mix(noise(2, RATE, 0.0005), RATE, [0, hum(2, RATE, 0.005)])
        for (const [id, sound] of [
            ['standard', noise(2, RATE, 0.02)],
            ['standard', new Float32Array(RATE)],
            ['seven-string', steady],
            ['bass', steady]
        ] as const)
            expect(notes(heard(listenerFor(id), sound))).toEqual([])
    })

    it('is a hum, also when the device starts with pure silence', () => {
        const sound = new Float32Array(2.5 * RATE)
        sound.set(hum(2, RATE, 0.005), 0.5 * RATE)
        expect(notes(heard(listenerFor('bass'), sound))).toEqual([])
    })

    it('is a hum that comes up slowly: it becomes the room', () => {
        const rising = hum(3, RATE, 0.01).map((v, i) => v * Math.min(1, 10 ** (i / RATE - 2)))
        const sound = mix(noise(3, RATE, 0.0001), RATE, [0, rising])
        expect(notes(heard(listenerFor('bass'), sound))).toEqual([])
    })

    it('does not hide a string that is plucked over it, and is refused again after', () => {
        const room = mix(noise(4, RATE, 0.0005), RATE, [0, hum(4, RATE, 0.003)])
        const string = pluck({ hertz: hz(35), sampleRate: RATE, seconds: 1.5 })
        const read = notes(heard(listenerFor('seven-string'), mix(room, RATE, [1, string])))
        expect(read.length).toBeGreaterThan(30)
        expect(read.every((r) => r.time > 1 && r.time < 2.8)).toBe(true)
        expect(worst(read, hz(35))).toBeLessThan(20)
    })
})

describe('a string that already rings', () => {
    it('is read again after a new pluck: first an attack, then the new pitch', () => {
        const [first, second] = [110, 110 * 2 ** (30 / 1200)]
        const sound = mix(
            noise(2.4, RATE, 0.0005),
            RATE,
            [0.3, pluck({ hertz: first, sampleRate: RATE, seconds: 0.9 })],
            [1.2, pluck({ hertz: second, sampleRate: RATE, seconds: 1.2, level: 0.12, seed: 3 })]
        )
        const all = heard(listenerFor('standard'), sound)
        const after = all.filter((r) => r.time > 1.21 && r.time < 1.21 + LISTENING.attack)
        expect(after.length).toBeGreaterThan(3)
        expect(after.every((r) => r.state !== 'note')).toBe(true)
        expect(
            worst(
                notes(all).filter((r) => r.time < 1.2),
                first
            )
        ).toBeLessThan(3)
        expect(
            worst(
                notes(all).filter((r) => r.time > 1.45),
                second
            )
        ).toBeLessThan(3)
    })

    it('does not jump by an octave for a moment, but does when the new pitch stays', () => {
        // The octave rings on, and the note itself goes away for `seconds`, with no click.
        const slip = (seconds: number): Reading[] => {
            const [goes, back] = [1.1, 1.1 + seconds]
            const sound = Float32Array.from({ length: Math.round((back + 0.5) * RATE) }, (_, i) => {
                const time = i / RATE
                const away = Math.min(1, Math.max(0, (time - goes) / 0.05, 0))
                const again = Math.min(1, Math.max(0, (time - back) / 0.05, 0))
                const turn = 2 * Math.PI * 110 * time
                const note = Math.sin(turn) * (1 - away + again) + 0.5 * Math.sin(2 * turn)
                return time < 0.3 ? 0 : 0.1 * note
            })
            const room = noise(back + 0.5, RATE, 0.0005)
            return notes(heard(listenerFor('standard'), mix(room, RATE, [0, sound])))
        }
        expect(worst(slip(0.3), 110)).toBeLessThan(5)
        expect(slip(1).some((r) => Math.abs(centsBetween(r.frequency, 220)) < 5)).toBe(true)
    })
})

describe('a listener that starts again', () => {
    it('forgets the sound but not the level of the room', () => {
        const listener = listenerFor('bass')
        const room = hum(1, RATE, 0.005)
        heard(listener, room)
        heard(listener, pluck({ hertz: hz(28), sampleRate: RATE, seconds: 0.6 }))
        listener.clear()
        // The hum is no string, though it is far over silence.
        expect(notes(heard(listener, room))).toEqual([])
    })

    it('reads nothing before it has a whole window', () => {
        const listener = listenerFor('standard')
        const window = LISTENING.window.periods / hz(40)
        const first = heard(listener, noise(0.5, RATE, 0.01))[0]!
        expect(first.time).toBeGreaterThanOrEqual(window - 0.001)
        expect(first.time).toBeLessThan(window + 0.03)
    })
})
