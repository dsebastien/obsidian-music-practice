import type { Naming } from '@dsebastien/music-notation'
import { LISTENING, PRECISIONS } from '../domain/listening'
import type { ListeningRange, Precision, Reading } from '../domain/listening'
import { listeningRange, noteHeard, tunerStrings, weakStrings } from '../domain/tuner'
import type { TunerString } from '../domain/tuner'
import { TuningCheck } from '../domain/tuning-check'
import type { Shown, TunerWord } from '../domain/tuning-check'
import { t } from '../i18n/i18n'
import type { MessageKey } from '../i18n/i18n'
import type {
    Microphone,
    MicrophoneEvents,
    MicrophoneProblem,
    MicrophoneState
} from '../services/microphone'

export type TunerMicrophone = Pick<
    Microphone,
    'open' | 'close' | 'setRange' | 'pause' | 'unpause' | 'resume'
>

export interface TunerListeningDeps {
    microphone: (win: Window, events: MicrophoneEvents) => TunerMicrophone
    naming: () => Naming
    /** The tuning shown. */
    tuning: () => string
    /** The reference A, in hertz. */
    reference: () => number
    /** The precision at the start; later ones come through `changePrecision`. */
    precision: Precision
    savePrecision: (precision: Precision) => void
    /** Plays this string, or stops the one that plays. */
    hear: (string: TunerString) => void
    /** The microphone started or stopped listening. */
    switched: (listening: boolean) => void
    /** A string is in tune: the instrument has this tuning now. */
    tuned: () => void
    /** The marks of the strings changed: which are done, which sounds, which is kept to. */
    marked: () => void
}

/** The mark of a string in the row of strings. */
export interface StringMark {
    tuned: boolean
    heard: boolean
    locked: boolean
}

const PROBLEMS: Readonly<Record<MicrophoneProblem, MessageKey>> = {
    refused: 'tuner.mic.refused',
    noDevice: 'tuner.mic.noDevice',
    inUse: 'tuner.mic.inUse',
    notLoaded: 'tuner.mic.notLoaded',
    unavailable: 'tuner.mic.unavailable',
    gone: 'tuner.mic.gone',
    suspended: 'tuner.mic.suspended'
}

/** Each word with its shape (the needle's side, a dot, a tick) and what to do. */
const WORDS: Readonly<
    Record<TunerWord, { word: MessageKey; shape: string; cls: string; advice: MessageKey | null }>
> = {
    low: { word: 'tuner.word.low', shape: '◄', cls: 'is-low', advice: 'tuner.word.low.do' },
    high: { word: 'tuner.word.high', shape: '►', cls: 'is-high', advice: 'tuner.word.high.do' },
    almost: {
        word: 'tuner.word.almost',
        shape: '●',
        cls: 'is-almost',
        advice: 'tuner.word.almost.do'
    },
    inTune: { word: 'tuner.word.inTune', shape: '✓', cls: 'is-in-tune', advice: null }
}

/** What is on the page while the tuner listens. */
interface Display {
    root: HTMLElement
    title: HTMLElement
    heard: HTMLElement
    needle: HTMLElement
    shape: HTMLElement
    word: HTMLElement
    advice: HTMLElement
    next: HTMLElement
    hear: HTMLButtonElement
    notes: HTMLElement
    /** Shows which precision is on: its button, and the zone of the scale. */
    showPrecision: () => void
}

/**
 * The microphone in the tuner's window (#49): its button, the needle and its word, what is next.
 * It draws at most once a frame, and only when something changed, so a hidden or a quiet window
 * costs nothing. What a screen reader hears has its own, slower, line.
 */
export class TunerListening {
    private readonly microphone: TunerMicrophone
    private readonly win: Window
    private readonly button: HTMLButtonElement
    private readonly status: HTMLElement
    private readonly resumeEl: HTMLElement
    private readonly displayEl: HTMLElement
    private readonly spoken: HTMLElement
    private display: Display | null = null
    private state: MicrophoneState = 'off'
    private strings: TunerString[] = []
    private precision: Precision
    private check: TuningCheck
    private playing: number | null = null
    private frame: number | null = null
    /** What was drawn last. */
    private drawn = ''

