import { describe, expect, it, mock } from 'bun:test'
import * as obsidian from 'obsidian'
import type { App } from 'obsidian'
import type { GuitarSound } from '../domain/playback'
import { createDefaultTuner, frequencyOf } from '../domain/tuner'
import type { TunerSettings } from '../domain/tuner'
import { setLanguage } from '../i18n/i18n'
import type { ListeningState } from '../domain/listening'
import type { MicrophoneEvents } from '../services/microphone'

const notices: string[] = []
void mock.module('obsidian', () => ({
    ...obsidian,
    Notice: class {
        constructor(message: string) {
            notices.push(message)
        }
    }
}))
const { TunerModal } = await import('./tuner-modal')

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

interface Options {
    cls?: string
    text?: string
    value?: string
    attr?: Record<string, string>
}

/** The frames asked for, drawn by hand. */
const frames = new Map<number, () => void>()
let frame = 0
const WINDOW = {
    document: { activeElement: null as unknown },
    requestAnimationFrame: (draw: () => void) => {
        frames.set(++frame, draw)
        return frame
    },
    cancelAnimationFrame: (id: number) => frames.delete(id)
}

/** An element with the Obsidian helpers the window uses (no DOM in these tests). */
class El {
    children: El[] = []
    value = ''
    focused = 0
    isConnected = true
    readonly attrs: Record<string, string>
    readonly classes = new Set<string>()
    readonly win = WINDOW
    readonly style = { setProperty: (name: string, value: string) => (this.attrs[name] = value) }
    private readonly listeners: Record<string, (() => void)[]> = {}

    constructor(
        readonly tag: string,
        readonly cls = '',
        public own = '',
        options: Options = {}
    ) {
        this.attrs = { ...options.attr }
        this.value = options.value ?? ''
    }
    createEl(tag: string, options: Options = {}): El {
        const el = new El(tag, options.cls, options.text, options)
        this.children.push(el)
        return el
    }
    createDiv(options: Options = {}): El {
        return this.createEl('div', options)
    }
    createSpan(options: Options = {}): El {
        return this.createEl('span', options)
    }
    appendText(text: string): void {
        this.createEl('#text', { text })
    }
    setText(text: string): void {
        this.own = text
    }
    setAttribute(name: string, value: string): void {
        this.attrs[name] = value
    }
    get textContent(): string {
        return this.text
    }
    addClass(): void {}
    toggleClass(name: string, on: boolean): void {
        if (on) this.classes.add(name)
        else this.classes.delete(name)
    }
    empty(): void {
        this.children = []
    }
    focus(): void {
        this.focused++
        WINDOW.document.activeElement = this
    }
    contains(el: unknown): boolean {
        return el === this || this.children.some((child) => child.contains(el))
    }
    addEventListener(type: string, listener: () => void): void {
        ;(this.listeners[type] ??= []).push(listener)
    }
    fire(type: string): void {
        for (const listener of this.listeners[type] ?? []) listener()
    }
    get text(): string {
        return this.own + this.children.map((c) => c.text).join('')
    }
    all(test: (el: El) => boolean): El[] {
        return this.children.flatMap((c) => [...(test(c) ? [c] : []), ...c.all(test)])
    }
}

