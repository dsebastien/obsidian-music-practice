/**
 * The metronome: Web Audio clicks scheduled ahead of time (steady while Obsidian is busy), one
 * instance for the whole plugin so the panel, the modal and the commands drive the same one.
 */
import { t } from '../i18n/i18n'
import {
    accentsFor,
    beatOf,
    clampBpm,
    clickLevel,
    countInBeats,
    firstPlace,
    markedKind,
    stepFrom,
    tickKind,
    tickSeconds,
    trainerBpm,
    type Meter,
    type MetronomeSettings,
    type Place,
    type Step,
    type Subdivision,
    type TickKind,
    type Trainer
} from '../domain/metronome'
import { silence, wakeAt, type Wake } from './audio-clock'
import { LONGEST_CLICK, playClick } from './click-sound'

/** The learning note the metronome practices, for its BPMs and Save BPM. */
export interface MetronomeItem {
    path: string
    name: string
    bpmCurrent: number | null
    bpmTarget: number | null
    /** The note's time signature, as the metronome counts it (#77). */
    meter?: ItemMeter | null
}

/** A meter read from a note, with its label ("6/8 (2 beats)"). */
export interface ItemMeter extends Meter {
    label: string
}

export interface MetronomeState {
    running: boolean
    bpm: number
    /** The beat sounding now (from 0), for the display. */
    beat: number
    trainer: Trainer | null
    item: MetronomeItem | null
    /** The count-in is playing (#77). */
    countIn: boolean
    /**
     * Beats shown in time since the start, count-in included: the flash follows it (#77). A beat
     * that a busy window missed or showed late is not one, so nothing flashes late (#169).
     */
    pulse: number
    /** The item's time signature, used instead of the settings' beats and clicks (#77). */
    meter: ItemMeter | null
    /** A silent bar of the silent bars exercise is passing: the click is off on purpose (#161). */
    silent: boolean
}

/** A count-in for another player (#75): clicks on the metronome's clock, without starting it. */
export interface CountInRequest {
    beats: number
    beatsPerBar: number
    bpm: number
    /** Seconds before the beat after the last click at which `done` resolves (the player starts then). */
    lead: number
    /** The window whose timer ends it, with the audio clock (the player's); the metronome's by default. */
    window?: Window
}

export interface CountInHandle {
    /** True at the end (`lead` before the next beat), false when cancelled. */
    done: Promise<boolean>
    /** Silences the clicks still to come; `done` resolves to false. */
    cancel(): void
}

const LOOKAHEAD_S = 0.12
/**
 * The look-ahead while the window is hidden (#169). A hidden page that is not heard (muted, or
 * between two slow clicks) can get the lowest priority: with the processor full, it got no time for
 * 3 s and more. The clicks that are planned sound anyway.
 */
const HIDDEN_LOOKAHEAD_S = 10
/**
 * Clicks with a sound that wait at most. The audio thread carries every one of them: 200 wood blocks
 * were too much for a fast desktop, 50 took 4 to 11 % of its time.
 */
const MAX_PLANNED = 48
/** A click nearer than this stays when a change takes the planned ones back: it may sound already. */
const TAKE_BACK_S = 0.03
const INTERVAL_MS = 25
/**
 * While the window is hidden, the audio clock runs the scheduler this often at least (#169): a
 * setting changed in a popout is then heard from the next click. In view, the page's timer does it.
 */
const HIDDEN_WAKE_S = 0.05
/** A beat shown later than this does not flash: it would mislead the eye (#169). */
const LATE_FLASH_S = 0.1
/** Bars a preview of the sound plays (#161). */
const PREVIEW_BARS = 2

type PlayClick = typeof playClick

/** A click of the run that is planned: when, what, and its sources. */
interface Planned {
    at: number
    step: Step
    /** The place it was planned from: a change goes back there. */
    from: Place
    /** None when nothing sounds. */
    nodes: AudioScheduledSourceNode[]
    /** The display has shown it. */
    shown: boolean
}

