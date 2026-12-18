import { describe, expect, it } from 'bun:test'
import { textTabView } from './text-tab-view'

/** What happened to the elements, in order: shown, hidden, focused, full screen left. */
const events: string[] = []

/**
 * The page the blocks are in, with the browser's full screen: `fullscreenElement` is set by a
 * test; `exitFullscreen` clears it and fires `fullscreenchange` when the test says (`settle`).
 */
const page = {
    fullscreenElement: null as El | null,
    listeners: [] as (() => void)[],
    exiting: null as (() => void) | null,
    addEventListener(_type: 'fullscreenchange', listener: () => void): void {
        this.listeners.push(listener)
    },
    removeEventListener(_type: 'fullscreenchange', listener: () => void): void {
        this.listeners = this.listeners.filter((l) => l !== listener)
    },
    exitFullscreen(): Promise<void> {
        events.push('exit full screen')
        return new Promise((resolve) => {
            this.exiting = () => {
                this.fullscreenElement = null
                for (const listener of [...this.listeners]) listener()
                resolve()
            }
        })
    },
    /** The browser has left full screen. */
    settle(): void {
        this.exiting?.()
        this.exiting = null
    }
}

/** An element with the Obsidian helpers the view uses (no DOM in these tests). */
class El {
    children: El[] = []
    parent: El | null = null
    shown = true
    title = ''
    readonly attrs: Record<string, string> = {}
    private readonly listeners: Record<string, ((event: unknown) => void)[]> = {}
    /** Its classes, which the library changes (`mn-fullscreen`). */
    readonly classes: Set<string>

    constructor(
        readonly tag: string,
        readonly cls = '',
        readonly text = ''
    ) {
        this.classes = new Set(cls.split(' ').filter(Boolean))
    }

    get classList(): { contains: (cls: string) => boolean } {
        return { contains: (cls) => this.classes.has(cls) }
    }

    private add(el: El): El {
        el.parent = this
        this.children.push(el)
        return el
    }
    createEl(tag: string, options: { cls?: string; text?: string } = {}): El {
        return this.add(new El(tag, options.cls, options.text))
    }
    createDiv(options: { cls?: string } = {}): El {
        return this.add(new El('div', options.cls))
    }
    createSpan(options: { cls?: string; text?: string } = {}): El {
        return this.add(new El('span', options.cls, options.text))
    }
    get parentElement(): El | null {
        return this.parent
    }
    get ownerDocument(): typeof page {
        return page
    }
    contains(other: El): boolean {
        return other === this || this.children.some((child) => child.contains(other))
    }
    remove(): void {
        if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this)
        this.parent = null
    }
    insertAdjacentElement(_where: 'afterend', el: El): El {
        el.remove()
        const siblings = this.parent!.children
        siblings.splice(siblings.indexOf(this) + 1, 0, el)
        el.parent = this.parent
        return el
    }
    insertBefore(el: El, before: El | null): El {
        el.remove()
        const at = before ? this.children.indexOf(before) : -1
        this.children.splice(at < 0 ? this.children.length : at, 0, el)
        el.parent = this
        return el
    }
    querySelector(selector: string): El | null {
        for (const child of this.children) {
            if (child.classes.has(selector.slice(1))) return child
            const found = child.querySelector(selector)
            if (found) return found
        }
        return null
    }
    setAttribute(name: string, value: string): void {
        this.attrs[name] = value
    }
    toggle(show: boolean): void {
        this.shown = show
        events.push(`${show ? 'show' : 'hide'} ${this.cls}`)
    }
    focus(): void {
        events.push(`focus ${this.cls}`)
    }
    addEventListener(type: string, listener: (event: unknown) => void): void {
        ;(this.listeners[type] ??= []).push(listener)
    }
    click(): void {
        for (const listener of this.listeners['click'] ?? [])
            listener({ preventDefault: () => {}, stopPropagation: () => {} })
    }
    find(cls: string): El {
        return this.querySelector(`.${cls}`)!
    }
}

