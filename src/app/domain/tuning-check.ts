/**
 * What the tuner says of what it hears (#49): which string sounds, how far it is from its note,
 * the word for it, and the strings that are done. Pure: the time is the readings' own.
 */
import { LISTENING } from './listening'
import type { Precision, Reading } from './listening'

const RULES = LISTENING.tuner

export interface CheckedString {
    string: number
    midi: number
}

export type TunerWord = 'low' | 'high' | 'almost' | 'inTune'

export interface Shown {
    /** The string read; null when the pitch is too far from every one: "Which string?". */
    string: number | null
    /** The nearest note to what sounds. */
    midi: number
    /** From the string's note, within the needle's reach; null without a string. */
    cents: number | null
    /** Null until it has settled. */
    word: TunerWord | null
    /** The sound stopped: this is the last value. */
    held: boolean
}

/** How far a pitch is from a string: 1 is the next string on that side, or on the other one. */
function shareOf(pitch: number, midi: number, all: readonly CheckedString[]): number {
    const gaps = all.map((s) => s.midi - midi).filter((gap) => gap !== 0)
    const side = gaps.filter((gap) => gap > 0 === pitch > midi)
    const next = Math.min(...(side.length ? side : gaps).map(Math.abs), 12)
    return Math.abs(pitch - midi) / next
}

export class TuningCheck {
    /** What to show; null when there is nothing to say yet, or any more. */
    shown: Shown | null = null
    /** A sound goes on with no clear note. */
    unclear = false
    readonly tuned = new Set<number>()

    private locked: CheckedString | null = null
    /** The locked string got its tick since the lock: the next pluck frees it. */
    private lockDone = false
    private current: CheckedString | null = null
    /**
     * The string with a tick that rings since the last pluck. Its sound says nothing about another
     * string of the same note: that one needs a pluck of its own.
     */
    private ringing: CheckedString | null = null
    private noteAt = -Infinity
    private readAt = -Infinity
    private unclearSince: number | null = null
    private insideFor = 0
    private outsideFor = 0
    /** How long it is over the limit itself, whatever the slack. */
    private overFor = 0
    private coming: { word: TunerWord; since: number } | null = null
    private spoken = ''
    private speaking: { key: string; since: number } | null = null

    /** `strings` in the order to tune them. */
    constructor(
        private readonly strings: readonly CheckedString[],
        private precision: Precision,
        /** The A above middle C, in hertz. */
        private readonly reference: number
    ) {}

    get lockedString(): number | null {
        return this.locked?.string ?? null
    }

    /** The next string to tune; null when all are done. */
    get next(): number | null {
        return this.strings.find((s) => !this.tuned.has(s.string))?.string ?? null
    }

    /**
     * The string with a tick that has the same note as the next one: their sound is the same, so the
     * next one must be locked to get its own tick. Null when there is none, or it is locked already.
     */
    get twin(): number | null {
        const next = this.strings.find((s) => s.string === this.next)
        if (!next || next === this.locked) return null
        const twin = this.strings.find((s) => s.midi === next.midi && this.tuned.has(s.string))
        return twin?.string ?? null
    }

    /** Keeps to this string until the first pluck after its tick; null lets the tuner find it. */
    lock(string: number | null): void {
        this.locked = this.strings.find((s) => s.string === string) ?? null
        this.lockDone = false
        this.clear()
    }

    /** A finer limit takes the ticks away: they were given for the other one. */
    setPrecision(precision: Precision): void {
        if (precision === this.precision) return
        this.precision = precision
        if (precision === 'fine') {
            this.tuned.clear()
            this.lockDone = false
        }
        this.clear()
    }

    /** Forgets what sounded, not the ticks. */
    clear(): void {
        this.shown = this.current = this.unclearSince = this.coming = this.speaking = null
        this.unclear = false
        this.noteAt = -Infinity
        this.insideFor = this.outsideFor = this.overFor = 0
    }

    read(reading: Reading): void {
        // The clock starts again with another range: what sounded before was another time.
        if (reading.time < this.readAt) this.clear()
        this.readAt = reading.time
        if (reading.state === 'note') this.note(reading)
        else this.silence(reading)
    }

    /**
     * What to speak now: the string and the word, once they stayed, when they are new or the string
     * was plucked again. A tick was held already, so it is spoken at once.
     */
    speak(time: number): Shown | null {
        const { shown } = this
        // Only while it sounds: after that, it is the last value.
        if (!shown || this.noteAt !== this.readAt || (shown.string !== null && !shown.word))
            return null
        const key = [shown.string ?? shown.midi, shown.word].join()
        if (key === this.spoken) {
            this.speaking = null
            return null
        }
        if (this.speaking?.key !== key) this.speaking = { key, since: time }
        if (!this.isHeld && time - this.speaking.since < RULES.settle.spoken) return null
        this.spoken = key
        return shown
    }