function setUp(given: Partial<TunerSettings> = {}, left = false) {
    let settings: TunerSettings = { ...createDefaultTuner(), ...given }
    const heard: string[] = []
    const saved: Partial<TunerSettings>[] = []
    /** With `slow`, a save waits for `store`: the settings have the old value until then. */
    const disk = { slow: false, store: () => {} }
    const opener = new El('button')
    const sound = { volume: 0.8, guitar: 'steel' as GuitarSound, broken: false, newer: false }
    let closed = 0
    /** Every call the window makes to its microphone. */
    const asked: string[] = []
    let events: MicrophoneEvents | null = null
    let time = 0
    frames.clear()
    const modal = new TunerModal(
        fake<App>({}),
        {
            settings: () => settings,
            save: (change) => {
                saved.push(change)
                const store = () => void (settings = { ...settings, ...change })
                if (!disk.slow) return Promise.resolve(store())
                return new Promise((done) => (disk.store = () => done(store())))
            },
            naming: () => 'letters',
            leftHanded: () => left,
            volume: () => sound.volume,
            guitar: () => sound.guitar,
            tone: () => ({
                play: (midi, reference) => {
                    if (sound.broken) throw new Error('no sound here')
                    heard.push(`play ${midi} ${reference}`)
                },
                stop: () => heard.push('stop'),
                setReference: (reference) => heard.push(`reference ${reference}`),
                setVolume: (volume) => heard.push(`volume ${volume}`),
                destroy: () => heard.push('destroy')
            }),
            microphone: (_win, given) => {
                events = given
                const call = (name: string) => () => void asked.push(name)
                return {
                    open: ({ lowest, highest }) => {
                        asked.push(`open ${Math.round(lowest)} ${Math.round(highest)}`)
                        return Promise.resolve()
                    },
                    setRange: ({ lowest, highest }) =>
                        asked.push(`range ${Math.round(lowest)} ${Math.round(highest)}`),
                    close: call('close'),
                    pause: call('pause'),
                    unpause: call('unpause'),
                    resume: call('resume')
                }
            }
        },
        fake<HTMLElement>(opener),
        () => {
            closed++
            return !sound.newer
        }
    )
    const root = new El('div')
    modal.contentEl = fake<HTMLElement>(root)
    modal.onOpen()
    const strings = (): El[] => root.all((e) => e.cls === 'mp-tuner-string')
    const buttonOf = (name: string): El =>
        root.all((e) => e.tag === 'button' && e.text === name)[0]!
    const press = (name: string): void => buttonOf(name).fire('click')
    const pressed = (): string[] =>
        root.all((e) => e.attrs['aria-pressed'] === 'true').map((e) => e.text)
    const set = (tag: string, value: string): void => {
        const el = root.all((e) => e.tag === tag)[0]!
        el.value = value
        el.fire('change')
    }
    const input = (): string => root.all((e) => e.tag === 'input')[0]!.value
    const says = (cls: string): string => root.all((e) => e.cls === cls)[0]!.text
    /** Draws the frame that waits, if any; says whether one did. */
    const draw = (): boolean => {
        const waiting = [...frames.values()]
        frames.clear()
        for (const run of waiting) run()
        return waiting.length > 0
    }
    /** The microphone is on, in place of a press and of the device's answer. */
    const listen = (): void => events!.state('listening', null)
    /** The microphone hears this for so long, 50 readings a second, then a frame is drawn. */
    const hear = (
        midi: number,
        cents: number,
        seconds: number,
        state: ListeningState = 'note',
        reference = 440
    ): void => {
        for (let i = 0; i < Math.round(seconds * 50); i++) {
            time += 0.02
            const frequency = state === 'note' ? frequencyOf(midi + cents / 100, reference) : 0
            events!.readings([{ time, frequency, state, confidence: 1, level: -20 }])
        }
        draw()
    }
    return {
        asked,
        listen,
        hear,
        draw,
        state: (...given: Parameters<MicrophoneEvents['state']>) => events!.state(...given),
        /** The settings change from outside the window: a sync. */
        sync: (change: Partial<TunerSettings>) => (settings = { ...settings, ...change }),
        modal,
        root,
        heard,
        saved,
        disk,
        opener,
        sound,
        strings,
        buttonOf,
        press,
        pressed,
        set,
        input,
        says,
        closed: () => closed
    }
}

