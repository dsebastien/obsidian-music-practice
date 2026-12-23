import { describe, expect, it } from 'bun:test'
import { tunings } from '@dsebastien/music-notation'
import type { ListeningState, Precision } from './listening'
import { frequencyOf, tunerStrings } from './tuner'
import { TuningCheck } from './tuning-check'
import type { Shown } from './tuning-check'

/** A check with a clock: `play` holds a pitch, `rest` another state, both 50 readings a second. */
function checking(tuning = 'standard', precision: Precision = 'normal', reference = 440) {
    const check = new TuningCheck(tunerStrings(tuning, 'letters', false), precision, reference)
    let time = 0
    const spoken: Shown[] = []
    const send = (state: ListeningState, frequency: number, confidence = 0.9): void => {
        time += 0.02
        check.read({ time, frequency, state, confidence, level: -20 })
        const now = check.speak(time)
        if (now) spoken.push(now)
    }
    const rest = (seconds: number, state: ListeningState = 'quiet'): void => {
        for (let i = 0; i < Math.round(seconds * 50); i++) send(state, 0)
    }
    /** The words shown while the pitch holds, each once in a row. */
    const play = (
        midi: number,
        cents: number,
        seconds: number,
        confidence?: number
    ): (string | null)[] => {
        const words: (string | null)[] = []
        for (let i = 0; i < Math.round(seconds * 50); i++) {
            send('note', frequencyOf(midi + cents / 100, reference), confidence)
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

    it('is measured from the reference A it is given', () => {
        for (const [reference, cents] of [
            [432, 31.77],
            [440, 0],
            [442, -7.85]
        ] as const) {
            const check = new TuningCheck([{ string: 1, midi: 69 }], 'normal', reference)
            check.read({ time: 1, frequency: 440, state: 'note', confidence: 1, level: -20 })
            expect(check.shown!.cents).toBeCloseTo(cents, 2)
            const { play, ticks } = checking('standard', 'normal', reference)
            play(45, 3, 1)
            expect(ticks()).toEqual([5])
        }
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

    it('is free again at the first pluck after the tick of the locked one, which stays', () => {
        const { check, play, rest, ticks } = checking()
        check.lock(6)
        play(40, 0, 1)
        expect(ticks()).toEqual([6])
        // Still ringing: still locked, whatever the pitch does.
        play(40, 7, 0.3)
        expect(check.lockedString).toBe(6)
        rest(0.1, 'attack')
        expect(check.lockedString).toBeNull()
        play(45, -30, 1)
        expect(check.shown).toMatchObject({ string: 5, word: 'low' })
        expect(ticks()).toEqual([6])
    })

    it('stays locked over plucks as long as it has no tick', () => {
        const { check, play, rest, ticks } = checking()
        // A tick from before the lock does not count: it is tuned again.
        play(40, 0, 1)
        check.lock(6)
        for (let pluck = 0; pluck < 3; pluck++) {
            rest(0.1, 'attack')
            play(40, -300, 0.6)
            expect(check.lockedString).toBe(6)
        }
        expect(ticks()).toEqual([])
        // In tune, then clearly out in the same ringing: no tick, so still locked.
        play(40, 0, 1)
        play(40, 30, 0.6)
        rest(0.1, 'attack')
        expect(check.lockedString).toBe(6)
        // With a finer limit the tick goes, and the lock stays.
        play(40, 4, 1)
        check.setPrecision('fine')
        rest(0.1, 'attack')
        expect(check.lockedString).toBe(6)
    })

    it('is freed by its own tick only, and by a pluck only', () => {
        const { check, play, rest } = checking()
        check.lock(6)
        play(40, 0, 1)
        // The next one selected while the first still rings: its own tick is still to come.
        check.lock(5)
        rest(0.1, 'attack')
        play(45, -300, 0.5)
        expect(check.lockedString).toBe(5)
        play(45, 0, 1)
        rest(0.3, 'unclear')
        rest(0.3)
        expect(check.lockedString).toBe(5)
        rest(0.1, 'attack')
        expect(check.lockedString).toBeNull()
    })

    it('is freed by hand at any time, also after its tick', () => {
        const { check, play, ticks } = checking()
        check.lock(6)
        play(40, 0, 1)
        check.lock(null)
        play(45, 0, 0.1)
        expect(check.shown!.string).toBe(5)
        expect(ticks()).toEqual([6])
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

    it('counts a faint note for half, and only well inside the limit', () => {
        const FAINT = 0.7
        const held = (cents: number, seconds: number): number[] => {
            const { play, ticks } = checking()
            play(45, 0, 0.6)
            play(45, cents, seconds, FAINT)
            return ticks()
        }
        expect(held(0, 0.36)).toEqual([])
        expect(held(0, 0.46)).toEqual([5])
        expect(held(2.9, 0.46)).toEqual([5])
        expect(held(3.1, 3)).toEqual([])
        expect(held(-3.1, 3)).toEqual([])
        // Between, the hold waits; over the limit, it starts again.
        for (const [cents, ticked] of [
            [4, [5]],
            [6, []]
        ] as const) {
            const { play, ticks } = checking()
            play(45, 0, 0.6)
            play(45, cents, 0.2, FAINT)
            play(45, 0, 0.3)
            expect([cents, ticks()]).toEqual([cents, [...ticked]])
        }
    })

    it('keeps a tick while the string dies away out of tune in the noise', () => {
        const { play, ticks } = checking()
        play(45, 0, 1)
        play(45, 15, 3, 0.7)
        expect(ticks()).toEqual([5])
        play(45, 15, 0.6)
        expect(ticks()).toEqual([])
    })

    it('does not flicker at the limit', () => {
        const { play } = checking()
        play(45, 4, 0.3)
        const words = new Set<string | null>()
        for (let i = 0; i < 20; i++)
            for (const word of [...play(45, 5.6, 0.1), ...play(45, 4.4, 0.1)]) words.add(word)
        expect([...words]).toEqual(['almost'])
        // A little out for a moment is still close; clearly out: the direction again.
        expect(play(45, 5.6, 0.6)).toEqual(['almost'])
        expect(play(45, 7, 0.5)).toEqual(['almost', 'high'])
    })

    it('does not stay "almost" on a string that is a little out: the direction after a second', () => {
        for (const [precision, cents, word] of [
            ['normal', -6, 'low'],
            ['normal', 6, 'high'],
            ['fine', -4, 'low']
        ] as const) {
            const from = -Math.sign(cents)
            const { play, rest, ticks } = checking('standard', precision)
            for (let pluck = 0; pluck < 3; pluck++) {
                // The start of the string passes through the limit.
                for (let i = 10; i > -Math.abs(cents); i--) play(45, from * i, 0.06)
                expect(play(45, cents, 0.7).at(-1)).not.toBe(word)
                expect(play(45, cents, 0.4).at(-1)).toBe(word)
                expect(play(45, cents, 2)).toEqual([word])
                rest(0.1, 'attack')
            }
            expect(ticks()).toEqual([])
        }
    })

    it('gives a string that sounds again after a silence its whole second', () => {
        const { play, rest } = checking()
        play(45, -4, 0.3)
        expect(play(45, -6, 0.7)).toEqual(['almost'])
        rest(0.4)
        expect(play(45, -6, 0.7)).toEqual(['almost'])
        expect(play(45, -6, 0.4)).toEqual(['almost', 'low'])
    })

    it('says the direction too when a string that was in tune drifts out and stays there', () => {
        const { play } = checking()
        play(45, 0, 1)
        expect(play(45, -6, 0.9)).toEqual(['inTune'])
        expect(play(45, -6, 0.2)).toEqual(['inTune', 'low'])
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

    /** The strings of a tuning that have the note of another one. */
    const twinsOf = (pitches: readonly number[]): number[] =>
        pitches.filter((midi, i) => pitches.indexOf(midi) !== i)

    it('go to one string for each string plucked, in every tuning, also between near notes', () => {
        for (const { id, pitches } of tunings())
            for (const midi of new Set(pitches)) {
                const { play, rest, ticks } = checking(id)
                for (let pluck = 0; pluck < 3; pluck++) {
                    play(midi, 0, 1)
                    rest(pluck ? 2 : 0.1, 'unclear')
                    rest(0.1, 'attack')
                }
                expect([id, midi, ticks().length]).toEqual([id, midi, 1])
            }
    })

    it('go to a string with the same note as another once it is locked, in every such tuning', () => {
        const withTwins = tunings().filter(({ pitches }) => twinsOf(pitches).length)
        expect(withTwins.map(({ id }) => id)).toContain('open-d5')
        for (const { id, pitches } of withTwins) {
            const { check, play, rest, ticks } = checking(id)
            const strings = tunerStrings(id, 'letters', false)
            for (const { midi } of strings) {
                play(midi, 0, 1)
                rest(0.1, 'attack')
            }
            expect([id, ticks().length]).toEqual([id, new Set(pitches).size])
            for (let left = twinsOf(pitches).length; left > 0; left--) {
                const next = strings.find((s) => s.string === check.next)!
                const twin = strings.find((s) => s.string === check.twin)!
                expect(twin.midi).toBe(next.midi)
                expect(ticks()).toContain(twin.string)
                check.lock(next.string)
                // Pressed: nothing more to say of it.
                expect(check.twin).toBeNull()
                rest(0.1, 'attack')
                play(next.midi, 0, 1)
                expect(ticks()).toContain(next.string)
                rest(0.1, 'attack')
                expect(check.lockedString).toBeNull()
            }
            expect([id, check.next, check.twin]).toEqual([id, null, null])
        }
    })

    it('ask for a lock only once the other string of the same note has its own', () => {
        const { check, play } = checking('open-d5')
        play(38, 0, 1)
        play(45, 0, 1)
        expect([check.next, check.twin]).toEqual([4, null])
        play(50, 0, 1)
        expect([check.next, check.twin]).toEqual([3, 4])
    })

    it('are not given to a twin for the sound of the other one: it needs its own pluck', () => {
        for (const [first, second] of [
            [4, 3],
            [3, 4]
        ] as const) {
            const { check, play, rest, ticks } = checking('open-d5')
            if (first === 3) check.lock(3)
            play(50, 0, 1)
            expect(ticks()).toEqual([first])
            check.lock(second)
            // It still rings, then moves a little: the word follows it, the tick does not.
            expect(play(50, 0, 3)).toEqual([null, 'almost'])
            rest(0.2, 'unclear')
            expect(play(50, 4, 1)).toEqual(['almost'])
            expect(play(50, -8, 1.1).at(-1)).toBe('low')
            expect(ticks()).toEqual([first])
            rest(0.1, 'attack')
            play(50, 0, 1)
            expect(ticks().toSorted()).toEqual([3, 4])
        }
    })

    it('are not given to a twin when a string with a tick is plucked again, then the twin locked', () => {
        const { check, play, rest, ticks } = checking('open-d5')
        play(50, 0, 1)
        rest(1)
        rest(0.1, 'attack')
        play(50, 0, 0.3)
        check.lock(3)
        play(50, 0, 2)
        expect(ticks()).toEqual([4])
    })

    it('are not taken from a twin for the sound of the other one', () => {
        const { check, play, rest, ticks } = checking('open-d5')
        play(50, 0, 1)
        check.lock(3)
        rest(0.1, 'attack')
        play(50, 0, 1)
        check.lock(4)
        play(50, -30, 1)
        expect(ticks().toSorted()).toEqual([3, 4])
        rest(0.1, 'attack')
        play(50, -30, 1)
        expect(ticks()).toEqual([3])
    })

    it('of the string locked first is not given to its twin when it is plucked again', () => {
        const { check, play, rest, ticks } = checking('open-d5')
        check.lock(3)
        for (let pluck = 0; pluck < 3; pluck++) {
            play(50, 0, 1)
            rest(2)
            rest(0.1, 'attack')
        }
        expect(ticks()).toEqual([3])
    })
})

describe('a clock that starts again', () => {
    it('is no gap: a late reading of the old one blocks neither the tick nor the end', () => {
        const at = (time: number, state: ListeningState = 'note') => ({
            time,
            frequency: state === 'note' ? 110 : 0,
            state,
            confidence: 1,
            level: -20
        })
        const check = new TuningCheck(tunerStrings('standard', 'letters', false), 'normal', 440)
        check.read(at(60))
        for (let time = 0.02; time < 1; time += 0.02) check.read(at(time))
        expect([...check.tuned]).toEqual([5])
        check.read(at(60))
        for (let time = 0.02; time < 1.5; time += 0.02) check.read(at(time, 'quiet'))
        expect(check.shown).toBeNull()
        expect([...check.tuned]).toEqual([5])
    })
})

describe('what a screen reader hears', () => {
    it('is the string and the word, once they have settled', () => {
        const { play, spoken } = checking()
        const said = (): string[] =>
            spoken.splice(0).map((s) => `${s.string ?? `? ${s.midi}`} ${s.word}`)
        play(45, -30, 0.8)
        expect(said()).toEqual([])
        play(45, -28, 3)
        expect(said()).toEqual(['5 low'])
        // "Almost" passes by; "in tune" is held already.
        play(45, 0, 1)
        expect(said()).toEqual(['5 inTune'])
        // The same again, in one ringing: nothing new.
        play(45, 0, 3)
        expect(said()).toEqual([])
        play(50, 40, 2)
        expect(said()).toEqual(['4 high'])
        play(45, 250, 2)
        expect(said()).toEqual(['? 48 null'])
    })

    it('is said again after each pluck, once, also when the word is the same', () => {
        const { play, rest, spoken } = checking()
        const said = (): (string | null)[] => spoken.splice(0).map((s) => s.word)
        for (const pause of [0.1, 2]) {
            for (let pluck = 0; pluck < 3; pluck++) {
                play(45, -30, 4)
                expect(said()).toEqual(['low'])
                rest(pause, 'quiet')
                rest(0.1, 'attack')
            }
        }
        // In tune, then plucked again and out: the old word is not said for the new pluck.
        play(45, 0, 1)
        expect(said()).toEqual(['inTune'])
        rest(0.1, 'attack')
        play(45, 20, 2)
        expect(said()).toEqual(['high'])
    })

    it('waits its whole second after a new pluck', () => {
        const { play, rest, spoken } = checking()
        play(45, -30, 0.9)
        rest(0.1, 'attack')
        play(45, -30, 0.9)
        expect(spoken).toEqual([])
        play(45, -30, 0.4)
        expect(spoken.map((s) => s.word)).toEqual(['low'])
    })

    it('is not the last value, once the sound stopped', () => {
        const { play, rest, spoken } = checking()
        play(45, -30, 1.1)
        rest(1)
        expect(spoken).toEqual([])
    })
})
