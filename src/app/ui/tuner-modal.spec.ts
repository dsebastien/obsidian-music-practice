import { describe, expect, it } from 'bun:test'
import type { App } from 'obsidian'
import type { TunerSettings } from '../domain/tuner'
import { TunerModal } from './tuner-modal'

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
            tone: () => ({
                play: (midi, reference) => heard.push(`play ${midi} ${reference}`),
                stop: () => heard.push('stop'),
                setReference: (reference) => heard.push(`reference ${reference}`),
                setVolume: (volume) => heard.push(`volume ${volume}`),
                destroy: () => heard.push('destroy')
            })
        },
        fake<HTMLElement>(opener),
        () => closed++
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
        expect(saved).toEqual([{ tuning: 'standard' }, { tuning: 'ukulele' }])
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
    })
})
