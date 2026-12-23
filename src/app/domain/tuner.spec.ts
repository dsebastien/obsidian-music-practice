import { afterEach, describe, expect, it } from 'bun:test'
import { pluckedString, tunings } from '@dsebastien/music-notation'
import { setLanguage } from '../i18n/i18n'
import { GUITAR_SOUNDS } from './playback'
import { centsBetween, measuredPitch } from './pitch.fixture'
import {
    createDefaultTuner,
    frequencyOf,
    listeningRange,
    noteHeard,
    parseReference,
    pluckOf,
    pluckRate,
    tunerFrom,
    tunerStrings,
    tuningChange,
    tuningGroups,
    weakStrings
} from './tuner'
import type { TunerSettings } from './tuner'

const all = tunings()
const notes = (id: string): string => all.find((t) => t.id === id)!.notes.join(' ')

afterEach(() => setLanguage('en'))

describe('the notes of the strings', () => {
    it('are the equal-tempered notes of the reference A', () => {
        expect(frequencyOf(69, 440)).toBe(440)
        expect(frequencyOf(69, 432)).toBe(432)
        expect(frequencyOf(57, 442)).toBeCloseTo(221, 9)
        expect(frequencyOf(40, 440)).toBeCloseTo(82.4069, 4)
    })
})

describe('the reference A', () => {
    it('reads a number or a text, to a tenth of a hertz, with a point or a comma', () => {
        expect(parseReference(442)).toBe(442)
        expect(parseReference('432')).toBe(432)
        expect(parseReference(' 441,5 ')).toBe(441.5)
        expect(parseReference('440.04')).toBe(440)
        expect(parseReference(400)).toBe(400)
        expect(parseReference(480)).toBe(480)
    })

    it('refuses what is outside 400 to 480 Hz or is no number', () => {
        for (const value of [
            399.9,
            480.1,
            0,
            -440,
            NaN,
            Infinity,
            '',
            ' ',
            'la',
            null,
            true,
            [440]
        ])
            expect(parseReference(value)).toBeNull()
    })
})

describe('the stored tuner settings', () => {
    it('are A 440 and the standard tuning by default', () => {
        expect(createDefaultTuner()).toEqual({
            reference: 440,
            tuning: 'standard',
            precision: 'normal'
        })
    })

    it('keep good values, and replace each bad one by its default', () => {
        const kept: TunerSettings = { reference: 432, tuning: 'drop-d', precision: 'fine' }
        expect(tunerFrom(kept)).toEqual(kept)
        expect(tunerFrom({ ...kept, reference: 1000 })).toEqual({ ...kept, reference: 440 })
        expect(tunerFrom({ ...kept, tuning: 'gone' })).toEqual({ ...kept, tuning: 'standard' })
        const exact = 'exact' as TunerSettings['precision']
        expect(tunerFrom({ ...kept, precision: exact })).toEqual({ ...kept, precision: 'normal' })
    })
})

describe('the strings of a tuning', () => {
    it('go from low to high, each with its number and its note', () => {
        expect(tunerStrings('standard', 'letters', false)).toEqual([
            { string: 6, midi: 40, note: 'E' },
            { string: 5, midi: 45, note: 'A' },
            { string: 4, midi: 50, note: 'D' },
            { string: 3, midi: 55, note: 'G' },
            { string: 2, midi: 59, note: 'B' },
            { string: 1, midi: 64, note: 'E' }
        ])
    })

    it('are mirrored for a left-handed player', () => {
        expect(tunerStrings('bass', 'letters', true).map((s) => s.string)).toEqual([1, 2, 3, 4])
        expect(tunerStrings('bass', 'letters', true)[3]).toEqual({ string: 4, midi: 28, note: 'E' })
    })

    it('follow the note naming, and keep the flats and sharps of the tuning', () => {
        expect(tunerStrings('drop-d', 'solfege', false).map((s) => s.note)).toEqual([
            'Ré',
            'La',
            'Ré',
            'Sol',
            'Si',
            'Mi'
        ])
        expect(tunerStrings('half-step-down', 'letters', false).map((s) => s.note)).toEqual([
            'Eb',
            'Ab',
            'Db',
            'Gb',
            'Bb',
            'Eb'
        ])
    })

    it('are the standard ones for an unknown tuning', () => {
        expect(tunerStrings('gone', 'letters', false)).toEqual(
            tunerStrings('standard', 'letters', false)
        )
    })
})

