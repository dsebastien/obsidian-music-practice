/** Metronome timing and the speed trainer, without audio (#39). */
import { t, tn } from '../i18n/i18n'

export const MIN_BPM = 20
export const MAX_BPM = 300

/** Clicks per beat: none, 8ths, triplets, 16ths. */
export type Subdivision = 1 | 2 | 3 | 4

/** `count`: a count-in click, before the first bar (#77). */
export type TickKind = 'accent' | 'beat' | 'sub' | 'count'

export const TICK_KINDS: readonly TickKind[] = ['accent', 'beat', 'sub', 'count']

/**
 * `kind` when the plugin knows it, else a plain beat: a later library may hand a kind of click
 * the plugin has no sound for.
 */
export const knownTickKind = (kind: string): TickKind =>
    TICK_KINDS.find((known) => known === kind) ?? 'beat'

/** Count-in bars: none to 4 (#77). */
export const MAX_COUNT_IN_BARS = 4

/** The click's sounds (#161), all made by synthesis; `beep` is the sound of the first versions. */
export const CLICK_SOUNDS = [
    'beep',
    'woodBlock',
    'rimClick',
    'cowbell',
    'hiHat',
    'softTick',
    'lowDrum'
] as const
export type ClickSound = (typeof CLICK_SOUNDS)[number]

export const isClickSound = (value: unknown): value is ClickSound =>
    typeof value === 'string' && (CLICK_SOUNDS as readonly string[]).includes(value)

/** A sound's name in the user's language (the stored value stays English). */
export const clickSoundName = (sound: ClickSound): string => t(`metronome.sound.${sound}`)

/** What a beat of the accent pattern plays (#161): an accent, a normal beat, or nothing. */
export type BeatMark = 'accent' | 'beat' | 'silent'
export const BEAT_MARKS: readonly BeatMark[] = ['accent', 'beat', 'silent']

/** Bars to play, then bars of silence, in the silent bars exercise: 1 to 16 each (#161). */
export const MAX_GAP_BARS = 16

/** The beat's level, as a share of the volume; the accent and subdivisions have their own (#161). */
export const BEAT_LEVEL = 0.7
const COUNT_LEVEL = 0.8

export interface MetronomeSettings {
    beatsPerBar: number
    subdivision: Subdivision
    /** 0 to 1. */
    volume: number
    /** Speed trainer: BPM added every `trainerBars` bars. */
    trainerStep: number
    trainerBars: number
    /** Bars of beat clicks before the first bar, 0 for none (#77). */
    countInBars: number
    /** A visual flash on each beat, beat one in another color, for noisy rooms (#77). */
    flash: boolean
    /** The click's sound (#161), everywhere the plugin clicks. */
    sound: ClickSound
    /** The accent's level, 0 to 1, as a share of the volume (#161). */
    accentVolume: number
    /** The subdivisions' level, 0 to 1, as a share of the volume (#161). */
    subVolume: number
    /**
     * Accent patterns by beats per bar ("7" → 7 marks), only those that differ from the usual one
     * (an accent, then beats) (#161).
     */
    accents: Record<string, BeatMark[]>
    /** The silent bars exercise: `playBars` bars of clicks, then `muteBars` of silence (#161). */
    silentBars: boolean
    playBars: number
    muteBars: number
}

export const createDefaultMetronomeSettings = (): MetronomeSettings => ({
    beatsPerBar: 4,
    subdivision: 1,
    volume: 0.7,
    trainerStep: 2,
    trainerBars: 4,
    countInBars: 1,
    flash: false,
    sound: 'beep',
    accentVolume: 1,
    subVolume: 0.35,
    accents: {},
    silentBars: false,
    playBars: 3,
    muteBars: 1
})

/** How loud a click is (0 to 1): the volume times the share of its kind (#161). */
export function clickLevel(
    settings: Pick<MetronomeSettings, 'volume' | 'accentVolume' | 'subVolume'>,
    kind: TickKind
): number {
    const share =
        kind === 'accent'
            ? settings.accentVolume
            : kind === 'sub'
              ? settings.subVolume
              : kind === 'count'
                ? COUNT_LEVEL
                : BEAT_LEVEL
    return settings.volume * share
}