describe('the tuner window (#49)', () => {
    it('has one button a string, low to high, named by its note and number', () => {
        const names = [
            'E String 6',
            'A String 5',
            'D String 4',
            'G String 3',
            'B String 2',
            'E String 1'
        ]
        expect(
            setUp()
                .strings()
                .map((s) => s.text)
        ).toEqual(names)
        expect(
            setUp(undefined, true)
                .strings()
                .map((s) => s.text)
        ).toEqual(names.toReversed())
        expect(
            setUp()
                .strings()
                .every((s) => s.tag === 'button')
        ).toBe(true)
    })

    it('plays a string, replaces it by another, and stops it on a second press', () => {
        const { press, pressed, heard } = setUp()
        expect(pressed()).toEqual(['440 Hz'])
        press('E String 6')
        expect(pressed()).toEqual(['E String 6', '440 Hz'])
        press('A String 5')
        expect(pressed()).toEqual(['A String 5', '440 Hz'])
        press('A String 5')
        expect(pressed()).toEqual(['440 Hz'])
        expect(heard).toEqual(['play 40 440', 'play 45 440', 'stop'])
    })

    it('opens on the last tuning, and says what changes with a new one', () => {
        const { set, strings, says, saved, heard, press, pressed } = setUp({
            reference: 440,
            tuning: 'drop-d'
        })
        expect(strings()[0]!.text).toBe('D String 6')
        expect(says('mp-tuner-change')).toBe('')
        press('D String 6')
        set('select', 'standard')
        expect(heard).toEqual(['play 38 440', 'stop'])
        expect(pressed()).toEqual(['440 Hz'])
        expect(says('mp-tuner-change')).toBe('Low D up to E')
        expect(strings()[0]!.text).toBe('E String 6')
        set('select', 'ukulele')
        expect(says('mp-tuner-change')).toBe('')
        expect(strings()).toHaveLength(4)
        // Looked at, not played: the instrument still has the tuning before.
        expect(saved).toEqual([])
    })

    it('compares with the tuning of the instrument, not with the ones passed by', () => {
        const { set, says, saved, press } = setUp()
        for (const id of ['seven-string', 'a-standard', 'open-g', 'drop-d']) set('select', id)
        expect(says('mp-tuner-change')).toBe('Low E down to D')
        set('select', 'standard')
        expect(says('mp-tuner-change')).toBe('')
        set('select', 'drop-d')
        expect(saved).toEqual([])
        // A string of it played: the user tunes to it, with the line still there to read.
        press('D String 6')
        expect(says('mp-tuner-change')).toBe('Low E down to D')
        press('A String 5')
        expect(saved).toEqual([{ tuning: 'drop-d' }])
        set('select', 'standard')
        expect(says('mp-tuner-change')).toBe('Low D up to E')
        set('select', 'drop-d')
        expect(says('mp-tuner-change')).toBe('')
    })

    it('says that Sound does not apply, and that an overdriven guitar plays clean', () => {
        const { says, sound, press } = setUp()
        const plain = "The tuner has its own exact sound: the Sound setting doesn't apply."
        expect(says('mp-tuner-sound')).toBe(plain)
        // Changed in the settings while the window is open: heard, and said, at the next string.
        sound.guitar = 'overdrive'
        press('E String 6')
        expect(says('mp-tuner-sound')).toContain('your overdriven guitar plays clean')
        sound.guitar = 'nylon'
        press('A String 5')
        expect(says('mp-tuner-sound')).toBe(plain)
    })

    it('says that the volume is at 0 while a string is on', () => {
        const { modal, says, sound, press, heard } = setUp()
        const silent = 'The volume is at 0. Raise it in Settings → Playback → Volume.'
        const volume = (to: number): void => {
            sound.volume = to
            modal.setVolume(to)
        }
        volume(0)
        expect(says('mp-tuner-silent')).toBe('')
        press('E String 6')
        expect(says('mp-tuner-silent')).toBe(silent)
        volume(0.5)
        expect(says('mp-tuner-silent')).toBe('')
        volume(0)
        expect(says('mp-tuner-silent')).toBe(silent)
        press('E String 6')
        expect(says('mp-tuner-silent')).toBe('')
        // And the string that sounds takes each new volume.
        expect(heard).toEqual(['volume 0', 'play 40 440', 'volume 0.5', 'volume 0', 'stop'])
    })

    it('says both in French too', () => {
        setLanguage('fr')
        try {
            const { says, sound, press } = setUp()
            Object.assign(sound, { volume: 0, guitar: 'overdrive' })
            press('E Corde 6')
            expect(says('mp-tuner-silent')).toContain('Le volume est à 0.')
            expect(says('mp-tuner-sound')).toContain('le réglage Son ne')
        } finally {
            setLanguage('en')
        }
    })

    it('says why a string could not sound, and does not show it as on', () => {
        const { set, press, pressed, sound, saved } = setUp()
        set('select', 'drop-d')
        sound.broken = true
        notices.length = 0
        press('D String 6')
        expect(notices).toEqual(['no sound here'])
        expect(pressed()).toEqual(['440 Hz'])
        expect(saved).toEqual([])
    })

    it('moves what sounds to a new reference, keeps it, and resets it', () => {
        const { press, pressed, heard, saved, set, input } = setUp()
        press('432 Hz')
        expect(input()).toBe('432')
        expect(pressed()).toEqual(['432 Hz'])
        set('input', '415.3')
        expect(pressed()).toEqual([])
        press('A String 5')
        press('Reset')
        expect(pressed()).toEqual(['A String 5', '440 Hz'])
        expect(heard).toEqual([
            'reference 432',
            'reference 415.3',
            'play 45 415.3',
            'reference 440'
        ])
        expect(saved).toEqual([{ reference: 432 }, { reference: 415.3 }, { reference: 440 }])
    })

    it('refuses a reference out of range: it says the range and keeps the one in use', () => {
        const { set, input, says, saved, press } = setUp()
        set('input', '500')
        expect(says('mp-tuner-problem')).toBe('Enter a reference from 400 to 480 Hz.')
        expect(input()).toBe('440')
        expect(saved).toEqual([])
        press('442 Hz')
        expect(says('mp-tuner-problem')).toBe('')
    })

    it('stops the sound when it closes, and gives the focus back to its button', () => {
        const { modal, press, heard, opener, closed } = setUp()
        press('E String 1')
        modal.onClose()
        expect(heard.at(-1)).toBe('destroy')
        expect(opener.focused).toBe(1)
        expect(closed()).toBe(1)
        // Obsidian would give the focus to what had it: a tap may not focus a button.
        expect(modal.shouldRestoreSelection).toBe(false)
    })

    it('leaves the focus to a newer window when it closes late', () => {
        const { modal, opener, sound, closed } = setUp()
        sound.newer = true
        modal.onClose()
        expect(closed()).toBe(1)
        expect(opener.focused).toBe(0)
    })
})

