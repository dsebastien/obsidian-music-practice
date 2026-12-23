/**
 * The tuner (#49): the strings of a tuning, the reference A, what to change from one tuning to
 * another, and the tone each string plays.
 */
import { tunings } from '@dsebastien/music-notation'
import type { Naming, PluckOptions, TuningInfo } from '@dsebastien/music-notation'
import { t } from '../i18n/i18n'
import { PRECISIONS } from './listening'
import type { ListeningRange, Precision } from './listening'
import type { MessageKey } from '../i18n/i18n'
import { libraryLanguage } from '../i18n/library-language'
import { noteShown } from './note-names'
import type { GuitarSound } from './playback'

export interface TunerSettings {
    /** The frequency of the A above middle C, in hertz. */
    reference: number
    /** The tuning last played, by the library's id: `standard`, `drop-d`. */
    tuning: string
    /** How close "in tune" is with the microphone. */
    precision: Precision
}

export const DEFAULT_REFERENCE = 440
export const DEFAULT_TUNING = 'standard'
/** The references offered as buttons. */
export const REFERENCES = [432, 440, 442] as const
/** The lowest and the highest reference, in hertz. */
export const REFERENCE_RANGE = [400, 480] as const

export const createDefaultTuner = (): TunerSettings => ({
    reference: DEFAULT_REFERENCE,
    tuning: DEFAULT_TUNING,
    precision: 'normal'
})

/** A reference as typed or stored, to a tenth of a hertz; null when it isn't one in the range. */
export function parseReference(value: unknown): number | null {
    const text = typeof value === 'string' ? value.trim().replace(',', '.') : value
    if (text === '' || (typeof text !== 'string' && typeof text !== 'number')) return null
    const hertz = Math.round(Number(text) * 10) / 10
    // The value itself is checked too: 399.96 is not 400.
    const inRange = [Number(text), hertz].every(
        (v) => v >= REFERENCE_RANGE[0] && v <= REFERENCE_RANGE[1]
    )
    return inRange ? hertz : null
}

const tuningOf = (id: string): TuningInfo | undefined =>
    tunings({ language: libraryLanguage() }).find((tuning) => tuning.id === id)

/** Stored tuner settings, each bad value replaced by its default. */
export const tunerFrom = (stored: TunerSettings): TunerSettings => ({
    reference: parseReference(stored.reference) ?? DEFAULT_REFERENCE,
    tuning: tuningOf(stored.tuning) ? stored.tuning : DEFAULT_TUNING,
    precision: PRECISIONS.find((precision) => precision === stored.precision) ?? 'normal'
})

/** The frequency of a note, in hertz, in equal temperament on the reference A. */
export const frequencyOf = (midi: number, reference: number): number =>
    reference * Math.pow(2, (midi - 69) / 12)

export interface TunerString {
    /** As players count: 1 is the last string of the tuning (the high E of a guitar). */
    string: number
    midi: number
    /** Its open note, in the reader's naming, without the octave. */
    note: string
}

/** The open notes of a tuning as it writes them (E♭ stays E♭), without their octaves. */
const lettersOf = (tuning: TuningInfo): string[] => tuning.notes.map((n) => n.replace(/-?\d+$/, ''))

/** The strings of a tuning, low to high; high to low for a left-handed player, as on the neck. */
export function tunerStrings(id: string, naming: Naming, leftHanded: boolean): TunerString[] {
    const tuning = tuningOf(id) ?? tuningOf(DEFAULT_TUNING)
    if (!tuning) return []
    const letters = lettersOf(tuning)
    const strings = tuning.pitches.map((midi, i) => ({
        string: tuning.strings - i,
        midi,
        note: noteShown(letters[i] ?? '', naming)
    }))
    return leftHanded ? strings.reverse() : strings
}

/** What the microphone listens for: the lowest and the highest open string. */
export function listeningRange(
    strings: readonly TunerString[],
    reference = DEFAULT_REFERENCE
): ListeningRange {
    const pitches = strings.map((s) => s.midi)
    return {
        lowest: frequencyOf(Math.min(...pitches), reference),
        highest: frequencyOf(Math.max(...pitches), reference)
    }
}

/** Under the low E of a bass, the microphone finds the note, but not surely within 5 cents. */
const LOWEST_EXACT = 28
/** Under the low D of a guitar, it is not surely within 3 cents. */
const LOWEST_FINE = 38

export interface WeakStrings {
    /** Not exact, whatever the precision. */
    normal: TunerString[]
    /** Not exact enough for Fine: every string of a bass, the low ones of a guitar. */
    fine: TunerString[]
    bass: boolean
}

/** The strings read less exactly than the tuner asks for, low to high. */
export function weakStrings(
    id: string,
    strings: readonly TunerString[],
    precision: Precision
): WeakStrings {
    const under = (midi: number): TunerString[] =>
        strings.filter((s) => s.midi < midi).toSorted((a, b) => a.midi - b.midi)
    const bass = tuningOf(id)?.instrument === 'bass'
    return {
        normal: under(LOWEST_EXACT),
        fine: precision === 'fine' ? under(bass ? Infinity : LOWEST_FINE) : [],
        bass
    }
}

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const

