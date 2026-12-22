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
import type { TunerTone } from '../services/tuner-tone'
import { t } from '../i18n/i18n'

export interface TunerDeps {
    settings: () => TunerSettings
    save: (change: Partial<TunerSettings>) => Promise<void>
    naming: () => Naming
    leftHanded: () => boolean
    /** The sound of this window's strings; the modal destroys it when it closes. */
    tone: (
        win: Window
    ) => Pick<TunerTone, 'play' | 'stop' | 'setReference' | 'setVolume' | 'destroy'>
}

/** From this many strings on, a narrow window shows them in two rows. */
const TWO_ROWS = 6

/**
 * The tuner (#49): the strings of a tuning, each one a button that plays its open note in a loop.
 * Closing it stops the sound. `opener` is the button that opened it: the focus goes back there.
 */
export class TunerModal extends Modal {
    private tuning: string
    private reference: number
    /** The number of the string that sounds; null when none does. */
    private sounding: number | null = null
    private tone: ReturnType<TunerDeps['tone']> | null = null
    private stringsEl: HTMLElement | null = null
    private readonly buttons = new Map<number, HTMLButtonElement>()

    constructor(
        app: App,
        private readonly deps: TunerDeps,
        private readonly opener: HTMLElement | null = null,
        private readonly closed: () => void = () => {}
    ) {
        super(app)
        // Obsidian gives the focus back itself, but to what had it: a tap may not focus a button.
        if (opener) this.shouldRestoreSelection = false
        ;({ tuning: this.tuning, reference: this.reference } = deps.settings())
    }

    override onOpen(): void {
        this.setTitle(t('tuner.title'))
        this.contentEl.addClass('mp-modal', 'mp-tuner')
        this.tone = this.deps.tone(this.contentEl.win)
        // One section each, top to bottom. What listens to the instrument goes between the
        // tuning and the strings, and marks the same string buttons.
        this.renderTuning(this.contentEl)
        this.renderStrings(this.contentEl)
        this.renderReference(this.contentEl)
    }

    override onClose(): void {
        this.tone?.destroy()
        this.tone = null
        this.buttons.clear()
        this.contentEl.empty()
        this.closed()
        if (this.opener?.isConnected) this.opener.focus()
    }

    /** Settings → Playback → Volume changed while the tuner is open. */
    setVolume(volume: number): void {
        this.tone?.setVolume(volume)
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
            const before = this.tuning
            this.tuning = select.value
            this.stop()
            change.setText(tuningChange(before, this.tuning, this.deps.naming()) ?? '')
            this.drawStrings()
            void this.deps.save({ tuning: this.tuning })
        })
    }

    private renderStrings(root: HTMLElement): void {
        this.stringsEl = root.createDiv({
            cls: 'mp-tuner-strings',
            attr: { 'role': 'group', 'aria-label': t('tuner.strings') }
        })
        this.drawStrings()
        root.createEl('p', { cls: 'mp-tuner-hint', text: t('tuner.hint') })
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
        for (const { string, midi, note } of strings) {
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
            button.addEventListener('click', () => this.toggle(string, midi))
            this.buttons.set(string, button)
        }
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
        this.mark(string)
    }

    private stop(): void {
        this.tone?.stop()
        this.mark(null)
    }

    private mark(sounding: number | null): void {
        this.sounding = sounding
        for (const [string, button] of this.buttons)
            button.setAttribute('aria-pressed', String(string === sounding))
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
            input.value = String(this.reference)
            for (const { hertz, button } of presets)
                button.setAttribute('aria-pressed', String(hertz === this.reference))
        }
        const choose = (value: unknown): void => {
            const reference = parseReference(value)
            problem.setText(reference === null ? t('tuner.reference.invalid', { min, max }) : '')
            if (reference !== null && reference !== this.reference) {
                this.reference = reference
                this.tone?.setReference(reference)
                void this.deps.save({ reference })
            }
            // A refused value gives way to the one in use.
            show()
        }
        input.addEventListener('change', () => choose(input.value))
        show()
    }
}