/** The usual pattern: an accent on beat one, then beats. */
export const defaultAccents = (beats: number): BeatMark[] =>
    Array.from({ length: Math.max(1, beats) }, (_, n) => (n === 0 ? 'accent' : 'beat'))

/** The accent pattern of a bar of `beats` beats: the one kept for that count, else the usual one. */
export function accentsFor(patterns: Record<string, BeatMark[]>, beats: number): BeatMark[] {
    const kept = patterns[String(beats)]
    return kept && kept.length === beats ? [...kept] : defaultAccents(beats)
}

/** A click on a beat: accent, then normal, then silent, then accent again. */
export const nextMark = (mark: BeatMark): BeatMark =>
    mark === 'accent' ? 'beat' : mark === 'beat' ? 'silent' : 'accent'

/**
 * The patterns with beat `index` of a `beats`-beat bar set to `mark`; a pattern back to the usual
 * one is dropped, so data.json only holds the patterns someone changed.
 */
export function withMark(
    patterns: Record<string, BeatMark[]>,
    beats: number,
    index: number,
    mark: BeatMark
): Record<string, BeatMark[]> {
    const pattern = accentsFor(patterns, beats)
    if (index < 0 || index >= beats) return { ...patterns }
    pattern[index] = mark
    const out = { ...patterns }
    const usual = defaultAccents(beats)
    if (pattern.every((m, n) => m === usual[n])) delete out[String(beats)]
    else out[String(beats)] = pattern
    return out
}

/**
 * Accent patterns read from data.json: keys 2 to 12, each a list of that many marks; anything else
 * is dropped (#161).
 */
export function accentsFrom(value: unknown): Record<string, BeatMark[]> {
    const out: Record<string, BeatMark[]> = {}
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return out
    for (const [key, marks] of Object.entries(value as Record<string, unknown>)) {
        const beats = Number(key)
        if (!Number.isInteger(beats) || beats < 2 || beats > 12 || String(beats) !== key) continue
        if (!Array.isArray(marks) || marks.length !== beats) continue
        if (!marks.every((m): m is BeatMark => BEAT_MARKS.includes(m as BeatMark))) continue
        out[key] = [...marks]
    }
    return out
}

/**
 * What a click sounds as (#161): a subdivision stays one; a beat takes its mark in the pattern
 * (null: silent). `kind` is the click's place (`tickKind`), `beat` its beat in the bar.
 */
export function markedKind(
    kind: TickKind,
    beat: number,
    pattern: readonly BeatMark[]
): TickKind | null {
    if (kind === 'sub' || kind === 'count') return kind
    const mark = pattern[beat] ?? (beat === 0 ? 'accent' : 'beat')
    return mark === 'silent' ? null : mark
}

/** How the beat display lights a beat (#161): `count` for a count-in beat. */
export type BeatLight = BeatMark | 'count'

/**
 * How the beat display (its dot and the flash) shows beat `beat` (#161): as its mark in the
 * pattern, the way it sounds, so a silent or normal beat one is never shown as an accent; every
 * count-in beat as the count-in.
 */
export function beatLight(pattern: readonly BeatMark[], beat: number, countIn: boolean): BeatLight {
    if (countIn) return 'count'
    return pattern[beat] ?? (beat === 0 ? 'accent' : 'beat')
}

/** A beat button's name: "Beat 2: normal" (#161), also said when its mark changes. */
export const beatMarkLabel = (mark: BeatMark, index: number): string =>
    t(`metronome.beat.${mark}`, { beat: index + 1 })

/**
 * Whether bar `bar` (from 0, the first bar after the count-in) is silent in the silent bars
 * exercise: `play` bars of clicks, then `mute` bars of silence, again and again (#161).
 */
export function isSilentBar(
    settings: Pick<MetronomeSettings, 'silentBars' | 'playBars' | 'muteBars'>,
    bar: number
): boolean {
    if (!settings.silentBars || bar < 0) return false
    const play = Math.max(1, Math.floor(settings.playBars))
    const mute = Math.max(1, Math.floor(settings.muteBars))
    return bar % (play + mute) >= play
}