export class Metronome {
    state: MetronomeState = {
        running: false,
        bpm: 80,
        beat: 0,
        trainer: null,
        item: null,
        countIn: false,
        pulse: 0,
        meter: null,
        silent: false
    }
    /** The clicks planned that may still sound or ring, in order: Stop silences them (#169). */
    private planned: Planned[] = []
    /** The next call from the audio clock, one at a time; kept, so that it isn't collected. */
    private wake: Wake | null = null
    /** The clicks of a preview still to sound (#161): a new preview or a start silences them. */
    private previewNodes: AudioScheduledSourceNode[] = []
    /** The timer that rests the device after a preview: a new preview or a start clears it. */
    private previewRest: number | null = null
    private context: AudioContext | null = null
    private timer: number | null = null
    /** The next click to plan: its place in the run, and its time on the audio clock. */
    private place: Place = firstPlace(this.state.bpm, 0)
    private nextAt = 0
    /** The settings of the clicks planned; stored settings are a new object at each change. */
    private plannedWith: MetronomeSettings | null = null
    /** Manual steps of the trainer. */
    private taps = 0
    private readonly listeners = new Set<() => void>()
    private readonly pending = new Set<number>()
    /** Count-ins clicking now (#75): the audio device rests only when none is. */
    private countIns = 0
    /** When the last clicks of the count-ins that are done are over, on the audio clock. */
    private countedUntil = 0

    constructor(
        private readonly win: Window,
        private readonly settings: () => MetronomeSettings,
        private readonly play: PlayClick = playClick
    ) {}

    /** Called after every change (BPM, beat, start, stop); returns the unsubscribe. */
    subscribe(listener: () => void): () => void {
        this.listeners.add(listener)
        return () => this.listeners.delete(listener)
    }

    private changed(): void {
        for (const listener of this.listeners) listener()
    }

    /**
     * Practice an item: its current BPM becomes the tempo and its time signature the meter (unless
     * running). An item without a time signature leaves the settings' beats and clicks.
     */
    setItem(item: MetronomeItem | null): void {
        this.state.item = item
        if (!this.state.running) {
            if (item?.bpmCurrent) this.state.bpm = clampBpm(item.bpmCurrent)
            this.state.meter = item?.meter ?? null
        }
        this.changed()
    }

    /** Beats per bar and clicks per beat now: the item's time signature, else the settings. */
    meterNow(): { beatsPerBar: number; subdivision: Subdivision } {
        const settings = this.settings()
        const meter = this.state.meter
        return meter
            ? {
                  beatsPerBar: meter.beatsPerBar,
                  subdivision: meter.subdivision ?? settings.subdivision
              }
            : { beatsPerBar: settings.beatsPerBar, subdivision: settings.subdivision }
    }

    /** Back to the settings' beats and clicks (beats or clicks chosen by hand). */
    clearMeter(): void {
        if (!this.state.meter) return
        this.changeRun(() => (this.state.meter = null))
    }

    setBpm(bpm: number): void {
        this.changeRun(() => {
            this.setTempo(clampBpm(bpm))
            // A tempo set by hand restarts the trainer from there.
            if (this.state.trainer)
                this.state.trainer = { ...this.state.trainer, start: this.state.bpm }
            this.restartBars()
        })
    }

    /** Makes a change to the run and tells: the next click has it, also when it's planned already (#169). */
    private changeRun(make: () => void): void {
        // From what sounds now: the call that shows it may be late.
        this.schedule()
        this.takeBack()
        make()
        this.schedule()
        this.changed()
    }

    /** Takes the planned clicks that don't sound yet back: the run goes on from the first of them. */
    private takeBack(): void {
        const from = (this.context?.currentTime ?? 0) + TAKE_BACK_S
        const kept = this.planned.filter((click) => click.at <= from)
        const first = this.planned[kept.length]
        if (!first) return
        for (const click of this.planned.slice(kept.length)) silence(click.nodes)
        this.planned = kept
        this.nextAt = first.at
        this.place = first.from
    }

    /** The tempo now and of the next clicks. */
    private setTempo(bpm: number): void {
        this.state.bpm = bpm
        this.place = { ...this.place, bpm }
        // A click too near to take back sounds after the change: the gap after it has the new tempo.
        const last = this.planned.at(-1)
        if (last && last.at > (this.context?.currentTime ?? 0))
            this.nextAt = last.at + ((this.nextAt - last.at) * last.step.bpm) / bpm
        // The display follows the clicks: this one must not bring the old tempo.
        for (const click of this.planned) click.step = { ...click.step, bpm }
    }

