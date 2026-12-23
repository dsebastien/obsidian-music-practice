import { describe, expect, it, setDefaultTimeout } from 'bun:test'
import { tunings } from '@dsebastien/music-notation'
import { LISTENING } from './listening'
import type { Reading } from './listening'
import { centsBetween } from './pitch.fixture'
import { PitchListener } from './pitch-listener'
import { buzz, hum, mix, noise, pluck } from './string.fixture'
import { frequencyOf } from './tuner'

// Seconds of sound go through the listener: a slow CI machine passed the 5 s of a spec.
setDefaultTimeout(30_000)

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
        })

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

describe('the pitch of a string that is hard to read', () => {
    const played = (sound: Float32Array, id = 'standard', rate = RATE): Reading[] =>
        notes(heard(listenerFor(id, rate), sound))

    it('is found up to 4 semitones under the lowest string: a new one is that loose', () => {
        const loose = hz(36)
        const string = pluck({ hertz: loose, sampleRate: RATE, seconds: 0.8 })
        const read = played(mix(noise(1.2, RATE, 0.0005), RATE, [0.4, string]))
        expect(read.length).toBeGreaterThan(20)
        expect(worst(read, loose)).toBeLessThan(10)
    })

    it('is given in loud noise only from a clear reading on', () => {
        const string = pluck({ hertz: 110, sampleRate: RATE, seconds: 1.3 })
        const all = heard(
            listenerFor('standard'),
            mix(noise(2.4, RATE, 0.07, 5), RATE, [1, string])
        )
        expect(notes(all).length).toBeGreaterThan(20)
        const read = notes(all)
        expect(read[0]!.confidence).toBeGreaterThan(0.8)
        const clear = read.filter((r) => r.confidence >= 0.8)
        expect(worst(clear, 110)).toBeLessThan(10)
        expect(worst(read, 110)).toBeLessThan(25)
    })

    it('is followed longer into the noise once it is known', () => {
        const string = pluck({ hertz: 110, sampleRate: RATE, seconds: 3 })
        const read = played(mix(noise(3.6, RATE, 0.032, 5), RATE, [0.5, string]))
        // At 6 dB over the room, as after a hum, it would end at 2.6 s.
        expect(read.at(-1)!.time).toBeGreaterThan(2.7)
        expect(read.some((r) => r.confidence < LISTENING.confidence)).toBe(true)
        expect(worst(read, 110)).toBeLessThan(20)
    })

    it('is calm: from one reading to the next, noise moves it little', () => {
        const string = pluck({ hertz: 110, sampleRate: RATE, seconds: 1.9 })
        const read = played(mix(noise(2.4, RATE, 0.02, 5), RATE, [0.4, string])).slice(10)
        const steps = read
            .slice(1)
            .map((r, i) => Math.abs(centsBetween(r.frequency, read[i]!.frequency)))
        // Without the median or without the smoothing: 0.43 and 3.9 cents at least.
        expect(steps.reduce((sum, step) => sum + step, 0) / steps.length).toBeLessThan(0.35)
        expect(Math.max(...steps)).toBeLessThan(3)
    })

    it('is not a sound too high to hear, whatever the rate of the device', () => {
        // Half the samples of 96 kHz twice over: 24,110 Hz would come out as 110.
        const rate = 96_000
        const high = Float32Array.from(
            { length: rate },
            (_, i) => 0.5 * Math.sin((2 * Math.PI * 24_110 * i) / rate)
        )
        expect(played(mix(noise(1.5, rate, 0.0002), rate, [0.5, high]), 'standard', rate)).toEqual(
            []
        )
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

describe('a hum that starts later', () => {
    /** It starts at 1 s, with nothing in its start that sounds like a pluck. */
    const starts = (level: number): Float32Array =>
        mix(noise(5, RATE, 0.0003), RATE, [1, hum(4, RATE, level)])

    it('becomes the room after 2 seconds at one level, and a string is read over it', () => {
        for (const id of ['bass', 'seven-string'])
            for (const level of [0.002, 0.006]) {
                const listener = listenerFor(id)
                const read = notes(heard(listener, starts(level)))
                expect(read.length).toBeGreaterThan(50)
                expect(read.at(-1)!.time).toBeLessThan(3.4)
                const string = pluck({ hertz: hz(43), sampleRate: RATE, seconds: 1 })
                const over = mix(hum(1.5, RATE, level), RATE, [0.4, string])
                const after = notes(heard(listener, over))
                expect(after.length).toBeGreaterThan(30)
                expect(worst(after, hz(43))).toBeLessThan(10)
            }
    })

    it('becomes the room after 4 seconds when it starts as bright as a pluck', () => {
        for (const id of ['standard', 'seven-string', 'bass'])
            for (const [level, rise] of [
                [0.002, 0],
                [0.006, 0],
                [0.02, 0],
                [0.02, 0.1]
            ] as const) {
                const listener = listenerFor(id)
                const sound = mix(noise(7.5, RATE, 0.0003), RATE, [1, buzz(6.5, RATE, level, rise)])
                const last = notes(heard(listener, sound)).at(-1)?.time ?? 0
                expect([id, level, last < 5.5]).toEqual([id, level, true])
                // It is the room now: a string is read over it, and the buzz not after it.
                const string = pluck({ hertz: hz(43), sampleRate: RATE, seconds: 1, level: 0.2 })
                const over = mix(buzz(3, RATE, level), RATE, [0.4, string])
                const after = notes(heard(listener, over)).map((r) => r.time - 7.5)
                expect(after.length).toBeGreaterThan(20)
                expect(after.at(-1)!).toBeLessThan(2)
            }
    })

    it('becomes the room also when it starts under a string that rings', () => {
        for (const [id, midi] of [
            ['standard', 50],
            ['bass', 38]
        ] as const)
            for (const later of [buzz(9, RATE, 0.004), hum(9, RATE, 0.004)]) {
                const string = pluck({ hertz: hz(midi), sampleRate: RATE, seconds: 4 })
                const sound = mix(noise(11, RATE, 0.0003), RATE, [0.5, string], [2, later])
                const read = notes(heard(listenerFor(id), sound))
                expect(read.length).toBeGreaterThan(75)
                expect(read.at(-1)!.time).toBeLessThan(9)
            }
    })

    it('that was there from the start is the room 2 seconds after a string plucked at once', () => {
        const sound = mix(
            noise(6, RATE, 0.0005),
            RATE,
            [0, hum(6, RATE, 0.004, 100)],
            [0.2, pluck({ hertz: hz(50), sampleRate: RATE, seconds: 1.2 })]
        )
        const read = notes(heard(listenerFor('standard'), sound))
        expect(read.length).toBeGreaterThan(50)
        expect(read.at(-1)!.time).toBeLessThan(4)
    })

    it('becomes the room in a room that is not quiet, where its level moves a little', () => {
        for (const seed of [1, 2, 3]) {
            const room = noise(6, RATE, 0.01, seed)
            const sound = mix(room, RATE, [1, hum(5, RATE, 0.012, 300)])
            const read = notes(heard(listenerFor('ukulele'), sound))
            expect(read.length).toBeGreaterThan(50)
            expect(read.at(-1)!.time).toBeLessThan(3.4)
        }
    })

    it('is not a string that rings long and even, on any instrument', () => {
        for (const id of ['standard', 'seven-string', 'bass'])
            for (const midi of pitchesOf(id)) {
                const string = pluck({
                    hertz: hz(midi),
                    sampleRate: RATE,
                    seconds: 7,
                    falls: 0.2,
                    seed: midi
                })
                const sound = mix(noise(7.5, RATE, 0.0003), RATE, [0.5, string])
                const read = notes(heard(listenerFor(id), sound))
                expect([id, midi, read.length > 325]).toEqual([id, midi, true])
                expect(read.at(-1)!.time).toBeGreaterThan(7.4)
            }
    }, 60_000)

    it('is not a string plucked too softly to be heard as a pluck: that one dies away', () => {
        // Dark and slow, so the gate opens by its level; half a dB a second is a very long ring.
        for (const [id, midi] of [
            ['standard', 40],
            ['standard', 45],
            ['seven-string', 35],
            ['bass', 28],
            ['bass', 43]
        ] as const)
            for (const falls of [0.5, 3, 10]) {
                const seconds = falls === 10 ? 2.5 : 5
                const string = Float32Array.from({ length: seconds * RATE }, (_, i) => {
                    const time = i / RATE
                    const turn = 2 * Math.PI * hz(midi) * time
                    const wave =
                        Math.sin(turn) + 0.35 * Math.sin(2 * turn) + 0.2 * Math.sin(3 * turn)
                    return 0.03 * wave * Math.min(1, time / 0.06) * 10 ** ((-falls * time) / 20)
                })
                const listener = listenerFor(id)
                const read = notes(
                    heard(listener, mix(noise(seconds + 0.5, RATE, 0.0002), RATE, [0.5, string]))
                )
                expect(read.at(-1)!.time).toBeGreaterThan(seconds + 0.4)
                expect(read.length).toBeGreaterThan(seconds * 45)
                expect(worst(read, hz(midi))).toBeLessThan(10)
            }
    })
})

describe('the gate', () => {
    /** A string over a hum at -50 dB, then the hum a little louder; read as a bass. */
    const louder = (after: number, by: number): Reading[] =>
        notes(
            heard(
                listenerFor('bass'),
                mix(
                    noise(3.5, RATE, 0.0003),
                    RATE,
                    [0, hum(3.5, RATE, 0.003)],
                    [1, pluck({ hertz: hz(45), sampleRate: RATE, seconds: 0.8 })],
                    [after, hum(3.5 - after, RATE, by)]
                )
            )
        )

    it('closes after a string, on a room that is 3 dB louder by then', () => {
        const read = louder(1.8, 0.0012)
        expect(read.length).toBeGreaterThan(25)
        expect(read.at(-1)!.time).toBeLessThan(2.1)
    })

    it('is not held open by a hum on the pitch of the string', () => {
        const sound = mix(
            noise(3, RATE, 0.0003),
            RATE,
            [0, hum(3, RATE, 0.003)],
            [1, pluck({ hertz: 50.4, sampleRate: RATE, seconds: 0.8 })],
            [1.8, hum(1.2, RATE, 0.0018)]
        )
        expect(notes(heard(listenerFor('bass'), sound)).at(-1)!.time).toBeLessThan(2.1)
    })

    it('stays closed then, for a hum that comes 9 dB over the room', () => {
        expect(louder(2.6, 0.0055).at(-1)!.time).toBeLessThan(2.1)
    })

    it('does not open for a sound under -65 dB, in a room as quiet as a cable', () => {
        const string = pluck({ hertz: 110, sampleRate: RATE, seconds: 1, level: 0.0002 })
        const sound = mix(noise(1.5, RATE, 0.000005), RATE, [0.5, string])
        expect(notes(heard(listenerFor('standard'), sound))).toEqual([])
    })
})

describe('a string that already rings', () => {
    it('when the microphone starts does not hide the next plucks', () => {
        const next = 1.5
        const sound = mix(
            noise(3.2, RATE, 0.0005),
            RATE,
            [0, pluck({ hertz: 110, sampleRate: RATE, seconds: 3.2 })],
            [next, pluck({ hertz: hz(50), sampleRate: RATE, seconds: 1.7, seed: 2 })]
        ).subarray(0.15 * RATE)
        const all = notes(heard(listenerFor('standard'), sound))
        const after = all.filter((r) => Math.abs(centsBetween(r.frequency, hz(50))) < 20)
        expect(after.at(-1)!.time - after[0]!.time).toBeGreaterThan(1.2)
        expect(after.length).toBeGreaterThan(55)
    })

    it('is heard anew also when the next pluck is soft', () => {
        const second = 110 * 2 ** (30 / 1200)
        const sound = mix(
            noise(1.8, RATE, 0.0005),
            RATE,
            [0.3, pluck({ hertz: 110, sampleRate: RATE, seconds: 1.5 })],
            [1.2, pluck({ hertz: second, sampleRate: RATE, seconds: 0.6, level: 0.03, seed: 3 })]
        )
        const all = heard(listenerFor('standard'), sound)
        const after = all.filter((r) => r.time > 1.21 && r.time < 1.21 + LISTENING.attack)
        expect(after.length).toBeGreaterThan(3)
        expect(after.every((r) => r.state !== 'note')).toBe(true)
    })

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
        // The old pitch has no part in the first reading.
        expect(
            worst(
                notes(all).filter((r) => r.time > 1.21),
                second
            )
        ).toBeLessThan(5)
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

describe('a string that rang before a tone', () => {
    const ringing = pluck({ hertz: hz(50), sampleRate: RATE, seconds: 6, seed: 3 })
    const cut = Math.round(2.5 * RATE)
    /** A D string that rings, a tone, then the rest of its sound with what comes after. */
    function afterTone(rest: Float32Array): Reading[] {
        const listener = listenerFor('standard')
        heard(listener, noise(1, RATE, 0.001))
        heard(listener, ringing.subarray(0, 2 * RATE))
        listener.clear()
        return heard(listener, rest)
    }

    it('is read again, but not as plucked', () => {
        const read = afterTone(ringing.subarray(cut))
        expect(notes(read).length).toBeGreaterThan(20)
        expect(read.some((r) => r.state === 'attack')).toBe(false)
    })

    it('is plucked once it is', () => {
        const again = pluck({ hertz: hz(50), sampleRate: RATE, seconds: 1, seed: 4 })
        const rest = mix(ringing.subarray(cut, cut + 2 * RATE), RATE, [1, again])
        const plucked = afterTone(rest).filter((r) => r.state === 'attack')
        expect(plucked.length).toBeGreaterThan(0)
        expect(plucked[0]!.time).toBeGreaterThan(3.9)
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
