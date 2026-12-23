/**
 * What the plugin hears through the microphone (#153), and every number that decides it.
 *
 * The levels, the attack and the hold come from computed and sampled strings: no recording of a
 * real instrument has checked them yet. They are all here, so that they can be corrected in one
 * place.
 */

/**
 * `quiet`: no string sounds. `attack`: a string was just plucked, or the pitch jumped: too early
 * to say. `unclear`: a sound, but no clear pitch. `note`: `frequency` is what sounds.
 */
export type ListeningState = 'quiet' | 'attack' | 'unclear' | 'note'

/** One reading. It names no note and gives no cents: whoever asked decides what it means. */
export interface Reading {
    /** Seconds of sound since the listening started. */
    time: number
    /** In hertz, smoothed; 0 unless the state is `note`. */
    frequency: number
    /**
     * 0 to 1: how well the sound repeats at that frequency. A note under `LISTENING.confidence` is
     * a faint one: a string that dies away in the noise.
     */
    confidence: number
    /** In dB under full scale, after the filters. */
    level: number
    state: ListeningState
}

/** The lowest and the highest note to listen for, in hertz. */
export interface ListeningRange {
    lowest: number
    highest: number
}

export const LISTENING = {
    /** Readings a second. */
    rate: 50,
    /** The window, in periods of the lowest note; never under `shortest` seconds. */
    window: { periods: 6, shortest: 0.06 },
    /** How far outside the range a pitch is still searched, in semitones. */
    reach: 5,
    /** The filters before the detector: a share of the lowest pitch searched, and hertz. */
    filter: { highPass: 0.8, lowPass: 1500 },
    /** The least confidence of a note. Noise stays under it. */
    confidence: 0.8,
    /**
     * A string that dies away in noise is followed further: at a lower `confidence`, for a pitch
     * within `cents` of the one that sounds, and down to `stay` dB over the room. Not in a room
     * that has a pitch over that confidence itself: a hum, or voices.
     */
    faint: { confidence: 0.6, cents: 35, stay: 3 },
    /** The first peak over this share of the best one counts; a lower share when none is clear. */
    peak: { clear: 0.93, share: 0.9, unclearShare: 0.85 },
    /**
     * The gate, in dB. It opens on a pluck, or `open` over the level of the room; it stays open
     * down to `stay` over the room, never under `lowest`; it closes after `forget` seconds.
     */
    gate: { lowest: -65, stay: 6, open: 12, forget: 0.25 },
    /**
     * A hum keeps its level, a string dies away. A sound that opened the gate without a pluck is
     * the room after `room` seconds within `decibels` (the mean of each `part`, in seconds). One
     * that opened it with a pluck needs `plucked` seconds: a hum can start as bright as a pluck, or
     * under a string. A clear pitch at the very start is it after `start` seconds: until then, it
     * can be a string that rang already.
     */
    steady: { decibels: 0.5, part: 0.2, room: 2, plucked: 4, start: 0.4 },
    /**
     * A pluck: the sound over `above` hertz, in blocks of `block` seconds, is `ratio` times the
     * loudest of the last `blocks`, and `least` at least (of full scale). Two are `apart` seconds.
     */
    pluck: { above: 1500, block: 0.01, blocks: 5, ratio: 2, least: 0.0003, apart: 0.12 },
    /** Seconds after a pluck that count for nothing: a string starts sharp. */
    attack: 0.1,
    /** A pitch that moves by more `cents` without a pluck must stay for `wait` seconds. */
    jump: { cents: 70, wait: 0.5 },
    /** The median of the last readings (from `least` on), then a share of the way to it. */
    smoothing: { median: 5, least: 3, factor: 0.3 },
    /**
     * Seconds without listening after a reference tone stops: its fade, then the way through the
     * loudspeaker, the room and the microphone.
     */
    afterTone: 0.3,
    /** What the tuner makes of the readings: cents, seconds, and shares of a distance. */
    tuner: {
        /** In tune: this close, in cents, for `hold` seconds. */
        limit: { normal: 5, fine: 3 },
        hold: 0.8,
        /**
         * A faint note takes more time to be sure of: it counts for this `share` of its time, and
         * only `within` cents inside the limit. Between, the hold waits.
         */
        faint: { share: 0.5, within: 2 },
        /**
         * Once close, the word stays until the string is this much further out, in cents, or over
         * the limit itself for `slackFor` seconds: then only a turn of the peg helps.
         */
        slack: 1.5,
        slackFor: 0.8,
        /** A string is out of tune again over `cents` for `seconds`: longer than an attack. */
        out: { cents: 10, seconds: 0.5 },
        /**
         * A pitch belongs to the nearest string up to this share of the way to the next one. Once
         * it does, it stays up to `keep`.
         */
        own: 0.35,
        keep: 0.4,
        /** The needle ends here, in cents. */
        needle: 50,
        /** A word shows once it is right for `word` seconds, and is spoken after `spoken`. */
        settle: { word: 0.2, spoken: 1 },
        /** A silence up to `gap` does not break the hold. */
        gap: 0.25,
        /** The last value turns grey after `after` seconds without a note, and goes `keep` later. */
        held: { after: 0.2, keep: 1 },
        /** Seconds of sound with no clear note before the window says so. */
        unclear: 0.5
    }
} as const

export const PRECISIONS = ['normal', 'fine'] as const
/** How close "in tune" is. */
export type Precision = (typeof PRECISIONS)[number]