    /** The trainer counts its bars and its manual steps from here. */
    private restartBars(): void {
        this.place = { ...this.place, bars: 0 }
        this.taps = 0
    }

    /** Turn the speed trainer on (from the current BPM, up to the item's target) or off. */
    setTrainer(on: boolean): void {
        const { trainerStep, trainerBars } = this.settings()
        this.changeRun(() => {
            this.setTempo(this.state.bpm)
            this.state.trainer = on
                ? {
                      start: this.state.bpm,
                      step: trainerStep,
                      everyBars: trainerBars,
                      target: this.state.item?.bpmTarget ?? null
                  }
                : null
            this.restartBars()
        })
    }

    /** The speed trainer's manual step ("+", after a clean repetition). */
    stepUp(): void {
        const { trainer } = this.state
        if (!trainer) return this.setBpm(this.state.bpm + this.settings().trainerStep)
        this.changeRun(() => {
            this.taps++
            this.setTempo(trainerBpm(trainer, this.place.bars, this.taps))
        })
    }

    start(): void {
        if (this.state.running) return
        const Context = (this.win as Window & { AudioContext?: typeof AudioContext }).AudioContext
        if (!Context) throw new Error(t('metronome.error.noWebAudio'))
        this.context ??= new Context()
        this.context.resume().catch(() => {})
        this.silencePreview()
        this.clearPreviewRest()
        this.state.silent = false
        this.taps = 0
        // The trainer goes on from the tempo it reached, not from where it first started.
        if (this.state.trainer)
            this.state.trainer = { ...this.state.trainer, start: this.state.bpm }
        this.nextAt = this.context.currentTime + 0.05
        const countIn = countInBeats(this.settings().countInBars, this.meterNow().beatsPerBar)
        this.place = firstPlace(this.state.bpm, countIn)
        this.state.countIn = countIn > 0
        this.state.pulse = 0
        this.state.running = true
        this.timer = this.win.setInterval(() => this.pass(), INTERVAL_MS)
        // Hidden: plan ahead at once, while the page still gets its time.
        this.win.document.addEventListener('visibilitychange', this.onVisibility)
        this.pass()
        this.changed()
    }

    stop(): void {
        // The tempo that sounds stays, also when the call that shows it is late.
        if (this.context) this.showDue(this.context.currentTime)
        if (this.timer !== null) {
            this.win.clearInterval(this.timer)
            this.win.document.removeEventListener('visibilitychange', this.onVisibility)
        }
        this.timer = null
        this.wake?.cancel()
        this.wake = null
        for (const id of this.pending) this.win.clearTimeout(id)
        this.pending.clear()
        this.previewRest = null
        // The device only pauses below: what is planned would sound at the next start (#169).
        for (const click of this.planned) silence(click.nodes)
        this.planned = []
        this.silencePreview()
        this.state.running = false
        this.state.beat = 0
        this.state.countIn = false
        this.state.silent = false
        // Let the audio device rest until the next start. A player's count-in that clicks now keeps
        // it: its clicks would sound at the next start. It lets the device rest itself.
        this.sleep()
        this.changed()
    }

    toggle(): void {
        if (this.state.running) this.stop()
        else this.start()
    }

