import { Modal, Notice } from 'obsidian'
import type { App } from 'obsidian'
import type { Naming } from '@dsebastien/music-notation'
import {
    DEFAULT_REFERENCE,
    parseReference,
    REFERENCE_RANGE,
    REFERENCES,
    tunerStrings,
    tuningChange,
    tuningGroups
} from '../domain/tuner'
import type { TunerSettings } from '../domain/tuner'
import type { GuitarSound } from '../domain/playback'
import type { TunerString } from '../domain/tuner'
import type { TunerTone } from '../services/tuner-tone'
import { t } from '../i18n/i18n'
import { TunerListening } from './tuner-listening'
import type { TunerListeningDeps } from './tuner-listening'

export interface TunerDeps {
    settings: () => TunerSettings
    save: (change: Partial<TunerSettings>) => Promise<void>
    naming: () => Naming
    leftHanded: () => boolean
    /** Settings → Playback → Volume, 0 to 1. */
    volume: () => number
    /** Settings → Playback → Guitar sound. */
    guitar: () => GuitarSound
    /** The sound of this window's strings; the modal destroys it when it closes. */
    tone: (
        win: Window
    ) => Pick<TunerTone, 'play' | 'stop' | 'setReference' | 'setVolume' | 'destroy'>
    /** The microphone of this window; nothing is asked before the user turns it on. */
    microphone: TunerListeningDeps['microphone']
}

/** From this many strings on, a narrow window shows them in two rows. */
const TWO_ROWS = 6

/**
 * The tuner (#49): the strings of a tuning, each one a button that plays its open note in a loop.
 * With the microphone on (`TunerListening`), the same buttons show what is done and keep the
 * tuner to one string. Closing it stops the sound and the microphone. `opener` is the button that opened it: the focus goes back there,
 * unless `closed` says that a newer window is open.
 */
export class TunerModal extends Modal {
    /** The tuning shown. */
    private tuning: string
    /** The tuning on its way to the settings: the instrument has it already. */
    private saving: string | null = null
    private reference: number
    /** Saves on their way: until they are stored, the settings have the value before. */
    private saves = 0
    /** The settings changed from outside in that time. */
    private follows = false
    private showReference: (() => void) | null = null
    /** The number of the string that sounds; null when none does. */
    private sounding: number | null = null
    private tone: ReturnType<TunerDeps['tone']> | null = null
    private listening: TunerListening | null = null
    private stringsEl: HTMLElement | null = null
    private silentEl: HTMLElement | null = null
    private hintEl: HTMLElement | null = null
    private soundEl: HTMLElement | null = null
    private readonly buttons = new Map<
        number,
        { string: TunerString; button: HTMLButtonElement; tick: HTMLElement; word: HTMLElement }
    >()

    constructor(
        app: App,
        private readonly deps: TunerDeps,
        readonly opener: HTMLElement | null = null,
        private readonly closed: () => boolean = () => true
    ) {
        super(app)
        // Obsidian gives the focus back itself, but to what had it: a tap may not focus a button.
        if (opener) this.shouldRestoreSelection = false
        ;({ tuning: this.tuning, reference: this.reference } = deps.settings())
    }

    /**
     * The tuning the instrument has: the stored one, which is the last one with a string heard. A
     * sync can change it while the window is open.
     */
    private get instrument(): string {
        return this.saving ?? this.deps.settings().tuning
    }

    override onOpen(): void {
        this.setTitle(t('tuner.title'))
        this.contentEl.addClass('mp-modal', 'mp-tuner')
        this.tone = this.deps.tone(this.contentEl.win)
        // One section each, top to bottom.
        this.renderTuning(this.contentEl)
        this.renderListening(this.contentEl)
        this.renderStrings(this.contentEl)
        this.renderReference(this.contentEl)
        this.soundEl = this.contentEl.createEl('p', { cls: 'mp-tuner-sound' })
        this.showSound()
    }

    override onClose(): void {
        this.listening?.destroy()
        this.listening = null
        this.tone?.destroy()
        this.tone = null
        this.showReference = null
        this.buttons.clear()
        this.contentEl.empty()
        if (this.closed() && this.opener?.isConnected) this.opener.focus()
    }

    /** Settings → Playback → Volume changed while the tuner is open. */
    setVolume(volume: number): void {
        this.tone?.setVolume(volume)
        this.showSilent(volume)
        // The string that was on in silence is heard now.
        if (this.sounding !== null && volume > 0) this.keepTuning()
    }