/** A note heard, without its octave: spelled with flats in a tuning that has some. */
export function noteHeard(midi: number, id: string, naming: Naming): string {
    const tuning = tuningOf(id)
    const flats = tuning ? lettersOf(tuning).some((letter) => /[b♭]$/.test(letter)) : false
    return noteShown((flats ? FLATS : SHARPS)[((midi % 12) + 12) % 12]!, naming)
}

export interface TuningGroup {
    label: string
    tunings: { id: string; name: string }[]
}

/** The groups of the list, in order: the guitar's families, then the other instruments. */
const GROUPS: readonly (readonly [MessageKey, (tuning: TuningInfo) => boolean])[] = [
    ...(
        [
            ['tuner.group.standard', 'standard'],
            ['tuner.group.lowered', 'lowered'],
            ['tuner.group.drop', 'drop'],
            ['tuner.group.open', 'open'],
            ['tuner.group.modal', 'modal'],
            ['tuner.group.regular', 'regular'],
            ['tuner.group.rest', 'other']
        ] as const
    ).map(
        ([key, family]) =>
            [
                key,
                (tuning: TuningInfo) => tuning.instrument === 'guitar' && tuning.family === family
            ] as const
    ),
    ['tuner.group.bass', (tuning) => tuning.instrument === 'bass'],
    ['tuner.group.ukulele', (tuning) => tuning.instrument === 'ukulele']
]

/** Every named tuning of the library, grouped for a list, in the plugin's language. */
export function tuningGroups(): TuningGroup[] {
    const all = tunings({ language: libraryLanguage() })
    return GROUPS.map(([key, holds]) => ({
        label: t(key),
        tunings: all.filter(holds).map(({ id, name }) => ({ id, name }))
    })).filter((group) => group.tunings.length > 0)
}

/** How a player names string `i`: "A", "low E", "high E", or "D (string 4)" when that is not enough. */
function stringName(tuning: TuningInfo, i: number, naming: Naming): string {
    const letters = lettersOf(tuning)
    const letter = letters[i] ?? ''
    const note = noteShown(letter, naming)
    if (letters.filter((l) => l === letter).length < 2) return note
    if (i === 0 && tuning.pitches[i] === Math.min(...tuning.pitches))
        return t('tuner.string.low', { note })
    if (i === letters.length - 1 && tuning.pitches[i] === Math.max(...tuning.pitches))
        return t('tuner.string.high', { note })
    return t('tuner.string.numbered', { note, string: tuning.strings - i })
}

/** The most a string is asked to move, in semitones: tightened further, it may break. */
const FARTHEST = 5
/** From this far on, in semitones, no string goes from one note to the other: it takes another. */
const ANOTHER_STRING = 12

/**
 * What to change to go from one tuning to another, in one line, low string first: "Low E down
 * to D". Null when nothing changes, or when the two don't have the same strings to compare
 * (another instrument, another number of strings). When a string would move too far, no list:
 * an octave or more is a tuning for other strings, and in between the data can't say.
 */
export function tuningChange(fromId: string, toId: string, naming: Naming): string | null {
    const from = tuningOf(fromId)
    const to = tuningOf(toId)
    if (!from || !to || from.instrument !== to.instrument || from.strings !== to.strings)
        return null
    const farthest = Math.max(...from.pitches.map((p, i) => Math.abs((to.pitches[i] ?? p) - p)))
    if (farthest >= ANOTHER_STRING) return t('tuner.change.otherStrings')
    if (farthest > FARTHEST) return null
    const letters = lettersOf(to)
    const moves = from.pitches.flatMap((before, i) => {
        const by = (to.pitches[i] ?? before) - before
        if (by === 0) return []
        const string = stringName(from, i, naming)
        const note = noteShown(letters[i] ?? '', naming)
        return [t(by > 0 ? 'tuner.change.up' : 'tuner.change.down', { string, note })]
    })
    if (!moves.length) return null
    const line = moves.join(', ')
    return line.charAt(0).toUpperCase() + line.slice(1)
}

/**
 * How the tuner plucks each guitar: near the middle of what the light synthesizer does for it,
 * but ringing longer. An overdriven guitar plays clean here: the drive hides the slow beats
 * between two notes, which is what the ear tunes by.
 */
const CLEAN: PluckOptions = { brightness: 0.85, pick: 0.14, damping: 0.35 }
const PLUCKS: Readonly<Record<GuitarSound, PluckOptions>> = {
    steel: { brightness: 0.75, pick: 0.14, damping: 0.5 },
    nylon: { brightness: 0.15, pick: 0.27, damping: 1 },
    clean: CLEAN,
    overdrive: CLEAN
}
export const pluckOf = (guitar: GuitarSound): PluckOptions => PLUCKS[guitar]

/**
 * How fast to play the library's plucked string (`pluckedString`) so that it sounds at the exact
 * note of the reference A. The string is a loop of a whole number of samples, shortened by half a
 * sample by the average it takes at each turn: up to 13 cents from its note. That error is known,
 * so it is corrected here. `tuner.spec.ts` measures the result for every string.
 */
export function pluckRate(midi: number, sampleRate: number, reference: number): number {
    const period = Math.max(2, Math.round(sampleRate / frequencyOf(midi, DEFAULT_REFERENCE)))
    return (frequencyOf(midi, reference) * (period - 0.5)) / sampleRate
}