describe('what the microphone listens for', () => {
    const strings = (id: string) => tunerStrings(id, 'letters', false)

    it('goes from the lowest to the highest open string, on the reference A', () => {
        // The ukulele's fourth string is not its lowest.
        expect(listeningRange(strings('ukulele'), 440)).toEqual({
            lowest: frequencyOf(60, 440),
            highest: 440
        })
        for (const reference of [432, 442])
            expect(listeningRange(strings('ukulele'), reference).highest).toBe(reference)
    })

    it('is less exact under the low E of a bass, and for Fine under the low D of a guitar', () => {
        const weak = (id: string, precision: TunerSettings['precision']) => {
            const { normal, fine } = weakStrings(id, strings(id), precision)
            return [normal, fine].map((list) => list.map((s) => s.string))
        }
        for (const id of ['standard', 'drop-d', 'dadgad', 'whole-step-down', 'ukulele'])
            expect([id, weak(id, 'fine')]).toEqual([id, [[], []]])
        expect(weak('seven-string', 'normal')).toEqual([[], []])
        expect(weak('seven-string', 'fine')).toEqual([[], [7]])
        expect(weak('bass', 'normal')).toEqual([[], []])
        expect(weak('bass', 'fine')).toEqual([[], [4, 3, 2, 1]])
        // The library has no 5-string bass yet: it is marked the day it has one.
        const five = [...strings('bass'), { string: 5, midi: 23, note: 'B' }]
        const { normal } = weakStrings('bass', five, 'normal')
        expect(normal.map((s) => s.string)).toEqual([5])
    })

    it('names a note as the tuning spells its own', () => {
        expect(noteHeard(49, 'standard', 'letters')).toBe('C#')
        expect(noteHeard(49, 'half-step-down', 'letters')).toBe('Db')
        expect(noteHeard(50, 'standard', 'solfege')).toBe('Ré')
    })
})

describe('the list of tunings', () => {
    it('holds every named tuning of the library once, grouped', () => {
        const listed = tuningGroups().flatMap((g) => g.tunings.map((t) => t.id))
        expect(listed.toSorted()).toEqual(all.map((t) => t.id).toSorted())
        expect(tuningGroups()[0]!.tunings[0]).toEqual({ id: 'standard', name: 'Standard' })
        expect(tuningGroups().every((g) => g.label && g.tunings.length)).toBe(true)
    })

    it('is in the language of the plugin', () => {
        setLanguage('fr')
        const names = tuningGroups().flatMap((g) => g.tunings.map((t) => t.name))
        expect(names).toContain('Un ton plus bas')
    })
})