    /**
     * A sync changed the settings while the tuner is open: the reference A and the precision count
     * at once. The tuning shown stays, as the one the instrument has is always read.
     */
    followSettings(): void {
        this.follows = this.saves > 0
        if (this.follows || !this.tone) return
        const { reference, precision } = this.deps.settings()
        if (reference !== this.reference) this.takeReference(reference)
        this.listening?.changePrecision(precision)
    }

    private async save(change: Partial<TunerSettings>): Promise<void> {
        this.saves++
        try {
            await this.deps.save(change)
        } finally {
            this.saves--
            if (this.follows) this.followSettings()
        }
    }

    /** A string that is on with the volume at 0 says so, in place of silence. */
    private showSilent(volume = this.deps.volume()): void {
        const silent = this.sounding !== null && volume === 0
        this.silentEl?.setText(silent ? t('tuner.silent') : '')
    }

    private showSound(): void {
        const clean = this.deps.guitar() === 'overdrive'
        this.soundEl?.setText(t(clean ? 'tuner.soundClean' : 'tuner.sound'))
    }

    private renderTuning(root: HTMLElement): void {
        const field = root.createEl('label', { cls: 'mp-field', text: t('tuner.tuning') })
        const select = field.createEl('select', { cls: 'dropdown mp-tuner-tuning' })
        for (const group of tuningGroups()) {
            const options = select.createEl('optgroup', { attr: { label: group.label } })
            for (const { id, name } of group.tunings)
                options.createEl('option', { text: name, value: id })
        }
        select.value = this.tuning
        const change = root.createDiv({
            cls: 'mp-tuner-change',
            attr: { role: 'status' }
        })
        select.addEventListener('change', () => {
            this.tuning = select.value
            this.stop()
            change.setText(tuningChange(this.instrument, this.tuning, this.deps.naming()) ?? '')
            this.drawStrings()
            this.listening?.changeTuning()
        })
    }

    private renderListening(root: HTMLElement): void {
        const { microphone, naming, settings } = this.deps
        this.listening = new TunerListening(root, {
            microphone,
            naming,
            tuning: () => this.tuning,
            reference: () => this.reference,
            precision: settings().precision,
            savePrecision: (precision) => void this.save({ precision }),
            hear: ({ string, midi }) => this.toggle(string, midi),
            switched: (listening) => {
                this.stop()
                this.stringsEl?.toggleClass('is-listening', listening)
                this.hintEl?.setText(t(listening ? 'tuner.listen.hint' : 'tuner.hint'))
            },
            tuned: () => this.keepTuning(),
            marked: () => this.mark()
        })
    }

    private renderStrings(root: HTMLElement): void {
        this.stringsEl = root.createDiv({
            cls: 'mp-tuner-strings',
            attr: { 'role': 'group', 'aria-label': t('tuner.strings') }
        })
        this.drawStrings()
        this.silentEl = root.createDiv({ cls: 'mp-tuner-silent', attr: { role: 'status' } })
        this.hintEl = root.createEl('p', { cls: 'mp-tuner-hint', text: t('tuner.hint') })
    }

    private drawStrings(): void {
        const el = this.stringsEl
        if (!el) return
        el.empty()
        this.buttons.clear()
        const strings = tunerStrings(this.tuning, this.deps.naming(), this.deps.leftHanded())
        const count = strings.length
        el.style.setProperty('--mp-tuner-columns', String(count))
        el.style.setProperty(
            '--mp-tuner-narrow',
            String(count >= TWO_ROWS ? Math.ceil(count / 2) : count)
        )
        for (const open of strings) {
            const { string, midi, note } = open
            const button = el.createEl('button', {
                cls: 'mp-tuner-string',
                attr: { 'type': 'button', 'aria-pressed': 'false' }
            })
            button.createSpan({ cls: 'mp-tuner-note', text: note })
            // A space between the two, for the button's name.
            button.appendText(' ')
            button.createSpan({
                cls: 'mp-tuner-number',
                text: t('tuner.stringNumber', { string })
            })
            // The words are wider than a narrow button: they are in its name only.
            const tick = button.createSpan({
                cls: 'mp-tuner-tick',
                attr: { 'aria-hidden': 'true' }
            })
            const word = button.createSpan({ cls: 'mp-sr-only' })
            button.addEventListener('click', () => {
                if (this.listening?.listening) this.keepTo(string)
                else this.toggle(string, midi)
            })
            this.buttons.set(string, { string: open, button, tick, word })
        }
    }