describe('what counts as played (#49)', () => {
    it('is compared with the stored tuning, also after a sync', async () => {
        const { set, press, says, saved, sync } = setUp()
        set('select', 'drop-d')
        expect(says('mp-tuner-change')).toBe('Low E down to D')
        sync({ tuning: 'drop-d' })
        set('select', 'standard')
        expect(says('mp-tuner-change')).toBe('Low D up to E')
        // The window still shows Standard: a string of it is the tuning of the instrument.
        press('E String 6')
        expect(saved).toEqual([{ tuning: 'standard' }])
        await Promise.resolve()
        sync({ tuning: 'drop-d' })
        await Promise.resolve()
        set('select', 'dadgad')
        expect(says('mp-tuner-change')).toBe('B down to A, E down to D')
    })

    it('is not a string pressed at volume 0, until it is heard', () => {
        const { modal, set, press, says, saved, sound } = setUp()
        sound.volume = 0
        set('select', 'drop-d')
        press('D String 6')
        press('A String 5')
        expect(saved).toEqual([])
        set('select', 'dadgad')
        expect(says('mp-tuner-change')).toBe('Low E down to D, B down to A, high E down to D')
        press('D String 6')
        sound.volume = 0.5
        modal.setVolume(0.5)
        expect(saved).toEqual([{ tuning: 'dadgad' }])
        modal.setVolume(0.6)
        expect(saved).toHaveLength(1)
    })
})