export const clampBpm = (bpm: number): number =>
    Math.round(Math.min(MAX_BPM, Math.max(MIN_BPM, Number.isFinite(bpm) ? bpm : MIN_BPM)))

/** Seconds between two clicks. */
export const tickSeconds = (bpm: number, subdivision: Subdivision): number =>
    60 / clampBpm(bpm) / subdivision

/** The n-th click of a run (from 0): the first of a bar is accented, then beats, then the rest. */
export function tickKind(tick: number, beatsPerBar: number, subdivision: Subdivision): TickKind {
    const inBar = tick % (beatsPerBar * subdivision)
    if (inBar === 0) return 'accent'
    return inBar % subdivision === 0 ? 'beat' : 'sub'
}

/** The beat (from 0) a click falls on, for the beat display. */
export const beatOf = (tick: number, beatsPerBar: number, subdivision: Subdivision): number =>
    Math.floor((tick % (beatsPerBar * subdivision)) / subdivision)

/** Where a run of the metronome is: what its next click depends on, besides the settings (#169). */
export interface Place {
    /** Clicks since the start, or since other beats or clicks started a new bar. */
    tick: number
    /** The bar now (from 0, the first bar after the count-in), for silent bars; -1 before it. */
    bar: number
    /** Full bars played since the speed trainer started from its tempo. */
    bars: number
    /** Count-in clicks before the first bar: all of them, and those left. */
    countIn: number
    countInLeft: number
    bpm: number
    /** The meter of the last click; 0 before the first bar. */
    beatsPerBar: number
    subdivision: number
}

/** What the click at a place is, and the place after it (#169). */
export interface Step {
    /** Null when nothing sounds: a silent beat or a silent bar. */
    kind: TickKind | null
    beat: number
    /** A beat, not a subdivision. */
    onBeat: boolean
    countIn: boolean
    silent: boolean
    bpm: number
    /** Seconds to the next click. */
    seconds: number
    next: Place
}

/** What a run follows besides its place: the settings, the meter and the speed trainer now. */
export interface RunSettings {
    settings: Pick<MetronomeSettings, 'accents' | 'silentBars' | 'playBars' | 'muteBars'>
    beatsPerBar: number
    subdivision: Subdivision
    trainer: Trainer | null
    /** Manual steps of the trainer. */
    taps: number
}

/** The first click of a run, `countIn` count-in clicks before the first bar. */
export const firstPlace = (bpm: number, countIn: number): Place => ({
    tick: 0,
    bar: -1,
    bars: 0,
    countIn,
    countInLeft: countIn,
    bpm,
    beatsPerBar: 0,
    subdivision: 0
})

/** The click at `place`, with the settings as they are now. */
export function stepFrom(place: Place, run: RunSettings): Step {
    const { settings, beatsPerBar, subdivision, trainer, taps } = run
    // The count-in: one click a beat, then the first bar starts (#77).
    if (place.countInLeft > 0) {
        const beat = (place.countIn - place.countInLeft) % beatsPerBar
        return {
            kind: beat === 0 ? 'count' : 'beat',
            beat,
            onBeat: true,
            countIn: true,
            silent: false,
            bpm: place.bpm,
            seconds: tickSeconds(place.bpm, 1),
            next: { ...place, countInLeft: place.countInLeft - 1 }
        }
    }
    // Beats per bar or clicks changed while playing: start a new bar, so accents stay on beat one.
    const same = beatsPerBar === place.beatsPerBar && subdivision === place.subdivision
    const tick = same ? place.tick : 0
    const kind = tickKind(tick, beatsPerBar, subdivision)
    const newBar = kind === 'accent'
    const played = newBar && tick > 0
    const bar = place.bar + (newBar ? 1 : 0)
    const bars = place.bars + (played ? 1 : 0)
    const bpm = played && trainer ? trainerBpm(trainer, bars, taps) : place.bpm
    const beat = beatOf(tick, beatsPerBar, subdivision)
    const silent = isSilentBar(settings, bar)
    return {
        kind: silent ? null : markedKind(kind, beat, accentsFor(settings.accents, beatsPerBar)),
        beat,
        onBeat: kind !== 'sub',
        countIn: false,
        silent,
        bpm,
        seconds: tickSeconds(bpm, subdivision),
        next: { ...place, tick: tick + 1, bar, bars, bpm, beatsPerBar, subdivision }
    }
}