    /**
     * Clicks a count-in for another player (the play-along player, #75) on this metronome's audio
     * clock, with its volume and sounds (the first beat of each bar in the count-in pitch), without
     * starting the metronome. `done` resolves `lead` seconds before the beat after the last click.
     */
    countIn(request: CountInRequest): CountInHandle {
        let cancelled = false
        let timer: number | null = null
        let wake: Wake | null = null
        const timers = request.window ?? this.win
        /** Ends the wait: the window's timer or the audio clock came, or a cancel. Drops what is left. */
        const over = (): void => {
            cancelled = true
            if (timer !== null) timers.clearTimeout(timer)
            timer = null
            wake?.cancel()
            wake = null
            this.countIns--
        }
        this.countIns++
        const nodes: AudioScheduledSourceNode[] = []
        let finish: (ok: boolean) => void = () => {}
        const done = new Promise<boolean>((resolve) => (finish = resolve))
        const cancel = (): void => {
            if (cancelled) return
            over()
            this.rest(0)
            silence(nodes)
            nodes.length = 0
            finish(false)
        }
        const Context = (this.win as Window & { AudioContext?: typeof AudioContext }).AudioContext
        if (!Context) {
            cancelled = true
            this.countIns--
            finish(true)
            return { done, cancel }
        }
        this.context ??= new Context()
        const context = this.context
        void context
            .resume()
            .catch(() => {})
            .then(() => {
                if (cancelled) return
                const beat = tickSeconds(request.bpm, 1)
                // A lead longer than the clicks (a long pre-roll at a slow speed): the clicks start
                // later, so the player never has to start before now.
                const start =
                    context.currentTime + 0.05 + Math.max(0, request.lead - request.beats * beat)
                for (let n = 0; n < request.beats; n++) {
                    const kind: TickKind = n % request.beatsPerBar === 0 ? 'count' : 'beat'
                    nodes.push(...this.click(context, start + n * beat, kind))
                }
                const end = start + request.beats * beat - request.lead
                const ended = (): void => {
                    if (cancelled) return
                    // Ended: a cancel from now on changes nothing.
                    over()
                    nodes.length = 0
                    this.countedUntil = Math.max(this.countedUntil, start + request.beats * beat)
                    finish(true)
                    // The audio device rests once the clicks are over (after the beat they lead to).
                    this.rest(
                        Math.max(0, (start + request.beats * beat - context.currentTime) * 1000) +
                            150
                    )
                }
                // A hidden window's timer comes late (#169).
                wake = wakeAt(context, end, ended)
                timer = timers.setTimeout(ended, Math.max(0, (end - context.currentTime) * 1000))
            })
        return { done, cancel }
    }

    /**
     * Suspends the audio context after `ms` when nothing uses it (no metronome, no count-in).
     * Returns the timer.
     */
    private rest(ms: number, then?: () => void): number {
        const id = this.win.setTimeout(() => {
            this.pending.delete(id)
            then?.()
            this.sleep()
        }, ms)
        this.pending.add(id)
        return id
    }

    /** Suspends the audio context now, unless something uses it; the last clicks of a count-in first sound. */
    private sleep(): void {
        const context = this.context
        if (!context || this.state.running || this.countIns > 0) return
        const left = this.countedUntil - context.currentTime
        // Not when the system stopped the clock: it would never get there.
        if (left > 0 && context.state === 'running') this.rest(left * 1000 + 150)
        else context.suspend().catch(() => {})
    }

    /** Drops the rest of the last preview: what plays now needs the device. */
    private clearPreviewRest(): void {
        if (this.previewRest === null) return
        this.win.clearTimeout(this.previewRest)
        this.pending.delete(this.previewRest)
        this.previewRest = null
    }

    /** Stop and release the audio device (plugin unload). */
    destroy(): void {
        this.stop()
        void this.context?.close()
        this.context = null
        this.listeners.clear()
    }

    /**
     * One pass of the scheduler, called by the page's timer and by the audio clock. The timer plans
     * the clicks; the audio clock is in time also in a hidden window, for the display in a popout.
     */
    private pass(): void {
        if (this.schedule()) this.changed()
    }

    /**
     * Shows the beats that sound now and plans every click due before the look-ahead ends; true when
     * the display moved. After a stall (a busy window) the clicks it missed are counted but never
     * played: the next one is on the grid they left, with its accent, its bar and its tempo (#169).
     */
    private schedule(): boolean {
        const context = this.context
        if (!context || !this.state.running) return false
        // The settings are read at each pass: a change is heard at once (#161).
        const settings = this.settings()
        if (settings !== this.plannedWith) this.takeBack()
        this.plannedWith = settings
        const run = { settings, ...this.meterNow(), trainer: this.state.trainer, taps: this.taps }
        const ahead = this.win.document.hidden ? HIDDEN_LOOKAHEAD_S : LOOKAHEAD_S
        let moved = this.showDue(context.currentTime)
        let waiting = this.planned.filter((click) => click.nodes.length > 0).length
        while (this.nextAt < context.currentTime + ahead && waiting < MAX_PLANNED) {
            const step = stepFrom(this.place, run)
            if (this.nextAt < context.currentTime) {
                this.show(step, false)
                moved = true
            } else {
                const nodes = step.kind ? this.click(context, this.nextAt, step.kind) : []
                if (nodes.length > 0) waiting++
                this.planned.push({ at: this.nextAt, step, from: this.place, nodes, shown: false })
            }
            this.nextAt += step.seconds
            this.place = step.next
        }
        this.wakeForNext(context)
        return moved
    }