/** A drawn tab block in its container: the library's element, its bar, its view control. */
function drawnBlock(views = true, settings = false) {
    const container = new El('div')
    const el = container.createDiv({ cls: 'mn-tab' })
    el.createDiv({ cls: 'mn-tab-surface' })
    const bar = el.createDiv({ cls: 'mn-play mn-tab-bar' })
    bar.createEl('button', { text: 'Play' })
    // music-notation 0.28.0: the Settings button, whose panel holds the view control.
    if (settings) bar.createEl('button', { cls: 'mn-settings-button mn-tab-settings' })
    if (views) {
        const group = bar.createSpan({ cls: 'mn-tab-views' })
        for (const text of ['Tab', 'Score', 'Both']) group.createEl('button', { text })
        group.createEl('button', { cls: 'mn-tab-keep', text: 'Keep this view' })
    }
    bar.createSpan({ cls: 'mn-tab-time' })
    return { container, el, bar }
}

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

const view = (el: El, options: Partial<Parameters<typeof textTabView>[1]> = {}) =>
    textTabView(fake<HTMLElement>(el), {
        text: 'e|---0---|',
        language: 'tab',
        edit: null,
        drawn: true,
        ...options
    })

describe('textTabView (#84)', () => {
    it('adds Text to the view control, then the guessed rhythm and Edit as alphaTex', () => {
        const { el, bar } = drawnBlock()
        view(el, { edit: () => {} })
        expect(bar.find('mn-tab-views').children.map((c) => c.text)).toEqual([
            'Tab',
            'Score',
            'Both',
            'Text',
            'Keep this view'
        ])
        expect(bar.children.map((c) => c.cls || c.text)).toEqual([
            'Play',
            'mn-tab-views',
            'mn-tab-time',
            'mp-tab-guessed',
            'mp-tab-edit'
        ])
        expect(bar.find('mp-tab-guessed').text).toBe('Rhythm guessed from the tab')
        // Drums have no view control: Text goes at the end.
        const drums = drawnBlock(false)
        view(drums.el)
        expect(drums.bar.children.map((c) => c.cls || c.text).slice(-2)).toEqual([
            'mp-tab-show-text',
            'mp-tab-guessed'
        ])
    })

    it('switches between the tablature and the text, both ways', () => {
        const { container, el, bar } = drawnBlock()
        const shown: boolean[] = []
        const edits: number[] = []
        const v = view(el, { edit: () => edits.push(1), onShow: (text) => shown.push(text) })
        const panel = container.find('mp-tab-text')
        // The panel comes right after the drawing, hidden.
        expect(container.children).toEqual([el, panel])
        expect([el.shown, panel.shown, v.showingText]).toEqual([true, false, false])
        bar.find('mp-tab-show-text').click()
        expect([el.shown, panel.shown, v.showingText]).toEqual([false, true, true])
        expect(panel.find('language-tab').text).toBe('e|---0---|')
        expect(panel.find('mp-tab-actions').children.map((c) => c.text)).toEqual([
            'Show as tab',
            'Edit as alphaTex'
        ])
        panel.find('mp-tab-convert').click()
        expect(edits).toEqual([1])
        panel.find('mp-tab-show-tab').click()
        expect([el.shown, panel.shown]).toEqual([true, false])
        expect(shown).toEqual([true, false])
        v.remove()
        expect(container.children).toEqual([el])
    })

    it('moves the focus from Text to Show as tab before the drawing hides', () => {
        // Text sits in the library's settings panel, inside the drawing: hidden with it, it
        // would keep a focus that no key can reach, and the panel would stay open.
        const { el, bar } = drawnBlock()
        view(el)
        events.length = 0
        bar.find('mp-tab-show-text').click()
        expect(events).toEqual(['show mp-tab-text', 'focus mp-tab-show-tab', 'hide mn-tab'])
        // Shown from the plugin (the text was showing before a redraw): the focus stays.
        const again = drawnBlock()
        const v = view(again.el)
        events.length = 0
        v.show(true)
        expect(events).toEqual(['show mp-tab-text', 'hide mn-tab'])
    })

    it('calls the closePanels it is given before the text shows on a click of Text, not on a redraw', () => {
        // The order and the call only: closePanels here is a stand-in, not the library's. The
        // library's closes whichever panel is open, Settings or Tracks (music-notation 0.29.0):
        // the attribute closes only the panel Text is in, and the Tracks panel of a tab with
        // several tracks would stay open, hidden with the drawing.
        const { el, bar } = drawnBlock(false)
        view(el, { closePanels: () => events.push('close panels') })
        events.length = 0
        bar.find('mp-tab-show-text').click()
        expect(events).toEqual([
            'close panels',
            'show mp-tab-text',
            'focus mp-tab-show-tab',
            'hide mn-tab'
        ])
        // Shown from the plugin (a redraw while the text showed): no panel to close.
        const again = drawnBlock()
        const v = view(again.el, { closePanels: () => events.push('close panels') })
        events.length = 0
        v.show(true)
        expect(events).toEqual(['show mp-tab-text', 'hide mn-tab'])
    })

    it('leaves the browser full screen before Text hides the drawing', async () => {
        // The drawing hidden while it is the full screen element kept the window in full
        // screen, with Show as tab out of reach of clicks and keys, until Escape.
        const { el, bar } = drawnBlock(true, true)
        const shown: boolean[] = []
        const v = view(el, { onShow: (text) => shown.push(text) })
        page.fullscreenElement = el
        // The library's own handler, on the page before the click: puts the block back.
        const library = () => events.push('library leaves full screen')
        page.addEventListener('fullscreenchange', library)
        events.length = 0
        bar.find('mp-tab-show-text').click()
        // Nothing hides while the browser leaves full screen.
        expect(events).toEqual(['exit full screen'])
        expect([el.shown, v.showingText, shown]).toEqual([true, false, []])
        page.settle()
        await Promise.resolve()
        expect(events).toEqual([
            'exit full screen',
            'library leaves full screen',
            'show mp-tab-text',
            'focus mp-tab-show-tab',
            'hide mn-tab'
        ])
        expect([el.shown, v.showingText, shown]).toEqual([false, true, [true]])
        // Done once: its listener is gone.
        expect(page.listeners).toEqual([library])
        page.removeEventListener('fullscreenchange', library)
    })

    it('leaves alone a full screen that is not the drawing (another block)', () => {
        const { el, bar } = drawnBlock()
        view(el)
        page.fullscreenElement = drawnBlock().el
        events.length = 0
        bar.find('mp-tab-show-text').click()
        expect(events).toEqual(['show mp-tab-text', 'focus mp-tab-show-tab', 'hide mn-tab'])
        page.fullscreenElement = null
    })

    /**
     * Puts the block in the library's full screen (music-notation 0.28.1, `fullScreenControl`):
     * the class `mn-fullscreen`, and its Full screen button in the bar, whose click runs
     * `leave()`: the class goes, the focus goes to the button, and in the browser's mode
     * (`browser`) it asks the page to leave that full screen.
     */
    const inLibraryFullScreen = (el: El, bar: El, browser: boolean) => {
        el.classes.add('mn-fullscreen')
        const full = bar.createEl('button', { cls: 'mn-tab-full mn-play-full' })
        full.addEventListener('click', () => {
            if (!el.classes.delete('mn-fullscreen')) return
            events.push('library leaves full screen')
            full.focus()
            if (browser && page.fullscreenElement === el) void page.exitFullscreen()
        })
        if (browser) page.fullscreenElement = el
    }

    it("ends the library's covering full screen through its button before Text (an iPhone)", () => {
        // Hidden while the library still covered the window, the block kept its placeholder
        // above the text, Space played it, and Show as tab brought it back covering the window.
        const { el, bar } = drawnBlock(true, true)
        const shown: boolean[] = []
        const v = view(el, { onShow: (text) => shown.push(text) })
        inLibraryFullScreen(el, bar, false)
        events.length = 0
        bar.find('mp-tab-show-text').click()
        // At once: nothing to wait for.
        expect(events).toEqual([
            'library leaves full screen',
            'focus mn-tab-full mn-play-full',
            'show mp-tab-text',
            'focus mp-tab-show-tab',
            'hide mn-tab'
        ])
        expect([el.classList.contains('mn-fullscreen'), v.showingText, shown]).toEqual([
            false,
            true,
            [true]
        ])
        expect(page.listeners).toEqual([])
        // Show as tab brings back a block in the note.
        events.length = 0
        el.parentElement!.find('mp-tab-show-tab').click()
        expect(el.classList.contains('mn-fullscreen')).toBe(false)
        expect(events).toEqual([
            'show mn-tab',
            'focus mn-settings-button mn-tab-settings',
            'hide mp-tab-text'
        ])
    })

    it("ends the browser's full screen through the library's button, then shows the text", () => {
        const { el, bar } = drawnBlock(true, true)
        const v = view(el)
        inLibraryFullScreen(el, bar, true)
        events.length = 0
        bar.find('mp-tab-show-text').click()
        expect(events).toEqual([
            'library leaves full screen',
            'focus mn-tab-full mn-play-full',
            'exit full screen'
        ])
        expect(v.showingText).toBe(false)
        page.settle()
        expect(events.slice(3)).toEqual([
            'show mp-tab-text',
            'focus mp-tab-show-tab',
            'hide mn-tab'
        ])
        expect([
            el.classList.contains('mn-fullscreen'),
            page.fullscreenElement,
            v.showingText
        ]).toEqual([false, null, true])
        expect(page.listeners).toEqual([])
    })

    it('gives the focus to the bar after Show as tab: Settings, else Text (#165)', () => {
        // Show as tab hides itself: the focus would fall to the page body.
        const { el, bar } = drawnBlock(true, true)
        view(el)
        bar.find('mp-tab-show-text').click()
        events.length = 0
        el.parentElement!.find('mp-tab-show-tab').click()
        expect(events).toEqual([
            'show mn-tab',
            'focus mn-settings-button mn-tab-settings',
            'hide mp-tab-text'
        ])
        // A bar without Settings (drums, or an older library): Text, in the bar.
        const drums = drawnBlock(false)
        view(drums.el)
        drums.bar.find('mp-tab-show-text').click()
        events.length = 0
        drums.el.parentElement!.find('mp-tab-show-tab').click()
        expect(events).toEqual(['show mn-tab', 'focus mp-tab-show-text', 'hide mp-tab-text'])
        // Shown from the plugin: the focus stays where it is.
        const again = drawnBlock(true, true)
        const v = view(again.el)
        v.show(true)
        events.length = 0
        v.show(false)
        expect(events).toEqual(['show mn-tab', 'hide mp-tab-text'])
    })

    it('lets the library close its settings panel on a click of Text (music-notation #201)', () => {
        // Without it the panel closed only when the focus left it: never on a touch tap that
        // gives no focus, nor in a window without the focus.
        const { el, bar } = drawnBlock(true, true)
        view(el, { edit: () => {} })
        // The attribute on the Text button itself, by the name music-notation reads.
        expect(bar.find('mp-tab-show-text').attrs).toEqual({ 'data-mn-close-settings': '' })
        // Only Text: the other buttons stay outside the panel.
        expect(bar.find('mp-tab-edit').attrs).toEqual({})
        expect(el.parentElement!.find('mp-tab-show-tab').attrs).toEqual({})
        // The focus still moves to Show as tab (the library chooses no place for it).
        events.length = 0
        bar.find('mp-tab-show-text').click()
        expect(events).toEqual(['show mp-tab-text', 'focus mp-tab-show-tab', 'hide mn-tab'])
    })

    it("shows the text with no way back when alphaTab couldn't draw it", () => {
        const { container, el, bar } = drawnBlock()
        const v = view(el, { drawn: false, edit: () => {} })
        const panel = container.find('mp-tab-text')
        expect([el.shown, panel.shown, v.showingText]).toEqual([false, true, true])
        expect(panel.find('mp-tab-actions').children.map((c) => c.text)).toEqual([
            'Edit as alphaTex'
        ])
        expect(bar.querySelector('.mp-tab-show-text')).toBeNull()
    })

    it('has no Edit as alphaTex without a note to change (a canvas card)', () => {
        const { container, el, bar } = drawnBlock()
        view(el)
        expect(bar.querySelector('.mp-tab-edit')).toBeNull()
        expect(container.querySelector('.mp-tab-convert')).toBeNull()
    })
})