    constructor(
        parent: HTMLElement,
        private readonly deps: TunerListeningDeps
    ) {
        this.win = parent.win
        this.precision = deps.precision
        const root = parent.createDiv({
            cls: 'mp-tuner-listen',
            attr: { 'role': 'group', 'aria-label': t('tuner.mic') }
        })
        this.button = root.createEl('button', { cls: 'mp-tuner-mic', attr: { type: 'button' } })
        this.button.addEventListener('click', () => this.toggle())
        this.status = root.createDiv({ cls: 'mp-tuner-status', attr: { role: 'status' } })
        this.resumeEl = root.createDiv({ cls: 'mp-tuner-choices' })
        this.displayEl = root.createDiv({ cls: 'mp-tuner-display' })
        root.createEl('p', { cls: 'mp-tuner-hint', text: t('tuner.mic.private') })
        this.spoken = root.createDiv({ cls: 'mp-sr-only', attr: { role: 'status' } })
        this.microphone = deps.microphone(this.win, {
            state: (state, problem) => this.show(state, problem),
            readings: (readings) => this.read(readings)
        })
        this.check = this.newCheck()
        this.nameButton()
    }

    get listening(): boolean {
        return this.state === 'listening'
    }

    destroy(): void {
        this.microphone.close()
        if (this.frame !== null) this.win.cancelAnimationFrame(this.frame)
        this.frame = this.display = null
    }

    markOf({ string }: TunerString): StringMark {
        const { check, listening } = this
        return {
            tuned: listening && check.tuned.has(string),
            heard: listening && check.shown?.string === string,
            locked: listening && check.lockedString === string
        }
    }

    /** Keeps to this string, or lets the tuner find it again. */
    toggleLock(string: number): void {
        this.check.lock(this.check.lockedString === string ? null : string)
        this.queue()
    }

    /** Another tuning is shown: its strings, and no tick. */
    changeTuning(): void {
        this.startAgain()
        this.renderNotes()
    }

    /** Another reference A: the ticks were given for the one before. A string kept to stays so. */
    changeReference(): void {
        const kept = this.check.lockedString
        this.startAgain()
        this.check.lock(kept)
    }

    /** Normal or Fine, from its button or from a sync. */
    changePrecision(precision: Precision): void {
        if (precision === this.precision) return
        this.precision = precision
        this.check.setPrecision(precision)
        this.display?.showPrecision()
        this.renderNotes()
        this.queue()
    }

    private startAgain(): void {
        this.check = this.newCheck()
        this.microphone.setRange(this.range)
        this.queue()
    }

    private get range(): ListeningRange {
        return listeningRange(this.strings, this.deps.reference())
    }

    /** The tone of a string plays, or none: the microphone must not take it for the instrument. */
    setPlaying(string: number | null): void {
        this.playing = string
        if (string === null) this.microphone.unpause()
        else this.microphone.pause()
        this.check.clear()
        this.queue()
    }

    private newCheck(): TuningCheck {
        // The thickest string first, whatever the hand.
        this.strings = tunerStrings(this.deps.tuning(), this.deps.naming(), false)
        return new TuningCheck(this.strings, this.precision, this.deps.reference())
    }

    private toggle(): void {
        if (this.state === 'off') void this.microphone.open(this.range)
        else this.microphone.close()
    }

    private nameButton(): void {
        this.button.setText(t(this.state === 'off' ? 'tuner.mic.turnOn' : 'tuner.mic.turnOff'))
    }

    private show(state: MicrophoneState, problem: MicrophoneProblem | null): void {
        const was = this.listening
        this.state = state
        this.nameButton()
        this.status.setText(
            problem ? t(PROBLEMS[problem]) : state === 'asking' ? t('tuner.mic.asking') : ''
        )
        this.saveFocus(this.resumeEl)
        this.resumeEl.empty()
        if (problem && this.listening) {
            this.check.clear()
            this.queue()
        }
        if (problem === 'suspended') {
            const resume = this.resumeEl.createEl('button', {
                text: t('tuner.mic.resume'),
                attr: { type: 'button' }
            })
            resume.addEventListener('click', () => this.microphone.resume())
        }
        if (this.listening === was) return
        this.check = this.newCheck()
        this.spoken.setText('')
        this.saveFocus(this.displayEl)
        this.displayEl.empty()
        this.display = this.listening ? this.render(this.displayEl) : null
        this.drawn = ''
        this.deps.switched(this.listening)
        this.renderNotes()
        this.draw()
    }

