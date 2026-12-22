import { describe, expect, it, mock } from 'bun:test'
import * as obsidian from 'obsidian'
import type { App } from 'obsidian'
import type { GuitarSound } from '../domain/playback'
import type { TunerSettings } from '../domain/tuner'
import { setLanguage } from '../i18n/i18n'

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

/** An element with the Obsidian helpers the window uses (no DOM in these tests). */
class El {
    children: El[] = []
    value = ''
    focused = 0
    isConnected = true
    readonly attrs: Record<string, string>
    readonly win = {}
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
    addClass(): void {}
    empty(): void {
        this.children = []
    }
    focus(): void {
        this.focused++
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

function setUp(settings: TunerSettings = { reference: 440, tuning: 'standard' }, left = false) {
    const heard: string[] = []
    const saved: Partial<TunerSettings>[] = []
    const opener = new El('button')
    const sound = { volume: 0.8, guitar: 'steel' as GuitarSound, broken: false, newer: false }
    let closed = 0
    const modal = new TunerModal(
        fake<App>({}),
        {
            settings: () => settings,
            save: (change) => {
                saved.push(change)
                return Promise.resolve()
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
            })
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
    const press = (name: string): void => root.all((e) => e.text === name)[0]!.fire('click')
    const pressed = (): string[] =>
        root.all((e) => e.attrs['aria-pressed'] === 'true').map((e) => e.text)
    const set = (tag: string, value: string): void => {
        const el = root.all((e) => e.tag === tag)[0]!
        el.value = value
        el.fire('change')
    }
    const input = (): string => root.all((e) => e.tag === 'input')[0]!.value
    const says = (cls: string): string => root.all((e) => e.cls === cls)[0]!.text
    return {
        modal,
        root,
        heard,
        saved,
        opener,
        sound,
        strings,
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