    private silence({ state, time }: Reading): void {
        if (state === 'attack') this.restart()
        this.unclearSince = state === 'unclear' ? (this.unclearSince ?? time) : null
        const silent = time - this.noteAt
        if (this.shown && silent > RULES.held.after + RULES.held.keep) {
            this.shown = this.current = this.coming = this.speaking = null
        } else if (this.shown && silent > RULES.held.after && !this.shown.held)
            this.shown = { ...this.shown, held: true }
        this.unclear =
            !this.shown && this.unclearSince !== null && time - this.unclearSince >= RULES.unclear
    }

    /**
     * A new pluck: another string of the same note can sound now, the word is spoken again, and a
     * locked string that is done is freed.
     */
    private restart(): void {
        this.ringing = null
        this.spoken = ''
        this.speaking = null
        if (this.lockDone) this.locked = null
        this.lockDone = false
    }

    private note({ frequency, confidence, time }: Reading): void {
        const pitch = 69 + 12 * Math.log2(frequency / this.reference)
        const before = this.current
        const string = (this.current = this.choose(pitch))
        const passed = time - this.noteAt
        this.noteAt = time
        this.unclear = false
        this.unclearSince = null
        if (string !== before || passed > RULES.gap)
            this.insideFor = this.outsideFor = this.overFor = 0
        const midi = Math.round(pitch)
        if (!string) {
            this.coming = null
            this.shown = { string: null, midi, cents: null, word: null, held: false }
            return
        }
        const off = 100 * (pitch - string.midi)
        this.hold(
            string,
            off,
            string === before && passed <= RULES.gap ? Math.min(passed, 0.05) : 0,
            confidence < LISTENING.confidence
        )
        const last = string === before ? (this.shown?.word ?? null) : null
        this.shown = {
            string: string.string,
            midi,
            cents: Math.max(-RULES.needle, Math.min(RULES.needle, off)),
            word: this.word(off, last, time),
            held: false
        }
    }

    /** The ticks: given after a hold in tune, taken back when the string is clearly out. */
    private hold(one: CheckedString, off: number, passed: number, faint: boolean): void {
        const { string, midi } = one
        const { ringing } = this
        const twins = ringing !== null && ringing !== one && ringing.midi === midi
        const distance = Math.abs(off)
        const limit = RULES.limit[this.precision]
        const inside = distance <= limit
        const sure = !faint ? 1 : distance <= limit - RULES.faint.within ? RULES.faint.share : 0
        this.insideFor = inside && !twins ? this.insideFor + sure * passed : 0
        this.overFor = inside ? 0 : this.overFor + passed
        const out = distance > RULES.out.cents && !twins
        this.outsideFor = out ? this.outsideFor + (faint ? 0 : passed) : 0
        if (this.isHeld) {
            this.tuned.add(string)
            this.lockDone = this.locked !== null
        } else if (this.outsideFor >= RULES.out.seconds - 1e-6) {
            this.tuned.delete(string)
            this.lockDone = false
        }
        if (this.tuned.has(string) && ringing?.midi !== midi) this.ringing = one
    }

    private get isHeld(): boolean {
        return this.insideFor >= RULES.hold - 1e-6
    }

    /** `last` is the word this string has now. */
    private word(off: number, last: TunerWord | null, time: number): TunerWord | null {
        if (this.isHeld) {
            this.coming = null
            return 'inTune'
        }
        const close = (last === 'almost' || last === 'inTune') && this.overFor < RULES.slackFor
        const limit = RULES.limit[this.precision] + (close ? RULES.slack : 0)
        const word =
            Math.abs(off) > limit ? (off < 0 ? 'low' : 'high') : last === 'inTune' ? last : 'almost'
        if (word === last) {
            this.coming = null
            return last
        }
        if (this.coming?.word !== word) this.coming = { word, since: time }
        if (time - this.coming.since < RULES.settle.word) return last
        this.coming = null
        return word
    }

    private choose(pitch: number): CheckedString | null {
        if (this.locked) return this.locked
        const { current, strings } = this
        const share = (s: CheckedString): number => shareOf(pitch, s.midi, strings)
        if (current && share(current) <= RULES.keep) return current
        // More than one: they have the same note. One string must not tick two, so it is the one
        // with a tick, if any.
        const near = strings.filter((s) => share(s) <= RULES.own)
        return near.find((s) => this.tuned.has(s.string)) ?? near[0] ?? null
    }
}