    /** With the microphone on, a string is kept to, or left to the tuner again. */
    private keepTo(string: number): void {
        this.stop()
        this.listening?.toggleLock(string)
    }

    private toggle(string: number, midi: number): void {
        if (this.sounding === string) {
            this.stop()
            return
        }
        try {
            this.tone?.play(midi, this.reference)
        } catch (error: unknown) {
            new Notice(error instanceof Error ? error.message : String(error))
            return
        }
        this.setSounding(string)
        this.showSound()
        // A string on at volume 0 is not played yet.
        if (this.deps.volume() > 0) this.keepTuning()
    }

    /** The user tunes to it now. The line of what changes stays: it's what they are doing. */
    private keepTuning(): void {
        const { tuning } = this
        if (this.instrument === tuning) return
        this.saving = tuning
        void this.save({ tuning }).finally(() => {
            if (this.saving === tuning) this.saving = null
        })
    }

    private stop(): void {
        this.tone?.stop()
        this.setSounding(null)
    }

    private setSounding(string: number | null): void {
        const changed = this.sounding !== string
        this.sounding = string
        if (changed) this.listening?.setPlaying(string)
        this.mark()
        this.showSilent()
    }

    /** What each string's button shows: on, or with the microphone kept to, heard and done. */
    private mark(): void {
        const listening = this.listening?.listening ? this.listening : null
        for (const { string, button, tick, word } of this.buttons.values()) {
            const mark = listening?.markOf(string)
            const pressed = mark ? mark.locked : string.string === this.sounding
            button.setAttribute('aria-pressed', String(pressed))
            button.toggleClass('is-heard', mark?.heard ?? false)
            button.toggleClass('is-done', mark?.tuned ?? false)
            const text = mark?.tuned ? ` ${t('tuner.word.inTune')}` : ''
            if (word.textContent === text) continue
            word.setText(text)
            tick.setText(text ? '✓' : '')
        }
    }

    private renderReference(root: HTMLElement): void {
        const section = root.createDiv({
            cls: 'mp-tuner-reference',
            attr: { 'role': 'group', 'aria-label': t('tuner.reference') }
        })
        section.createDiv({ cls: 'mp-tuner-label', text: t('tuner.reference') })
        const row = section.createDiv({ cls: 'mp-tuner-choices' })
        const presets = REFERENCES.map((hertz) => {
            const button = row.createEl('button', {
                text: t('tuner.reference.hertz', { hertz }),
                attr: { type: 'button' }
            })
            button.addEventListener('click', () => choose(hertz))
            return { hertz, button }
        })
        const field = row.createEl('label', {
            cls: 'mp-tuner-other',
            text: t('tuner.reference.field')
        })
        const [min, max] = REFERENCE_RANGE
        const input = field.createEl('input', {
            type: 'number',
            attr: { min: String(min), max: String(max), step: '0.1', inputmode: 'decimal' }
        })
        const reset = row.createEl('button', {
            text: t('tuner.reference.reset'),
            attr: {
                'type': 'button',
                'aria-label': t('tuner.reference.resetLabel', { hertz: DEFAULT_REFERENCE })
            }
        })
        reset.addEventListener('click', () => choose(DEFAULT_REFERENCE))
        const problem = section.createDiv({ cls: 'mp-tuner-problem', attr: { role: 'status' } })

        const show = (): void => {
            problem.setText('')
            input.value = String(this.reference)
            for (const { hertz, button } of presets)
                button.setAttribute('aria-pressed', String(hertz === this.reference))
        }
        const choose = (value: unknown): void => {
            const reference = parseReference(value)
            // A refused value gives way to the one in use.
            show()
            if (reference === null) problem.setText(t('tuner.reference.invalid', { min, max }))
            else if (reference !== this.reference) {
                this.takeReference(reference)
                void this.save({ reference })
            }
        }
        input.addEventListener('change', () => choose(input.value))
        this.showReference = show
        show()
    }

    private takeReference(reference: number): void {
        this.reference = reference
        this.tone?.setReference(reference)
        this.listening?.changeReference()
        this.showReference?.()
    }
}