describe('what changes from one tuning to another', () => {
    it('names the strings to move, low string first, in one line', () => {
        expect(tuningChange('standard', 'drop-d', 'letters')).toBe('Low E down to D')
        expect(tuningChange('drop-d', 'standard', 'letters')).toBe('Low D up to E')
        expect(tuningChange('standard', 'dadgad', 'letters')).toBe(
            'Low E down to D, B down to A, high E down to D'
        )
    })

    it('tells strings with the same note apart by their number', () => {
        expect(notes('open-d')).toBe('D2 A2 D3 F#3 A3 D4')
        expect(tuningChange('open-d', 'open-g', 'letters')).toBe(
            'A (string 5) down to G, F# up to G, A (string 2) up to B'
        )
    })

    it('says that a tuning needs other strings when one is an octave or more away', () => {
        const other = 'This tuning needs other strings.'
        expect(notes('nashville')).toBe('E3 A3 D4 G4 B3 E4')
        expect(tuningChange('standard', 'nashville', 'letters')).toBe(other)
        expect(tuningChange('nashville', 'standard', 'letters')).toBe(other)
        expect(tuningChange('ukulele', 'baritone-ukulele', 'letters')).toBe(other)
        expect(tuningChange('baritone-ukulele', 'ukulele', 'letters')).toBe(other)
    })

    it('says nothing when a string is 11 semitones away: the data has no answer', () => {
        expect(notes('open-f-minor')).toBe('F2 C3 F3 Ab3 C4 F4')
        // Nashville's low string is an E3, 11 over that F2.
        expect(tuningChange('nashville', 'open-f-minor', 'letters')).toBeNull()
        expect(tuningChange('open-f-minor', 'nashville', 'letters')).toBeNull()
    })

    it('never says to move a string by more than 5 semitones', () => {
        // 7 semitones: other strings or not, the data can't say.
        expect(tuningChange('a-standard', 'standard', 'letters')).toBeNull()
        expect(tuningChange('standard', 'b-standard', 'letters')).toContain('Low E down to B')
        let lists = 0
        for (const from of all)
            for (const to of all) {
                if (from.instrument !== to.instrument || from.strings !== to.strings) continue
                const line = tuningChange(from.id, to.id, 'letters')
                if (!line?.includes(' to ')) continue
                lists++
                const moves = from.pitches.map((pitch, i) => Math.abs(to.pitches[i]! - pitch))
                expect(Math.max(...moves)).toBeLessThanOrEqual(5)
            }
        expect(lists).toBeGreaterThan(500)
    })

    it('says nothing for the same tuning, or another number of strings', () => {
        expect(tuningChange('standard', 'standard', 'letters')).toBeNull()
        expect(tuningChange('standard', 'bass', 'letters')).toBeNull()
        expect(tuningChange('bass', 'ukulele', 'letters')).toBeNull()
        expect(tuningChange('standard', 'seven-string', 'letters')).toBeNull()
        expect(tuningChange('seven-string', 'standard', 'letters')).toBeNull()
        expect(tuningChange('gone', 'drop-d', 'letters')).toBeNull()
    })

    it('speaks French, in the note naming of the reader', () => {
        setLanguage('fr')
        expect(tuningChange('standard', 'drop-d', 'solfege')).toBe('Mi grave descendu en Ré')
        expect(tuningChange('open-d', 'open-g', 'solfege')).toBe(
            'La (corde 5) descendu en Sol, Fa♯ monté en Sol, La (corde 2) monté en Si'
        )
    })
})

describe('the tone of a string', () => {
    it('is within a tenth of a cent of its note, for every string of every tuning', () => {
        const pitches = [...new Set(all.flatMap((t) => t.pitches))]
        // The same plucks at each run.
        let seed = 49
        const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647
        let worst = 0
        for (const sampleRate of [44100, 48000])
            for (const midi of pitches) {
                const data = pluckedString(midi, sampleRate, 1, random, pluckOf('steel'))
                const heard = (reference: number): number =>
                    measuredPitch(data, sampleRate, frequencyOf(midi, 440)) *
                    pluckRate(midi, sampleRate, reference)
                for (const reference of [400, 432, 440, 480])
                    worst = Math.max(
                        worst,
                        Math.abs(centsBetween(heard(reference), frequencyOf(midi, reference)))
                    )
            }
        expect(worst).toBeLessThan(0.1)
    }, 30_000)

    it('is a plain string for each guitar: an overdriven one plays clean', () => {
        for (const guitar of GUITAR_SOUNDS) expect(pluckOf(guitar).drive ?? 0).toBe(0)
        expect(pluckOf('overdrive')).toEqual(pluckOf('clean'))
        expect(pluckOf('nylon')).not.toEqual(pluckOf('steel'))
    })
})