describe('the tuner with the microphone (#49)', () => {
    const ON = 'Turn on the microphone'
    const OFF = 'Turn off the microphone'

    it('asks for nothing until its button is pressed, and says that nothing is kept', () => {
        const { asked, press, root } = setUp()
        expect(asked).toEqual([])
        expect(root.text).toContain('No sound leaves this device, and nothing is recorded.')
        press(ON)
        expect(asked).toEqual(['open 82 330'])
    })

    it('can be turned off, also while the device still asks', () => {
        const { state, asked, press, says, listen, root } = setUp()
        press(ON)
        state('asking', null)
        expect(says('mp-tuner-status')).toBe('Allow the microphone if your device asks.')
        press(OFF)
        expect(asked.at(-1)).toBe('close')
        listen()
        expect(says('mp-tuner-title')).toBe('Pluck a string')
        press(OFF)
        state('off', null)
        expect(says('mp-tuner-mic')).toBe(ON)
        expect(root.all((e) => e.cls === 'mp-tuner-title')).toEqual([])
    })

    it('says each thing that can go wrong, in its own words, and stays useful', () => {
        const { state, says, press, heard } = setUp()
        const texts = (
            [
                'refused',
                'noDevice',
                'inUse',
                'notLoaded',
                'unavailable',
                'gone',
                'suspended'
            ] as const
        ).map((problem) => {
            state('off', problem)
            return says('mp-tuner-status')
        })
        expect(texts.every(Boolean)).toBe(true)
        expect(new Set(texts).size).toBe(7)
        press('A String 5')
        expect(heard).toContain('play 45 440')
        state('asking', null)
        state('listening', null)
        expect(says('mp-tuner-status')).toBe('')
    })

    it('offers to listen again when the device paused the sound, and keeps the focus', () => {
        const { state, listen, hear, press, asked, says, root, draw, buttonOf } = setUp()
        listen()
        hear(45, -20, 0.5)
        state('listening', 'suspended')
        draw()
        expect(says('mp-tuner-title')).toBe('Pluck a string')
        buttonOf('Listen again').focus()
        press('Listen again')
        expect(asked.at(-1)).toBe('resume')
        state('listening', null)
        expect(root.all((e) => e.text === 'Listen again')).toEqual([])
        expect(buttonOf(OFF).focused).toBe(1)
    })

    it('gives the focus to its button when the button that had it goes away', () => {
        for (const name of ['Fine (3 cents)', 'Hear E (string 6)']) {
            const { state, listen, buttonOf } = setUp()
            listen()
            buttonOf(name).focus()
            state('off', 'gone')
            expect(buttonOf(ON).focused).toBe(1)
        }
        // And leaves it alone elsewhere.
        const { state, listen, buttonOf, strings } = setUp()
        listen()
        strings()[0]!.focus()
        state('off', 'gone')
        expect(buttonOf(ON).focused).toBe(0)
    })

    it('shows the string, the note heard, the needle, one word and what to do', () => {
        const { listen, hear, says, root } = setUp()
        listen()
        hear(45, -30, 0.5)
        expect(says('mp-tuner-title')).toBe('A (string 5)')
        expect(says('mp-tuner-heard')).toBe('Heard: A')
        expect(says('mp-tuner-word')).toBe('◄Too low')
        expect(says('mp-tuner-advice')).toBe('Tighten the string.')
        const needle = root.all((e) => e.cls === 'mp-tuner-needle')[0]!
        expect(Number(needle.attrs['--mp-tuner-at'])).toBeCloseTo(-0.6, 6)
        const display = root.all((e) => e.cls === 'mp-tuner-display')[0]!
        expect([...display.classes]).toEqual(['is-low'])
        hear(45, 90, 0.5)
        expect(says('mp-tuner-heard')).toBe('Heard: A#')
        expect(says('mp-tuner-word')).toBe('►Too high')
        expect(needle.attrs['--mp-tuner-at']).toBe('1')
        hear(45, 0, 0.4)
        expect(says('mp-tuner-word')).toBe('●Almost')
        expect([...display.classes]).toEqual(['is-almost'])
        // The sound stops: grey, then nothing.
        hear(0, 0, 0.4, 'quiet')
        expect([...display.classes]).toEqual(['is-almost', 'is-held'])
        hear(0, 0, 1, 'quiet')
        expect([...display.classes]).toEqual([])
        expect(needle.classes.has('is-off')).toBe(true)
    })

    it('asks "Which string?" between two strings, with the note heard', () => {
        const { listen, hear, says } = setUp()
        listen()
        hear(45, 250, 0.5)
        expect(says('mp-tuner-title')).toBe('Which string?')
        expect(says('mp-tuner-advice')).toBe('Select your string.')
        expect(says('mp-tuner-heard')).toBe('Heard: C')
        expect(says('mp-tuner-word')).toBe('')
    })

    it('ticks each string on its button and names the next one', () => {
        const { listen, hear, says, strings } = setUp()
        listen()
        expect(says('mp-tuner-next')).toBe('Next: E (string 6)')
        hear(40, 0, 1.1)
        expect(strings()[0]!.text).toBe('E String 6✓ In tune')
        expect(strings()[0]!.classes.has('is-done')).toBe(true)
        expect(strings()[0]!.classes.has('is-heard')).toBe(true)
        // The tick is for the eye, the words are for the name of the button.
        const parts = strings()[0]!.children.slice(-2)
        expect(parts.map((e) => [e.cls, e.text, e.attrs['aria-hidden']])).toEqual([
            ['mp-tuner-tick', '✓', 'true'],
            ['mp-sr-only', ' In tune', undefined]
        ])
        expect(says('mp-tuner-next')).toBe('Next: A (string 5)')
        for (const midi of [45, 50, 55, 59, 64]) hear(midi, 0, 1.1)
        expect(says('mp-tuner-next')).toBe('All the strings are in tune.')
        expect(strings()[0]!.classes.has('is-heard')).toBe(false)
    })

    it('asks to select a string that has the same note as one with a tick', () => {
        const { listen, hear, says, set, press, draw, strings } = setUp()
        listen()
        set('select', 'open-d5')
        for (const midi of [38, 45, 50]) hear(midi, 0, 1.1)
        expect(says('mp-tuner-next')).toBe(
            'Next: D (string 3). It has the same note as D (string 4): select it first, then pluck it.'
        )
        press('D String 3')
        draw()
        expect(says('mp-tuner-next')).toBe('Next: D (string 3)')
        // String 4 still rings: that is no tick for this one.
        hear(50, 0, 1.1)
        expect(strings()[3]!.text).toBe('D String 3')
        hear(0, 0, 0.1, 'attack')
        hear(50, 0, 1.1)
        expect(strings()[3]!.text).toBe('D String 3✓ In tune')
    })

    it('starts the ticks again with another tuning, and listens to its strings', () => {
        const { listen, hear, says, strings, set, asked, draw } = setUp()
        listen()
        hear(40, 0, 1.1)
        set('select', 'bass')
        draw()
        expect(asked.at(-1)).toBe('range 41 98')
        expect(strings().every((s) => !s.classes.has('is-done'))).toBe(true)
        expect(says('mp-tuner-next')).toBe('Next: E (string 4)')
    })

    it('keeps to a string on a press, and frees it on a second one', () => {
        const { listen, hear, press, pressed, says, heard, draw, root } = setUp()
        listen()
        heard.length = 0
        expect(root.text).toContain('Select a string to keep to it')
        press('D String 4')
        draw()
        expect(pressed()).toContain('D String 4')
        hear(45, 0, 0.5)
        expect(says('mp-tuner-title')).toBe('D (string 4)')
        expect(says('mp-tuner-heard')).toBe('Heard: A')
        press('D String 4')
        hear(45, 0, 0.5)
        expect(pressed()).not.toContain('D String 4')
        expect(says('mp-tuner-title')).toBe('A (string 5)')
        // In tune, it is freed by the next pluck: its button shows it, and its tick stays.
        press('D String 4')
        hear(50, 0, 1)
        expect(pressed()).toContain('D String 4✓ In tune')
        hear(0, 0, 0.1, 'attack')
        expect(pressed()).not.toContain('D String 4✓ In tune')
        hear(45, -20, 1)
        expect(says('mp-tuner-title')).toBe('A (string 5)')
        expect(root.text).toContain('D String 4✓ In tune')
        // No tone: with the microphone on, a string's button is for the tuner.
        expect(heard.filter((h) => h.startsWith('play'))).toEqual([])
    })

    it('does not listen to its own tone, which plays the string that matters now', () => {
        const { listen, press, asked, heard, says, hear, draw } = setUp()
        listen()
        press('G String 3')
        // The string heard before the tone does not stay on the page.
        hear(55, -20, 0.5)
        expect(says('mp-tuner-title')).toBe('G (string 3)')
        asked.length = 0
        press('Hear G (string 3)')
        draw()
        expect(heard.at(-1)).toBe('play 55 440')
        expect(asked).toEqual(['pause'])
        expect(says('mp-tuner-title')).toBe('Not listening')
        hear(55, 0, 1.2)
        expect(says('mp-tuner-title')).toBe('Not listening')
        press('Stop the sound')
        draw()
        expect(asked).toEqual(['pause', 'unpause'])
        expect(says('mp-tuner-title')).toBe('Pluck a string')
    })

    it('stops a tone when the microphone starts to listen', () => {
        const { listen, press, pressed, heard } = setUp()
        press('A String 5')
        listen()
        expect(heard.at(-1)).toBe('stop')
        expect(pressed()).not.toContain('A String 5')
    })

    it('stores the tuning once a string of it is in tune, not before', () => {
        const { listen, hear, set, saved } = setUp()
        listen()
        set('select', 'drop-d')
        hear(38, -30, 1)
        expect(saved).toEqual([])
        hear(38, 0, 1)
        expect(saved).toEqual([{ tuning: 'drop-d' }])
    })

    it('has a normal and a fine precision, kept, with what fine can not do', () => {
        const { listen, press, pressed, saved, says, hear, root } = setUp({
            tuning: 'seven-string'
        })
        listen()
        expect(pressed()).toContain('Normal (5 cents)')
        expect(says('mp-tuner-notes')).toBe('')
        press('Fine (3 cents)')
        expect(saved).toEqual([{ precision: 'fine' }])
        expect(pressed()).toContain('Fine (3 cents)')
        expect(says('mp-tuner-notes')).toBe('Fine is not reliable on B (string 7).')
        const scale = root.all((e) => e.cls === 'mp-tuner-scale')[0]!
        expect(scale.attrs['--mp-tuner-zone']).toBe('3%')
        hear(45, 4, 1.2)
        expect(says('mp-tuner-word')).toBe('►Too high')
        const bass = setUp({ tuning: 'bass', precision: 'fine' })
        bass.listen()
        expect(bass.pressed()).toContain('Fine (3 cents)')
        expect(bass.says('mp-tuner-notes')).toBe('Fine is not reliable on a bass.')
    })

    it('reads against the reference A of the settings', () => {
        for (const [reference, range] of [
            [432, 'open 81 324'],
            [442, 'open 83 331']
        ] as const) {
            const { asked, press, listen, hear, says, strings, root } = setUp({ reference })
            press(ON)
            expect(asked).toEqual([range])
            listen()
            hear(40, 0, 1.1, 'note', reference)
            expect(strings()[0]!.text).toBe('E String 6✓ In tune')
            // The same note on 440 Hz is 32 cents too high, or 8 too low.
            hear(45, 0, 1.1)
            expect(says('mp-tuner-word')).toBe(reference === 432 ? '►Too high' : '◄Too low')
            expect(root.text).not.toContain('440 Hz,')
            expect(says('mp-tuner-notes')).toBe('')
        }
    })

    it('follows a new reference A at once: another range, no tick, the same string kept to', () => {
        const { asked, press, listen, hear, says, strings, set, pressed, draw } = setUp()
        listen()
        hear(40, 0, 1.1)
        press('A String 5')
        press('432 Hz')
        draw()
        expect(asked.at(-1)).toBe('range 81 324')
        expect(strings().every((s) => !s.classes.has('is-done'))).toBe(true)
        expect(says('mp-tuner-next')).toBe('Next: E (string 6)')
        expect(pressed()).toEqual(['Normal (5 cents)', 'A String 5', '432 Hz'])
        hear(45, 0, 0.5)
        expect(says('mp-tuner-word')).toBe('►Too high')
        hear(45, 0, 1.1, 'note', 432)
        expect(strings()[1]!.text).toBe('A String 5✓ In tune')
        set('input', '442')
        draw()
        expect(asked.at(-1)).toBe('range 83 331')
        expect(strings()[1]!.text).toBe('A String 5')
        // Off, the next start asks for the new range.
        const off = setUp()
        off.press('442 Hz')
        off.press(ON)
        expect(off.asked.at(-1)).toBe('open 83 331')
    })

    it('follows a sync of the reference A at once: the tones, the field, the microphone', () => {
        const { asked, press, listen, hear, strings, pressed, draw, input, heard, says, ...rest } =
            setUp()
        const { sync, modal, saved, set } = rest
        listen()
        hear(40, 0, 1.1)
        press('A String 5')
        set('input', '500')
        heard.length = 0
        sync({ reference: 432 })
        modal.followSettings()
        draw()
        expect(heard).toEqual(['reference 432'])
        expect(input()).toBe('432')
        expect(says('mp-tuner-problem')).toBe('')
        expect(asked.at(-1)).toBe('range 81 324')
        expect(strings().every((s) => !s.classes.has('is-done'))).toBe(true)
        expect(pressed()).toEqual(['Normal (5 cents)', 'A String 5', '432 Hz'])
        hear(45, 0, 1.1, 'note', 432)
        expect(strings()[1]!.classes.has('is-done')).toBe(true)
        // Another setting: the ticks, and what is being typed, stay.
        asked.length = heard.length = 0
        set('input', '500')
        modal.followSettings()
        expect([asked, heard, says('mp-tuner-problem') !== '']).toEqual([[], [], true])
        expect(strings()[1]!.classes.has('is-done')).toBe(true)
        expect(saved).toEqual([])
    })

    it('follows a sync of the precision at once: the button, the zone, the notes, the check', async () => {
        const { listen, hear, strings, pressed, draw, says, sync, modal, saved, root, set, state } =
            setUp({ tuning: 'seven-string' })
        const zone = (): string | undefined =>
            root.all((e) => e.cls === 'mp-tuner-scale')[0]!.attrs['--mp-tuner-zone']
        const follow = async (precision: 'normal' | 'fine'): Promise<void> => {
            // The tuning of the first tick is stored by then.
            await new Promise((done) => setTimeout(done, 0))
            sync({ precision })
            modal.followSettings()
            draw()
        }
        listen()
        hear(45, 4, 1.1)
        expect(strings()[2]!.classes.has('is-done')).toBe(true)
        await follow('fine')
        expect(pressed()).toContain('Fine (3 cents)')
        expect(pressed()).not.toContain('Normal (5 cents)')
        expect(zone()).toBe('3%')
        expect(says('mp-tuner-notes')).toBe('Fine is not reliable on B (string 7).')
        expect(strings()[2]!.classes.has('is-done')).toBe(false)
        hear(45, 4, 1.2)
        expect(says('mp-tuner-word')).toBe('►Too high')
        // Still so with other strings.
        set('select', 'standard')
        hear(45, 4, 1.2)
        expect(says('mp-tuner-word')).toBe('►Too high')
        await follow('normal')
        expect(zone()).toBe('5%')
        hear(45, 4, 1.2)
        expect(says('mp-tuner-word')).toBe('✓In tune')
        // Off, the next start has it.
        state('off', null)
        await follow('fine')
        listen()
        expect(pressed()).toContain('Fine (3 cents)')
        hear(45, 4, 1.2)
        expect(says('mp-tuner-word')).toBe('►Too high')
        expect(saved.filter((change) => change.precision)).toEqual([])
    })

    it('keeps your choice while it is on its way to the settings', async () => {
        const { listen, hear, press, pressed, disk, modal, sync, says, set, input } = setUp()
        listen()
        disk.slow = true
        press('Fine (3 cents)')
        // The settings still say Normal: the button and the check do not.
        set('select', 'drop-d')
        hear(45, 4, 1.2)
        expect(says('mp-tuner-word')).toBe('►Too high')
        // A sync in between is followed after it.
        sync({ reference: 442 })
        modal.followSettings()
        expect(pressed()).toContain('Fine (3 cents)')
        expect(input()).toBe('440')
        disk.store()
        await new Promise((done) => setTimeout(done, 0))
        expect(pressed()).toContain('Fine (3 cents)')
        expect(input()).toBe('442')
        // Closed, it follows nothing.
        modal.onClose()
        sync({ reference: 432 })
        expect(() => modal.followSettings()).not.toThrow()
    })

    it('draws only when something changed, once a frame, and not when it is closed', () => {
        const { listen, hear, draw, modal, asked, press } = setUp()
        listen()
        hear(0, 0, 1, 'quiet')
        hear(0, 0, 1, 'quiet')
        expect(draw()).toBe(false)
        hear(45, 0, 1.1)
        hear(45, 0.1, 0.1)
        hear(45, 0.1, 0.02)
        expect(draw()).toBe(false)
        // A frame still waits when the window closes.
        press('D String 4')
        expect(frames.size).toBe(1)
        modal.onClose()
        expect(frames.size).toBe(0)
        expect(asked.at(-1)).toBe('close')
    })

    it('tells a screen reader the string and the word once they have settled', () => {
        const { listen, hear, says } = setUp()
        listen()
        const spoken = (): string => says('mp-sr-only')
        hear(45, -30, 0.6)
        expect(spoken()).toBe('')
        hear(45, -28, 1)
        expect(spoken()).toBe('A (string 5): Too low.')
        hear(45, 0, 1.1)
        expect(spoken()).toBe('A (string 5): In tune. Next: E (string 6)')
        hear(45, 250, 1.5)
        expect(spoken()).toBe('Which string? Heard: C')
        // A new pluck: the line is empty first, or the same words would be no news.
        hear(0, 0, 0.1, 'attack')
        expect(spoken()).toBe('')
        hear(45, 250, 1.5)
        expect(spoken()).toBe('Which string? Heard: C')
    })

    it('has a live line for a screen reader, hides the needle from it, and starts it empty', () => {
        const { state, listen, hear, says, root } = setUp()
        const row = root.all((e) => e.cls === 'mp-tuner-strings')[0]!
        listen()
        expect(row.classes.has('is-listening')).toBe(true)
        expect(root.all((e) => e.cls === 'mp-sr-only')[0]!.attrs['role']).toBe('status')
        expect(root.all((e) => e.cls === 'mp-tuner-scale')[0]!.attrs['aria-hidden']).toBe('true')
        hear(45, -30, 1.5)
        expect(says('mp-sr-only')).not.toBe('')
        state('off', null)
        expect(row.classes.has('is-listening')).toBe(false)
        listen()
        expect(says('mp-sr-only')).toBe('')
    })

    it('speaks French, with the note names of the reader', () => {
        setLanguage('fr')
        try {
            const { listen, hear, says, press, draw } = setUp()
            listen()
            expect(says('mp-tuner-title')).toBe('Jouez une corde')
            hear(45, -30, 0.5)
            // All of it is about the string: la corde.
            expect(says('mp-tuner-word')).toBe('◄Trop basse')
            expect(says('mp-tuner-heard')).toBe('Entendu : A')
            hear(45, 30, 0.5)
            expect(says('mp-tuner-word')).toBe('►Trop haute')
            hear(45, 0, 1.1)
            expect(says('mp-tuner-word')).toBe('✓Accordée')
            expect(says('mp-sr-only')).toBe('A (corde 5) : Accordée. Ensuite : E (corde 6)')
            press('Écouter A (corde 5)')
            draw()
            expect(says('mp-tuner-advice')).toBe('La corde sonne.')
        } finally {
            setLanguage('en')
        }
    })
})