    /**
     * The window hides or shows, while the metronome runs. The system may have stopped the sound of
     * a hidden window (a phone): it goes on when the window shows.
     */
    private readonly onVisibility = (): void => {
        const stopped = this.context?.state !== 'running'
        if (stopped && !this.win.document.hidden) this.context?.resume().catch(() => {})
        this.pass()
    }

    /**
     * Asks the audio clock for the next pass: when the next click sounds, to show it, or in time to
     * plan it when it isn't planned yet (the timer of a hidden window can be too late for that).
     */
    private wakeForNext(context: AudioContext): void {
        const next = this.planned.find((click) => !click.shown)
        const needed = next?.at ?? this.nextAt - LOOKAHEAD_S / 2
        const at = this.win.document.hidden
            ? Math.min(needed, context.currentTime + HIDDEN_WAKE_S)
            : needed
        // One is on its way. When its time is past, it may never come: ask again.
        if (this.wake && this.wake.at >= context.currentTime && this.wake.at <= at) return
        this.wake?.cancel()
        this.wake = wakeAt(context, at, () => {
            this.wake = null
            this.pass()
        })
    }

    /** Shows the clicks that sound by `now`; true when the display moved. Forgets those that are over. */
    private showDue(now: number): boolean {
        let moved = false
        for (const click of this.planned) {
            if (click.at > now) break
            if (click.shown) continue
            click.shown = true
            this.show(click.step, click.step.onBeat && now - click.at < LATE_FLASH_S)
            moved = true
        }
        this.planned = this.planned.filter((click) => click.at + LONGEST_CLICK > now)
        return moved
    }

    /** The display's state at a click; `pulse`: the beat flashes. */
    private show(step: Step, pulse: boolean): void {
        this.state.beat = step.beat
        this.state.countIn = step.countIn
        // A silent bar of the exercise says so (#161).
        this.state.silent = step.silent
        // The trainer's tempo moves with the click that plays it, not when that is planned.
        if (this.state.trainer) this.state.bpm = step.bpm
        if (pulse) this.state.pulse++
    }

    /** One click of the sound and levels of the settings now, at `at` on the audio clock. */
    private click(context: AudioContext, at: number, kind: TickKind): AudioScheduledSourceNode[] {
        const settings = this.settings()
        return this.play(
            context,
            context.destination,
            settings.sound,
            kind,
            at,
            clickLevel(settings, kind)
        )
    }

    /**
     * Plays two bars of the click as the settings are now (sound, beats, clicks, accent pattern,
     * levels), without starting the metronome, so a new sound is heard before it's kept (#161).
     * Nothing while the metronome runs: the change is heard there already.
     */
    preview(): void {
        if (this.state.running) return
        const Context = (this.win as Window & { AudioContext?: typeof AudioContext }).AudioContext
        if (!Context) return
        this.context ??= new Context()
        const context = this.context
        this.silencePreview()
        this.clearPreviewRest()
        context.resume().catch(() => {})
        const settings = this.settings()
        const { beatsPerBar, subdivision } = this.meterNow()
        const pattern = accentsFor(settings.accents, beatsPerBar)
        const step = tickSeconds(this.state.bpm, subdivision)
        const start = context.currentTime + 0.05
        const clicks = PREVIEW_BARS * beatsPerBar * subdivision
        for (let n = 0; n < clicks; n++) {
            const kind = markedKind(
                tickKind(n, beatsPerBar, subdivision),
                beatOf(n, beatsPerBar, subdivision),
                pattern
            )
            if (kind) this.previewNodes.push(...this.click(context, start + n * step, kind))
        }
        // The audio device rests once the preview is over; a new preview or a start clears it.
        this.previewRest = this.rest((clicks * step + 0.05 + LONGEST_CLICK) * 1000 + 150, () => {
            this.previewRest = null
        })
    }

    /** Stops the clicks of a preview that are still to sound. */
    private silencePreview(): void {
        silence(this.previewNodes)
        this.previewNodes = []
    }
}