    /** The controls in here go away: the focus must not go with them. */
    private saveFocus(el: HTMLElement): void {
        if (el.contains(this.win.document.activeElement)) this.button.focus()
    }

    private read(readings: Reading[]): void {
        if (!this.listening || this.playing !== null) return
        const done = this.check.tuned.size
        for (const reading of readings) {
            this.check.read(reading)
            // A new pluck. The line must be empty first, or the same words are no news.
            if (reading.state === 'attack') this.spoken.setText('')
            const shown = this.check.speak(reading.time)
            if (shown) this.spoken.setText(this.sentence(shown))
        }
        if (this.check.tuned.size > done) this.deps.tuned()
        if (this.viewKey() !== this.drawn) this.queue()
    }

    /** All that a drawing depends on, the needle to half a cent. */
    private viewKey(): string {
        const { shown, unclear, tuned, lockedString } = this.check
        const cents = shown?.cents
        return JSON.stringify([
            shown && { ...shown, cents: typeof cents === 'number' ? Math.round(cents * 2) : null },
            unclear,
            [...tuned],
            lockedString,
            this.playing
        ])
    }

    private queue(): void {
        this.frame ??= this.win.requestAnimationFrame(() => {
            this.frame = null
            this.draw()
        })
    }

    private render(root: HTMLElement): Display {
        const title = root.createDiv({ cls: 'mp-tuner-title' })
        const heard = root.createDiv({ cls: 'mp-tuner-heard' })
        const scale = root.createDiv({ cls: 'mp-tuner-scale', attr: { 'aria-hidden': 'true' } })
        scale.createDiv({ cls: 'mp-tuner-zone' })
        const needle = scale.createDiv({ cls: 'mp-tuner-needle' })
        const line = root.createDiv({ cls: 'mp-tuner-word' })
        const shape = line.createSpan({ cls: 'mp-tuner-shape', attr: { 'aria-hidden': 'true' } })
        const word = line.createSpan()
        const advice = root.createDiv({ cls: 'mp-tuner-advice' })
        const next = root.createDiv({ cls: 'mp-tuner-next' })

        const choices = root.createDiv({
            cls: 'mp-tuner-choices',
            attr: { 'role': 'group', 'aria-label': t('tuner.precision') }
        })
        choices.createSpan({ cls: 'mp-tuner-label', text: t('tuner.precision') })
        const buttons = PRECISIONS.map((precision) => {
            const button = choices.createEl('button', {
                text: t(precision === 'fine' ? 'tuner.precision.fine' : 'tuner.precision.normal', {
                    cents: LISTENING.tuner.limit[precision]
                }),
                attr: { type: 'button' }
            })
            button.addEventListener('click', () => {
                this.changePrecision(precision)
                this.deps.savePrecision(precision)
            })
            return { precision, button }
        })
        const showPrecision = (): void => {
            for (const { precision, button } of buttons)
                button.setAttribute('aria-pressed', String(precision === this.precision))
            scale.style.setProperty(
                '--mp-tuner-zone',
                `${(LISTENING.tuner.limit[this.precision] / LISTENING.tuner.needle) * 50}%`
            )
        }
        showPrecision()

        const hearRow = root.createDiv({ cls: 'mp-tuner-choices' })
        const hear = hearRow.createEl('button', { attr: { type: 'button' } })
        hear.addEventListener('click', () => {
            const string = this.toHear()
            if (string) this.deps.hear(string)
        })
        const notes = root.createDiv({ cls: 'mp-tuner-notes' })
        return { root, title, heard, needle, shape, word, advice, next, hear, notes, showPrecision }
    }

