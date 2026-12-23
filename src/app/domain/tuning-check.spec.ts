import { describe, expect, it } from 'bun:test'
import type { ListeningState, Precision } from './listening'
import { frequencyOf, tunerStrings } from './tuner'
import { TuningCheck } from './tuning-check'
import type { Shown } from './tuning-check'

/** A check with a clock: `play` holds a pitch, `rest` another state, both 50 readings a second. */
function checking(tuning = 'standard', precision: Precision = 'normal', reference = 440) {
    const check = new TuningCheck(tunerStrings(tuning, 'letters', false), precision, reference)
    let time = 0
    const spoken: Shown[] = []
    const send = (state: ListeningState, frequency: number): void => {
        time += 0.02
        check.read({ time, frequency, state, confidence: 0.9, level: -20 })
        const now = check.speak(time)
        if (now) spoken.push(now)
    }
    const rest = (seconds: number, state: ListeningState = 'quiet'): void => {
        for (let i = 0; i < Math.round(seconds * 50); i++) send(state, 0)
    }
    /** The words shown while the pitch holds, each once in a row. */
    const play = (midi: number, cents: number, seconds: number): (string | null)[] => {
        const words: (string | null)[] = []
        for (let i = 0; i < Math.round(seconds * 50); i++) {
            send('note', frequencyOf(midi + cents / 100, reference))
            const word = check.shown?.word ?? null
            if (words.at(-1) !== word || !words.length) words.push(word)
        }
        return words
    }
    return { check, play, rest, spoken, ticks: () => [...check.tuned] }
}

describe('the string and its distance', () => {
    it('is the nearest string, in cents from its note', () => {
        const { check, play } = checking()
        play(45, -12, 0.1)
        expect(check.shown).toMatchObject({ string: 5, midi: 45, held: false })
        expect(check.shown!.cents).toBeCloseTo(-12, 6)
        play(64, 7, 0.1)
        expect(check.shown!.string).toBe(1)
        expect(check.shown!.cents).toBeCloseTo(7, 6)
    })

    it('is measured from the reference A it is given, 440 Hz by default', () => {
        const { check, play } = checking('standard', 'normal', 432)
        play(45, 3, 0.1)
        expect(check.shown!.cents).toBeCloseTo(3, 6)
        const plain = new TuningCheck([{ string: 1, midi: 69 }], 'normal')
        plain.read({ time: 1, frequency: 440, state: 'note', confidence: 1, level: -20 })
        expect(plain.shown!.cents).toBeCloseTo(0, 6)
    })

    it('ends the needle at 50 cents, with the word still there', () => {
        const { check, play } = checking()
        expect(play(45, -120, 0.5)).toEqual([null, 'low'])
        expect(check.shown).toMatchObject({ string: 5, midi: 44, cents: -50 })
        play(45, 90, 0.5)
        expect(check.shown).toMatchObject({ cents: 50, word: 'high' })
    })

    it('is asked for from 35 % of the way to the next string on', () => {
        // A to D: 500 cents. G to B: 400.
        for (const [midi, cents, string] of [
            [45, 170, 5],
            [45, 180, null],
            [45, 320, null],
            [45, 330, 4],
            [55, 135, 3],
            [55, 145, null],
            [55, 255, null],
            [55, 265, 2],
            // Under the lowest and over the highest, as far as on the other side.
            [40, -170, 6],
            [40, -180, null],
            [64, 170, 1],
            [64, 180, null]
        ] as const) {
            const { check, play } = checking()
            play(midi, cents, 0.1)
            expect([midi, cents, check.shown!.string]).toEqual([midi, cents, string])
        }
        const { check, play } = checking()
        play(45, 250, 0.5)
        expect(check.shown).toEqual({
            string: null,
            midi: 48,
            cents: null,
            word: null,
            held: false
        })
    })

    it('does not flicker at that limit', () => {
        const { check, play } = checking()
        play(45, 170, 0.1)
        play(45, 195, 0.1)
        expect(check.shown!.string).toBe(5)
        play(45, 205, 0.1)
        expect(check.shown!.string).toBeNull()
        play(45, 180, 0.1)
        expect(check.shown!.string).toBeNull()
    })

    it('goes by pitch, not by the order of the strings (ukulele)', () => {
        const { check, play } = checking('ukulele')
        for (const [midi, string] of [
            [67, 4],
            [60, 3],
            [64, 2],
            [69, 1]
        ] as const) {
            play(midi, 0, 0.1)
            expect(check.shown!.string).toBe(string)
        }
    })

    it('stays the locked one, however far the pitch, until it is freed', () => {
        const { check, play } = checking()
        check.lock(4)
        expect(check.lockedString).toBe(4)
        play(45, 0, 0.5)
        expect(check.shown).toMatchObject({ string: 4, midi: 45, cents: -50, word: 'low' })
        check.lock(null)
        expect(check.shown).toBeNull()
        play(45, 0, 0.1)
        expect(check.shown!.string).toBe(5)
    })
})

