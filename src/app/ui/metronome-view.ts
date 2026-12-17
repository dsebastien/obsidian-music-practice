import { Modal } from 'obsidian'
import type { App } from 'obsidian'
import {
    accentsFor,
    beatLight,
    beatMarkLabel,
    bpmFromTaps,
    CLICK_SOUNDS,
    clickSoundName,
    isClickSound,
    MAX_COUNT_IN_BARS,
    MAX_GAP_BARS,
    nextMark,
    withMark,
    type MetronomeSettings,
    type Subdivision
} from '../domain/metronome'
import type { Metronome } from '../services/metronome.service'
import { t, tn } from '../i18n/i18n'

export interface MetronomeViewDeps {
    settings: () => MetronomeSettings
    saveSettings: (change: Partial<MetronomeSettings>) => Promise<void>
    /** Save the tempo reached to the item (opens Set BPM); absent without an item. */
    saveBpm: () => void
}

const subdivisions = (): [Subdivision, string][] => [
    [1, t('metronome.subdivision.quarter')],
    [2, t('metronome.subdivision.eighths')],
    [3, t('metronome.subdivision.triplets')],
    [4, t('metronome.subdivision.sixteenths')]
]

/**
 * The metronome's controls: tempo, start and stop, tap tempo, beats per bar, subdivision, volume,
 * the speed trainer, and Save BPM for the item practiced. Returns a cleanup.
 */