    /** What to know about this tuning and this precision: one short line each. */
    private renderNotes(): void {
        const el = this.display?.notes
        if (!el) return
        el.empty()
        const weak = weakStrings(this.deps.tuning(), this.strings, this.precision)
        const names = (strings: TunerString[]): string =>
            strings.map((s) => this.nameOf(s)).join(', ')
        if (weak.normal.length)
            el.createEl('p', { text: t('tuner.weak.normal', { strings: names(weak.normal) }) })
        if (weak.fine.length)
            el.createEl('p', {
                text: weak.bass
                    ? t('tuner.weak.fineBass')
                    : t('tuner.weak.fine', { strings: names(weak.fine) })
            })
    }

    private draw(): void {
        const { display, check } = this
        this.drawn = this.viewKey()
        this.deps.marked()
        if (!display) return
        const { shown } = check
        const string = this.stringOf(shown?.string)
        const word = shown?.word ? WORDS[shown.word] : null
        const texts: [HTMLElement, string][] = [
            [display.title, this.title(shown, string)],
            [display.heard, shown ? this.heard(shown) : ''],
            [display.shape, word?.shape ?? ''],
            [display.word, word ? t(word.word) : ''],
            [display.advice, this.advice(shown)],
            [display.next, this.nextLine()],
            [display.hear, this.hearText()]
        ]
        for (const [el, text] of texts) if (el.textContent !== text) el.setText(text)
        for (const { cls } of Object.values(WORDS)) display.root.toggleClass(cls, cls === word?.cls)
        display.root.toggleClass('is-held', shown?.held ?? false)
        display.needle.toggleClass('is-off', typeof shown?.cents !== 'number')
        if (typeof shown?.cents === 'number')
            display.needle.style.setProperty(
                '--mp-tuner-at',
                String(shown.cents / LISTENING.tuner.needle)
            )
    }

    private title(shown: Shown | null, string: TunerString | null): string {
        if (string) return this.nameOf(string)
        if (shown) return t('tuner.listen.which')
        if (this.playing !== null) return t('tuner.listen.playing')
        return t(this.check.unclear ? 'tuner.listen.unclear' : 'tuner.listen.pluck')
    }

    private heard({ midi }: Shown): string {
        return t('tuner.listen.heard', {
            note: noteHeard(midi, this.deps.tuning(), this.deps.naming())
        })
    }

    private advice(shown: Shown | null): string {
        if (!shown) {
            if (this.playing !== null) return t('tuner.listen.playing.do')
            return this.check.unclear ? t('tuner.listen.unclear.do') : ''
        }
        if (shown.string === null) return t('tuner.listen.which.do')
        const advice = shown.word && WORDS[shown.word].advice
        return advice ? t(advice) : ''
    }

    private nextLine(): string {
        const next = this.stringOf(this.check.next)
        if (!next) return t('tuner.next.none')
        const string = this.nameOf(next)
        const twin = this.stringOf(this.check.twin)
        return twin
            ? t('tuner.next.twin', { string, twin: this.nameOf(twin) })
            : t('tuner.next', { string })
    }

    private hearText(): string {
        if (this.playing !== null) return t('tuner.hear.stop')
        const string = this.toHear()
        return string ? t('tuner.hear', { string: this.nameOf(string) }) : ''
    }

    /** The string whose tone helps now: the one kept to, else the one heard, else the next. */
    private toHear(): TunerString | null {
        const { check, playing } = this
        return (
            this.stringOf(playing) ??
            this.stringOf(check.lockedString) ??
            this.stringOf(check.shown?.string) ??
            this.stringOf(check.next) ??
            this.strings[0] ??
            null
        )
    }

    private stringOf(number: number | null | undefined): TunerString | null {
        return this.strings.find((s) => s.string === number) ?? null
    }

    private nameOf({ note, string }: TunerString): string {
        return t('tuner.string.numbered', { note, string })
    }

    /** For a screen reader: the string and its word, and what comes after a string that is done. */
    private sentence(shown: Shown): string {
        const string = this.stringOf(shown.string)
        if (!string || !shown.word) return `${t('tuner.listen.which')} ${this.heard(shown)}`
        const word = t(WORDS[shown.word].word)
        const line = t('tuner.spoken', { string: this.nameOf(string), word })
        return shown.word === 'inTune' ? `${line} ${this.nextLine()}` : line
    }
}