describe('the word', () => {
    it('is "almost" up to 5 cents, and "in tune" once held for 800 ms', () => {
        const { check, play, ticks } = checking()
        expect(play(45, 4.9, 0.8)).toEqual([null, 'almost'])
        expect(ticks()).toEqual([])
        expect(play(45, 4.9, 0.06)).toContain('inTune')
        expect(ticks()).toEqual([5])
        expect(check.shown!.word).toBe('inTune')
        expect(checking().play(45, 5.1, 2)).toEqual([null, 'high'])
        expect(checking().play(45, -5.1, 2)).toEqual([null, 'low'])
    })

    it('needs 3 cents with Fine', () => {
        expect(checking('standard', 'fine').play(45, 3.1, 2)).toEqual([null, 'high'])
        expect(checking('standard', 'fine').play(45, -2.9, 1)).toEqual([null, 'almost', 'inTune'])
    })

    it('starts the hold again when the string leaves the limit, or another one sounds', () => {
        const { play, ticks } = checking()
        play(45, 0, 0.6)
        play(45, 6, 0.06)
        play(45, 0, 0.6)
        play(50, 0, 0.6)
        play(45, 0, 0.6)
        expect(ticks()).toEqual([])
        play(45, 0, 0.3)
        expect(ticks()).toEqual([5])
    })

    it('needs the hold in one ringing: a silence starts it again, a moment does not', () => {
        const { play, rest, ticks } = checking()
        play(45, 0, 0.6)
        rest(0.4)
        play(45, 0, 0.6)
        expect(ticks()).toEqual([])
        rest(0.1, 'unclear')
        play(45, 0, 0.3)
        expect(ticks()).toEqual([5])
    })

    it('does not flicker at the limit', () => {
        const { play } = checking()
        play(45, 4, 0.3)
        const words = new Set<string | null>()
        for (let i = 0; i < 20; i++)
            for (const word of [...play(45, 5.6, 0.1), ...play(45, 4.4, 0.1)]) words.add(word)
        expect([...words]).toEqual(['almost'])
        // Clearly out: the direction again.
        expect(play(45, 7, 0.5)).toEqual(['almost', 'high'])
    })

    it('waits for the sharp start of a string to pass', () => {
        const { play } = checking()
        const words = [...play(45, 15, 0.1), ...play(45, 8, 0.08), ...play(45, 4, 0.5)]
        expect(words).not.toContain('high')
        expect(words.at(-1)).toBe('almost')
    })
})

describe('the end of the sound', () => {
    it('keeps the last value in grey for a second, then shows nothing', () => {
        const { check, play, rest } = checking()
        play(45, -20, 0.5)
        rest(0.1)
        expect(check.shown!.held).toBe(false)
        rest(0.2)
        expect(check.shown).toMatchObject({ string: 5, word: 'low', held: true })
        rest(0.8)
        expect(check.shown!.held).toBe(true)
        rest(0.2)
        expect(check.shown).toBeNull()
    })

    it('says that a sound is unclear only when it goes on', () => {
        const { check, rest, play } = checking()
        rest(0.4, 'unclear')
        expect(check.unclear).toBe(false)
        rest(0.2, 'unclear')
        expect(check.unclear).toBe(true)
        rest(0.02)
        expect(check.unclear).toBe(false)
        rest(1, 'unclear')
        play(45, 0, 0.02)
        expect(check.unclear).toBe(false)
    })
})

describe('the ticks', () => {
    it('name the next string without one, low string first, until all are done', () => {
        const { check, play, ticks } = checking()
        expect(check.next).toBe(6)
        play(45, 0, 1)
        expect(check.next).toBe(6)
        play(40, 0, 1)
        expect(check.next).toBe(4)
        for (const midi of [50, 55, 59, 64]) play(midi, 0, 1)
        expect(check.next).toBeNull()
        expect(ticks().toSorted()).toEqual([1, 2, 3, 4, 5, 6])
    })

    it('go when the string is heard clearly out, not for a sharp attack or a small drift', () => {
        const { play, rest, ticks } = checking()
        play(45, 0, 1)
        play(45, 9, 2)
        rest(0.1, 'attack')
        play(45, 25, 0.4)
        play(45, 0, 0.2)
        expect(ticks()).toEqual([5])
        play(45, -11, 0.6)
        expect(ticks()).toEqual([])
    })

    it('stay for a lock, and go with a finer limit', () => {
        const { check, play, ticks } = checking()
        play(45, 4, 1)
        check.lock(4)
        check.lock(null)
        check.setPrecision('normal')
        expect(ticks()).toEqual([5])
        check.setPrecision('fine')
        expect(ticks()).toEqual([])
        play(45, 2, 1)
        check.setPrecision('normal')
        expect(ticks()).toEqual([5])
    })

    it('go one by one to strings with the same note, each with its own pluck', () => {
        const check = new TuningCheck(
            [
                { string: 3, midi: 50 },
                { string: 2, midi: 57 },
                { string: 1, midi: 57 }
            ],
            'normal'
        )
        let time = 0
        const ring = (state: ListeningState, seconds: number): void => {
            for (let i = 0; i < seconds * 50; i++)
                check.read({
                    time: (time += 0.02),
                    frequency: 220,
                    state,
                    confidence: 1,
                    level: -20
                })
        }
        ring('note', 3)
        expect([...check.tuned]).toEqual([2])
        ring('attack', 0.1)
        ring('note', 1)
        expect([...check.tuned]).toEqual([2, 1])
    })
})

describe('what a screen reader hears', () => {
    it('is the string and the word, once they have settled', () => {
        const { play, rest, spoken } = checking()
        const said = (): string[] =>
            spoken.splice(0).map((s) => `${s.string ?? `? ${s.midi}`} ${s.word}`)
        play(45, -30, 0.8)
        expect(said()).toEqual([])
        play(45, -28, 3)
        expect(said()).toEqual(['5 low'])
        // "Almost" passes by; "in tune" is held already.
        play(45, 0, 1)
        expect(said()).toEqual(['5 inTune'])
        rest(3)
        play(45, 0, 3)
        // "Almost" again for less than a second, then the same as before: nothing new.
        expect(said()).toEqual([])
        play(50, 40, 2)
        expect(said()).toEqual(['4 high'])
        play(45, 250, 2)
        expect(said()).toEqual(['? 48 null'])
    })
})