export function renderMetronome(
    container: HTMLElement,
    metronome: Metronome,
    deps: MetronomeViewDeps
): () => void {
    const el = container.createDiv({ cls: 'mp-metronome' })
    // A change made here shows at once, also while the metronome is stopped (#161).
    const saveAndShow = (change: Partial<MetronomeSettings>): Promise<void> =>
        deps.saveSettings(change).then(() => {
            lastControls = ''
            update()
        })
    const itemEl = el.createDiv({ cls: 'mp-metronome-item' })

    const tempo = el.createDiv({ cls: 'mp-metronome-tempo' })
    const nudge = (by: number, label: string) => {
        const b = tempo.createEl('button', {
            text: label,
            attr: { 'aria-label': t('metronome.nudge', { by: `${by > 0 ? '+' : ''}${by}` }) }
        })
        b.addEventListener('click', () => metronome.setBpm(metronome.state.bpm + by))
    }
    nudge(-5, '−5')
    nudge(-1, '−1')
    const bpmInput = tempo.createEl('input', {
        type: 'number',
        cls: 'mp-metronome-bpm',
        attr: { 'min': '20', 'max': '300', 'aria-label': t('metronome.bpm') }
    })
    bpmInput.addEventListener('change', () => metronome.setBpm(Number(bpmInput.value)))
    nudge(1, '+1')
    nudge(5, '+5')

    // The beats: each one a button that changes its mark, accent → normal → silent (#161).
    const beats = el.createDiv({
        cls: 'mp-metronome-beats',
        attr: { 'role': 'group', 'aria-label': t('metronome.accents') }
    })
    // Says the new mark of a beat after a press: a screen reader does not always read the new
    // name of the button that has the focus (#161).
    const said = el.createDiv({
        cls: 'mp-sr-only',
        attr: { 'role': 'status', 'aria-live': 'polite' }
    })
    const markBeat = (index: number) => {
        const beatsPerBar = metronome.meterNow().beatsPerBar
        const accents = deps.settings().accents
        const mark = nextMark(accentsFor(accents, beatsPerBar)[index] ?? 'beat')
        void saveAndShow({ accents: withMark(accents, beatsPerBar, index, mark) }).then(() => {
            said.setText(beatMarkLabel(mark, index))
        })
    }
    // Left and right move between the beats, as in a toolbar.
    beats.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        const dots = Array.from(beats.querySelectorAll('button'))
        const at = dots.findIndex((d) => d === el.ownerDocument.activeElement)
        if (at < 0) return
        const next = dots[(at + (event.key === 'ArrowRight' ? 1 : dots.length - 1)) % dots.length]
        next?.focus()
        event.preventDefault()
    })
    // A light for noisy rooms: it flashes on each beat, the accents in their color (#77, #161).
    const flash = el.createDiv({ cls: 'mp-metronome-flash', attr: { 'aria-hidden': 'true' } })
    const status = el.createDiv({ cls: 'mp-metronome-status mp-muted' })

    const actions = el.createDiv({ cls: 'mp-metronome-actions' })
    const play = actions.createEl('button', { cls: 'mod-cta' })
    play.addEventListener('click', () => metronome.toggle())
    const taps: number[] = []
    const tap = actions.createEl('button', { text: t('metronome.tap') })
    tap.addEventListener('click', () => {
        taps.push(Date.now())
        const bpm = bpmFromTaps(taps)
        if (bpm) metronome.setBpm(bpm)
    })

    const options = el.createDiv({ cls: 'mp-form-row' })
    // The sound: a new one plays two bars (the plugin's settings change does it, #161).
    const soundField = options.createEl('label', { cls: 'mp-field', text: t('metronome.sound') })
    const soundSelect = soundField.createEl('select', { cls: 'dropdown mp-metronome-sound' })
    for (const sound of CLICK_SOUNDS)
        soundSelect.createEl('option', { text: clickSoundName(sound), value: sound })
    soundSelect.addEventListener('change', () => {
        if (isClickSound(soundSelect.value)) void saveAndShow({ sound: soundSelect.value })
    })
    const beatsField = options.createEl('label', {
        cls: 'mp-field',
        text: t('metronome.beatsPerBar')
    })
    const beatsSelect = beatsField.createEl('select', { cls: 'dropdown' })
    for (let n = 2; n <= 12; n++)
        beatsSelect.createEl('option', { text: String(n), value: String(n) })
    beatsSelect.addEventListener('change', () => {
        // Beats chosen by hand win over the note's time signature.
        metronome.clearMeter()
        void deps.saveSettings({ beatsPerBar: Number(beatsSelect.value) }).then(() => {
            lastControls = ''
            update()
        })
    })
    const subField = options.createEl('label', { cls: 'mp-field', text: t('metronome.clicks') })
    const subSelect = subField.createEl('select', { cls: 'dropdown' })
    for (const [value, text] of subdivisions())
        subSelect.createEl('option', { text, value: String(value) })
    subSelect.addEventListener('change', () => {
        metronome.clearMeter()
        void deps.saveSettings({ subdivision: Number(subSelect.value) as Subdivision })
    })
    const countField = options.createEl('label', { cls: 'mp-field', text: t('metronome.countIn') })
    const countSelect = countField.createEl('select', { cls: 'dropdown' })
    for (let n = 0; n <= MAX_COUNT_IN_BARS; n++)
        countSelect.createEl('option', {
            text: n === 0 ? t('metronome.countIn.none') : tn('metronome.countIn.bars', n),
            value: String(n)
        })
    countSelect.addEventListener('change', () => {
        void deps.saveSettings({ countInBars: Number(countSelect.value) })
    })
    const flashLabel = options.createEl('label', { cls: 'mp-check' })
    const flashBox = flashLabel.createEl('input', { type: 'checkbox' })
    flashLabel.appendText(` ${t('metronome.flash')}`)
    flashBox.addEventListener('change', () => void deps.saveSettings({ flash: flashBox.checked }))
    const volumeField = el.createEl('label', { cls: 'mp-field', text: t('metronome.volume') })
    const volume = volumeField.createEl('input', {
        type: 'range',
        attr: { min: '0', max: '1', step: '0.05' }
    })
    volume.addEventListener(
        'change',
        () => void deps.saveSettings({ volume: Number(volume.value) })
    )

    // Silent bars (#161): N bars of clicks, then M of silence.
    const gap = el.createDiv({ cls: 'mp-form-row mp-metronome-gap' })
    const gapLabel = gap.createEl('label', { cls: 'mp-check' })
    const gapBox = gapLabel.createEl('input', { type: 'checkbox' })
    gapLabel.appendText(` ${t('metronome.silentBars')}`)
    gapBox.addEventListener('change', () => void saveAndShow({ silentBars: gapBox.checked }))
    const barsInput = (text: string, key: 'playBars' | 'muteBars'): HTMLInputElement => {
        const field = gap.createEl('label', { cls: 'mp-field', text })
        const input = field.createEl('input', {
            type: 'number',
            cls: 'mp-metronome-bars',
            attr: { min: '1', max: String(MAX_GAP_BARS), step: '1' }
        })
        input.addEventListener('change', () => {
            const n = Number(input.value)
            if (Number.isInteger(n) && n >= 1 && n <= MAX_GAP_BARS) void saveAndShow({ [key]: n })
            else input.value = String(deps.settings()[key])
        })
        return input
    }
    const playInput = barsInput(t('metronome.playBars'), 'playBars')
    const muteInput = barsInput(t('metronome.muteBars'), 'muteBars')

    const trainerEl = el.createDiv({ cls: 'mp-metronome-trainer' })
    const trainerLabel = trainerEl.createEl('label', { cls: 'mp-check' })
    const trainerBox = trainerLabel.createEl('input', { type: 'checkbox' })
    trainerLabel.appendText(` ${t('metronome.trainer')}`)
    trainerBox.addEventListener('change', () => metronome.setTrainer(trainerBox.checked))
    const trainerInfo = trainerEl.createSpan({ cls: 'mp-muted' })
    const stepUp = trainerEl.createEl('button', {
        text: '+',
        attr: { 'aria-label': t('metronome.stepUp') }
    })
    stepUp.addEventListener('click', () => metronome.stepUp())

    const save = el.createEl('button', { text: t('metronome.saveBpm') })
    save.addEventListener('click', () => deps.saveBpm())

    // The beat moves up to 20 times a second: only the beat dots follow it; the controls are set
    // when something else changed, and never while you're using one.
    let lastPulse = -1
    let flashOff: number | null = null
    const win = el.ownerDocument.defaultView ?? window
    /** The beat buttons: one per beat, each with its mark (class, name and state). */
    const showMarks = () => {
        const { beatsPerBar } = metronome.meterNow()
        if (beats.childElementCount !== beatsPerBar) {
            beats.empty()
            for (let n = 0; n < beatsPerBar; n++) {
                const dot = beats.createEl('button', {
                    cls: 'mp-metronome-dot',
                    attr: { type: 'button' }
                })
                dot.addEventListener('click', () => markBeat(n))
            }
        }
        const pattern = accentsFor(deps.settings().accents, beatsPerBar)
        Array.from(beats.children).forEach((dot: Element, n) => {
            const mark = pattern[n] ?? 'beat'
            dot.classList.toggle('is-mark-accent', mark === 'accent')
            dot.classList.toggle('is-mark-silent', mark === 'silent')
            const label = beatMarkLabel(mark, n)
            dot.setAttribute('aria-label', label)
            dot.setAttribute('title', label)
        })
    }
    const showBeat = () => {
        const s = metronome.state
        if (beats.childElementCount !== metronome.meterNow().beatsPerBar) showMarks()
        beats.toggleClass('is-count-in', s.running && s.countIn)
        beats.toggleClass('is-silent-bar', s.running && s.silent)
        // The beat lit as it sounds: its mark in the pattern, not its place in the bar (#161).
        const pattern = accentsFor(deps.settings().accents, beats.childElementCount)
        const light = beatLight(pattern, s.beat, s.countIn)
        Array.from(beats.children).forEach((dot: Element, n) => {
            const on = s.running && n === s.beat
            dot.classList.toggle('is-accent', on && light === 'accent')
            dot.classList.toggle('is-on', on && light !== 'accent')
        })
        // No flash in a silent bar, nor on a silent beat: nothing clicks there (#161).
        if (
            deps.settings().flash &&
            s.running &&
            !s.silent &&
            light !== 'silent' &&
            s.pulse !== lastPulse
        ) {
            flash.toggleClass('is-accent', light === 'accent')
            flash.toggleClass('is-count-in', light === 'count')
            flash.addClass('is-on')
            if (flashOff !== null) win.clearTimeout(flashOff)
            flashOff = win.setTimeout(() => {
                flashOff = null
                flash.removeClass('is-on')
            }, 120)
        }
        lastPulse = s.pulse
    }
    const update = () => {
        const s = metronome.state
        if (s.running && lastControls === key(s)) {
            showBeat()
            return
        }
        lastControls = key(s)
        const settings = deps.settings()
        const focused = el.ownerDocument.activeElement
        if (focused !== bpmInput) bpmInput.value = String(s.bpm)
        play.setText(s.running ? t('common.stop') : t('common.start'))
        const meter = metronome.meterNow()
        if (focused !== beatsSelect) beatsSelect.value = String(meter.beatsPerBar)
        if (focused !== subSelect) subSelect.value = String(meter.subdivision)
        if (focused !== countSelect) countSelect.value = String(settings.countInBars)
        flashBox.checked = settings.flash
        flash.toggle(settings.flash)
        if (focused !== volume) volume.value = String(settings.volume)
        if (focused !== soundSelect) soundSelect.value = settings.sound
        gapBox.checked = settings.silentBars
        if (focused !== playInput) playInput.value = String(settings.playBars)
        if (focused !== muteInput) muteInput.value = String(settings.muteBars)
        playInput.disabled = !settings.silentBars
        muteInput.disabled = !settings.silentBars
        showMarks()
        status.setText(
            s.running && s.countIn
                ? t('metronome.status.countIn')
                : s.running && s.silent
                  ? t('metronome.status.silent')
                  : s.meter
                    ? t('metronome.status.fromNote', { label: s.meter.label })
                    : ''
        )
        status.toggle(status.getText() !== '')
        showBeat()
        itemEl.setText(
            s.item
                ? s.item.bpmCurrent || s.item.bpmTarget
                    ? t('metronome.item.withTempo', {
                          name: s.item.name,
                          current: s.item.bpmCurrent ?? '?',
                          target: s.item.bpmTarget ?? '?'
                      })
                    : s.item.name
                : t('metronome.item.none')
        )
        trainerBox.checked = s.trainer !== null
        trainerInfo.setText(
            s.trainer
                ? s.trainer.target && s.trainer.target > s.trainer.start
                    ? ` ${tn('metronome.trainer.infoTarget', s.trainer.everyBars, { step: s.trainer.step, target: s.trainer.target })}`
                    : ` ${tn('metronome.trainer.info', s.trainer.everyBars, { step: s.trainer.step })}`
                : ''
        )
        stepUp.toggle(s.trainer !== null)
        save.toggle(s.item !== null)
    }
    // Everything but the beat: when it changes, the controls are set again.
    const key = (s: typeof metronome.state) =>
        JSON.stringify([
            s.running,
            s.countIn,
            s.silent,
            s.bpm,
            s.trainer,
            s.item,
            s.meter,
            deps.settings()
        ])
    let lastControls = ''
    const unsubscribe = metronome.subscribe(update)
    update()
    return () => {
        unsubscribe()
        if (flashOff !== null) win.clearTimeout(flashOff)
        el.remove()
    }
}

/** The metronome in a modal, when the practice panel isn't open. Closing it keeps it playing. */
export class MetronomeModal extends Modal {
    private cleanup: (() => void) | null = null

    constructor(
        app: App,
        private readonly metronome: Metronome,
        private readonly deps: MetronomeViewDeps
    ) {
        super(app)
    }

    override onOpen(): void {
        this.setTitle(t('metronome.title'))
        this.contentEl.addClass('mp-modal')
        this.cleanup = renderMetronome(this.contentEl, this.metronome, this.deps)
    }

    override onClose(): void {
        this.cleanup?.()
        this.cleanup = null
        this.contentEl.empty()
    }
}