export interface Trainer {
    /** The BPM the trainer started from. */
    start: number
    step: number
    everyBars: number
    /** Stops there; null for no limit. */
    target: number | null
}

/** The trainer's BPM after `bars` full bars (and `taps` manual steps), never past its target. */
export function trainerBpm(trainer: Trainer, bars: number, taps = 0): number {
    const steps = Math.floor(bars / Math.max(1, trainer.everyBars)) + taps
    const bpm = trainer.start + steps * trainer.step
    // A target at or below the start isn't a ceiling: the trainer never slows down.
    const cap = trainer.target !== null && trainer.target > trainer.start ? trainer.target : null
    return clampBpm(cap !== null ? Math.min(cap, bpm) : bpm)
}

/** Tap tempo: the BPM of the last taps (epoch ms), from their average gap; null with too few. */
export function bpmFromTaps(taps: readonly number[]): number | null {
    // Taps before a pause longer than 2 s belong to an earlier tempo.
    let from = 0
    for (let i = 1; i < taps.length; i++) if (taps[i]! - taps[i - 1]! > 2000) from = i
    const recent = taps.slice(from).slice(-5)
    if (recent.length < 2) return null
    const gaps = recent.slice(1).map((t, i) => t - recent[i]!)
    // A pause longer than 2 s starts over.
    if (gaps.some((g) => g <= 0 || g > 2000)) return null
    const average = gaps.reduce((a, b) => a + b, 0) / gaps.length
    return clampBpm(60_000 / average)
}

/** Beats per bar and clicks per beat. */
export interface Meter {
    beatsPerBar: number
    /** Clicks per beat the meter needs (triplets for 6/8); null keeps the metronome's own. */
    subdivision: Subdivision | null
}

/**
 * A note's time signature as the metronome counts it (#77): "3/4" is 3 beats; compound meters
 * ("6/8", "9/8", "12/8", "6/16") count dotted beats of three clicks, as the strum blocks do
 * (6/8 is 2 beats of triplets); "C" is 4/4 and "¢" 2/2. Null when it isn't a time signature the
 * metronome can count (2 to 12 beats a bar), so the metronome keeps its own.
 */
export function meterOf(value: unknown): Meter | null {
    if (typeof value !== 'string' && typeof value !== 'number') return null
    const text = String(value).trim()
    if (text === 'C') return { beatsPerBar: 4, subdivision: null }
    if (text === '¢' || text === 'C|') return { beatsPerBar: 2, subdivision: null }
    const m = /^(\d{1,2})\s*\/\s*(\d{1,2})$/.exec(text)
    if (!m) return null
    const beats = Number(m[1])
    const unit = Number(m[2])
    if (![1, 2, 4, 8, 16].includes(unit)) return null
    if (unit >= 8 && beats > 3 && beats % 3 === 0) {
        const dotted = beats / 3
        return dotted >= 2 && dotted <= 12 ? { beatsPerBar: dotted, subdivision: 3 } : null
    }
    return beats >= 2 && beats <= 12 ? { beatsPerBar: beats, subdivision: null } : null
}

/** How a meter reads in the metronome ("6/8 (2 beats)", "3/4"). */
export function meterLabel(text: string, meter: Meter): string {
    const clean = text.trim()
    return meter.subdivision === 3
        ? tn('metronome.meterBeats', meter.beatsPerBar, { label: clean })
        : clean
}

/** Count-in clicks before the first bar: one per beat, so the subdivision doesn't change them. */
export const countInBeats = (countInBars: number, beatsPerBar: number): number =>
    Math.max(0, Math.min(MAX_COUNT_IN_BARS, Math.floor(countInBars))) * beatsPerBar

/** The drill's count-in: 3, 2, 1 seconds when the metronome counts in, else none (#77). */
export const drillCountIn = (countInBars: number): number => (countInBars > 0 ? 3 : 0)
