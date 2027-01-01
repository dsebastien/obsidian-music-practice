import { describe, expect, it } from 'bun:test'
import { setLanguage } from '../i18n/i18n'
import {
    accentsFor,
    beatLight,
    beatMarkLabel,
    accentsFrom,
    beatOf,
    clickLevel,
    isSilentBar,
    markedKind,
    nextMark,
    stepFrom,
    withMark,
    bpmFromTaps,
    clampBpm,
    countInBeats,
    createDefaultMetronomeSettings,
    drillCountIn,
    firstPlace,
    meterLabel,
    meterOf,
    tickKind,
    tickSeconds,
    trainerBpm,
    type Place,
    type RunSettings,
    type Step
} from './metronome'

describe('metronome', () => {
    it('accents the first click of a bar and marks subdivisions', () => {
        expect([0, 1, 2, 3, 4].map((t) => tickKind(t, 4, 1))).toEqual([
            'accent',
            'beat',
            'beat',
            'beat',
            'accent'
        ])
        expect([0, 1, 2, 3].map((t) => tickKind(t, 2, 2))).toEqual(['accent', 'sub', 'beat', 'sub'])
        expect([0, 1, 2, 3, 4, 5].map((t) => beatOf(t, 2, 3))).toEqual([0, 0, 0, 1, 1, 1])
    })

    it('times clicks by tempo and subdivision, within 20 to 300 BPM', () => {
        expect(tickSeconds(120, 1)).toBe(0.5)
        expect(tickSeconds(120, 2)).toBe(0.25)
        expect(clampBpm(5)).toBe(20)
        expect(clampBpm(500)).toBe(300)
        expect(clampBpm(Number.NaN)).toBe(20)
    })

    it('steps the speed trainer every few bars, and on demand, up to its target', () => {
        const trainer = { start: 60, step: 2, everyBars: 4, target: 66 }
        expect(trainerBpm(trainer, 3)).toBe(60)
        expect(trainerBpm(trainer, 4)).toBe(62)
        expect(trainerBpm(trainer, 4, 1)).toBe(64)
        expect(trainerBpm(trainer, 40)).toBe(66)
        expect(trainerBpm({ ...trainer, target: null }, 40)).toBe(80)
    })

    it('reads a tempo from taps, and starts over after a pause', () => {
        expect(bpmFromTaps([0, 500, 1000, 1500])).toBe(120)
        expect(bpmFromTaps([0])).toBeNull()
        expect(bpmFromTaps([0, 3000])).toBeNull()
    })

    it('never slows down toward a target below the start, and reads taps after a pause', () => {
        expect(trainerBpm({ start: 100, step: 2, everyBars: 1, target: 80 }, 3)).toBe(106)
        expect(bpmFromTaps([0, 500, 5000, 5500, 6000])).toBe(120)
    })
})

describe('the clicks of a run (#169)', () => {
    const run = (change: Partial<RunSettings> = {}): RunSettings => ({
        settings: createDefaultMetronomeSettings(),
        beatsPerBar: 2,
        subdivision: 1,
        trainer: null,
        taps: 0,
        ...change
    })
    /** `count` steps from `place`, and the place after them. */
    const walk = (place: Place, count: number, by: RunSettings): { steps: Step[]; at: Place } => {
        const steps: Step[] = []
        let at = place
        for (let n = 0; n < count; n++) {
            const step = stepFrom(at, by)
            steps.push(step)
            at = step.next
        }
        return { steps, at }
    }

    it('counts in with one click a beat, then plays the bars with their subdivisions', () => {
        const { steps } = walk(firstPlace(120, 2), 6, run({ subdivision: 2 }))
        expect(steps.map((s) => [s.kind, s.beat, s.countIn, s.onBeat, s.seconds])).toEqual([
            ['count', 0, true, true, 0.5],
            ['beat', 1, true, true, 0.5],
            ['accent', 0, false, true, 0.25],
            ['sub', 0, false, false, 0.25],
            ['beat', 1, false, true, 0.25],
            ['sub', 1, false, false, 0.25]
        ])
    })

    it('steps the trainer after a full bar, never at the first one', () => {
        const trainer = { start: 100, step: 5, everyBars: 1, target: 108 }
        const { steps } = walk(firstPlace(100, 0), 7, run({ trainer }))
        expect(steps.map((s) => s.bpm)).toEqual([100, 100, 105, 105, 108, 108, 108])
        expect(steps[2]!.seconds).toBeCloseTo(60 / 105)
    })

    it('says nothing sounds in a silent bar and on a silent beat, and goes on counting', () => {
        const settings = {
            ...createDefaultMetronomeSettings(),
            silentBars: true,
            playBars: 1,
            muteBars: 1,
            accents: { '2': ['accent' as const, 'silent' as const] }
        }
        const { steps } = walk(firstPlace(100, 0), 5, run({ settings }))
        expect(steps.map((s) => s.kind)).toEqual(['accent', null, null, null, 'accent'])
        expect(steps.map((s) => s.silent)).toEqual([false, false, true, true, false])
        expect(steps.map((s) => s.beat)).toEqual([0, 1, 0, 1, 0])
    })

    it('starts a new bar when the beats or the clicks change', () => {
        const { at } = walk(firstPlace(100, 0), 1, run({ beatsPerBar: 4 }))
        const { steps } = walk(at, 3, run({ beatsPerBar: 3 }))
        expect(steps.map((s) => s.kind)).toEqual(['accent', 'beat', 'beat'])
        expect(steps[0]!.next.bar).toBe(1)
    })
})

describe('time signatures (#77)', () => {
    it('counts simple meters as their beats and keeps the clicks', () => {
        expect(meterOf('3/4')).toEqual({ beatsPerBar: 3, subdivision: null })
        expect(meterOf(' 4 / 4 ')).toEqual({ beatsPerBar: 4, subdivision: null })
        expect(meterOf('2/2')).toEqual({ beatsPerBar: 2, subdivision: null })
        expect(meterOf('5/4')).toEqual({ beatsPerBar: 5, subdivision: null })
        expect(meterOf('7/8')).toEqual({ beatsPerBar: 7, subdivision: null })
        expect(meterOf('3/8')).toEqual({ beatsPerBar: 3, subdivision: null })
        expect(meterOf('C')).toEqual({ beatsPerBar: 4, subdivision: null })
        expect(meterOf('¢')).toEqual({ beatsPerBar: 2, subdivision: null })
    })

    it('counts compound meters in dotted beats of three clicks', () => {
        expect(meterOf('6/8')).toEqual({ beatsPerBar: 2, subdivision: 3 })
        expect(meterOf('9/8')).toEqual({ beatsPerBar: 3, subdivision: 3 })
        expect(meterOf('12/8')).toEqual({ beatsPerBar: 4, subdivision: 3 })
        expect(meterOf('6/16')).toEqual({ beatsPerBar: 2, subdivision: 3 })
        expect(meterLabel('6/8', meterOf('6/8')!)).toBe('6/8 (2 beats)')
        expect(meterLabel(' 3/4', meterOf('3/4')!)).toBe('3/4')
    })

    it('ignores what the metronome cannot count', () => {
        for (const value of [
            '',
            'waltz',
            '1/4',
            '13/4',
            '4/3',
            '4/5',
            '3/4/4',
            null,
            undefined,
            {},
            34
        ])
            expect(meterOf(value)).toBeNull()
    })
})

describe('count-in (#77)', () => {
    it('clicks every beat of the count-in bars, at most 4 bars', () => {
        expect(countInBeats(1, 4)).toBe(4)
        expect(countInBeats(2, 3)).toBe(6)
        expect(countInBeats(0, 4)).toBe(0)
        expect(countInBeats(9, 2)).toBe(8)
        expect(countInBeats(-1, 4)).toBe(0)
    })

    it('counts a drill in with 3, 2, 1 when the metronome counts in', () => {
        expect(drillCountIn(1)).toBe(3)
        expect(drillCountIn(0)).toBe(0)
    })

    it('counts in one bar and does not flash by default', () => {
        expect(createDefaultMetronomeSettings()).toMatchObject({ countInBars: 1, flash: false })
    })
})

describe('click levels (#161)', () => {
    it('keeps the first versions levels by default: accent 1, beat 0.7, subdivision 0.35, count-in 0.8', () => {
        const m = createDefaultMetronomeSettings()
        const levels = (['accent', 'beat', 'sub', 'count'] as const).map((k) =>
            clickLevel({ ...m, volume: 1 }, k)
        )
        expect(levels).toEqual([1, 0.7, 0.35, 0.8])
    })

    it('takes the accent and subdivision shares of the volume', () => {
        const m = { volume: 0.5, accentVolume: 0.8, subVolume: 0.2 }
        expect(clickLevel(m, 'accent')).toBeCloseTo(0.4)
        expect(clickLevel(m, 'sub')).toBeCloseTo(0.1)
        expect(clickLevel(m, 'beat')).toBeCloseTo(0.35)
    })
})

describe('accent patterns (#161)', () => {
    it('is an accent then beats until changed', () => {
        expect(accentsFor({}, 4)).toEqual(['accent', 'beat', 'beat', 'beat'])
        // A kept pattern of another length is not this one.
        expect(accentsFor({ '4': ['beat', 'beat', 'beat'] }, 4)).toEqual([
            'accent',
            'beat',
            'beat',
            'beat'
        ])
    })

    it('cycles accent, normal, silent', () => {
        expect(nextMark('accent')).toBe('beat')
        expect(nextMark('beat')).toBe('silent')
        expect(nextMark('silent')).toBe('accent')
    })

    it('makes 7/8 as 2+2+3', () => {
        let p = withMark({}, 7, 2, 'accent')
        p = withMark(p, 7, 4, 'accent')
        expect(accentsFor(p, 7)).toEqual([
            'accent',
            'beat',
            'accent',
            'beat',
            'accent',
            'beat',
            'beat'
        ])
    })

    it('makes a backbeat on 2 and 4 only', () => {
        let p = withMark({}, 4, 0, 'silent')
        p = withMark(p, 4, 1, 'accent')
        p = withMark(p, 4, 2, 'silent')
        p = withMark(p, 4, 3, 'accent')
        expect(p).toEqual({ '4': ['silent', 'accent', 'silent', 'accent'] })
        // Kept per time signature: 3 beats are untouched.
        expect(accentsFor(p, 3)).toEqual(['accent', 'beat', 'beat'])
    })

    it('drops a pattern back to the usual one, and never changes the one given', () => {
        const given = { '3': ['accent', 'accent', 'beat'] as ('accent' | 'beat')[] }
        const back = withMark(given, 3, 1, 'beat')
        expect(back).toEqual({})
        expect(given['3']).toEqual(['accent', 'accent', 'beat'])
        expect(withMark(given, 3, 7, 'silent')).toEqual(given)
    })

    it('reads only well-formed patterns from data.json', () => {
        expect(
            accentsFrom({
                '4': ['silent', 'accent', 'silent', 'accent'],
                '3': ['accent', 'beat'],
                '5': ['accent', 'loud', 'beat', 'beat', 'beat'],
                '13': Array(13).fill('beat'),
                '04': ['beat', 'beat', 'beat', 'beat'],
                'x': ['beat']
            })
        ).toEqual({ '4': ['silent', 'accent', 'silent', 'accent'] })
        expect(accentsFrom(null)).toEqual({})
        expect(accentsFrom(['accent'])).toEqual({})
    })

    it('sounds a beat as its mark; a subdivision and the count-in stay as they are', () => {
        const pattern = ['silent', 'accent', 'beat'] as const
        expect(markedKind('accent', 0, pattern)).toBeNull()
        expect(markedKind('beat', 1, pattern)).toBe('accent')
        expect(markedKind('beat', 2, pattern)).toBe('beat')
        expect(markedKind('sub', 0, pattern)).toBe('sub')
        expect(markedKind('count', 0, pattern)).toBe('count')
    })
})

describe('silent bars (#161)', () => {
    const on = { silentBars: true, playBars: 3, muteBars: 1 }

    it('plays 3 bars, then is silent for 1, again and again', () => {
        expect([0, 1, 2, 3, 4, 5, 6, 7].map((b) => isSilentBar(on, b))).toEqual([
            false,
            false,
            false,
            true,
            false,
            false,
            false,
            true
        ])
    })

    it('takes both numbers', () => {
        const s = { silentBars: true, playBars: 2, muteBars: 2 }
        expect([0, 1, 2, 3, 4].map((b) => isSilentBar(s, b))).toEqual([
            false,
            false,
            true,
            true,
            false
        ])
    })

    it('is never silent when off, before the first bar, or with numbers below 1', () => {
        expect(isSilentBar({ ...on, silentBars: false }, 3)).toBe(false)
        expect(isSilentBar(on, -1)).toBe(false)
        expect(isSilentBar({ silentBars: true, playBars: 0, muteBars: 0 }, 1)).toBe(true)
        expect(isSilentBar({ silentBars: true, playBars: 0, muteBars: 0 }, 0)).toBe(false)
    })
})

describe('beat display follows the accent pattern (#161)', () => {
    it('lights each beat as its mark: an accent, a beat, a silent beat', () => {
        const backbeat = ['silent', 'accent', 'silent', 'accent'] as const
        expect([0, 1, 2, 3].map((n) => beatLight(backbeat, n, false))).toEqual([
            'silent',
            'accent',
            'silent',
            'accent'
        ])
        const plain = ['beat', 'beat', 'beat'] as const
        expect(beatLight(plain, 0, false)).toBe('beat')
    })

    it('uses the usual pattern for a beat the pattern lacks, and the count-in for all count-in beats', () => {
        expect(beatLight([], 0, false)).toBe('accent')
        expect(beatLight([], 2, false)).toBe('beat')
        expect(beatLight(['silent', 'beat'], 0, true)).toBe('count')
        expect(beatLight(['silent', 'beat'], 1, true)).toBe('count')
    })
})

describe('beat button names (#161)', () => {
    it('name the beat and its mark, in English and in French', () => {
        expect(beatMarkLabel('accent', 0)).toBe('Beat 1: accent')
        expect(beatMarkLabel('beat', 1)).toBe('Beat 2: normal')
        expect(beatMarkLabel('silent', 6)).toBe('Beat 7: silent')
        setLanguage('fr')
        try {
            expect(beatMarkLabel('accent', 0)).toBe('Temps 1 : accent')
            expect(beatMarkLabel('beat', 1)).toBe('Temps 2 : normal')
            expect(beatMarkLabel('silent', 6)).toBe('Temps 7 : muet')
        } finally {
            setLanguage('en')
        }
    })
})
