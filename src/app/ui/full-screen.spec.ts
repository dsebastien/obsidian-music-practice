import { describe, expect, it } from 'bun:test'
import { REFOCUS_MS, fullScreenOf, leaveFullScreen, refocusWhenBack } from './full-screen'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

/** A document with the browser's full screen; `refuse` makes `exitFullscreen` reject. */
function page(refuse = false) {
    const calls: string[] = []
    let listeners: (() => void)[] = []
    const doc = {
        fullscreenElement: null as unknown,
        addEventListener: (_type: string, listener: () => void) => listeners.push(listener),
        removeEventListener: (_type: string, listener: () => void) => {
            listeners = listeners.filter((l) => l !== listener)
        },
        exitFullscreen: () => {
            calls.push('exit')
            return refuse ? Promise.reject(new Error('refused')) : Promise.resolve()
        }
    }
    /** The browser fires fullscreenchange, with `now` as the full screen element. */
    const change = (now: unknown) => {
        doc.fullscreenElement = now
        for (const listener of [...listeners]) listener()
    }
    return { doc, calls, change, listeners: () => listeners }
}

/** An element of `doc`, holding `inside`, with no library full screen. */
const element = (doc: unknown, inside: unknown[] = []) => {
    const el = {
        ownerDocument: doc,
        contains: (other: unknown) => other === el || inside.includes(other),
        classList: { contains: () => false },
        querySelector: () => null
    }
    return fake<HTMLElement>(el)
}

/**
 * The library's block, in its full screen (music-notation 0.28.1, `fullScreenControl`): the class
 * `mn-fullscreen` while on, and its Full screen button, whose click runs `leave()`: the class
 * goes, and in the browser's mode (`browser`) it asks its document to leave that full screen.
 */
function libraryBlock(p: ReturnType<typeof page>, browser: boolean) {
    const classes = new Set(['mn-tab', 'mn-fullscreen'])
    const clicks: string[] = []
    const button = {
        click: () => {
            clicks.push('library button')
            if (!classes.has('mn-fullscreen')) return
            classes.delete('mn-fullscreen')
            if (browser && p.doc.fullscreenElement === el) void p.doc.exitFullscreen()
        }
    }
    const el = {
        ownerDocument: p.doc,
        contains: (other: unknown) => other === el,
        classList: { contains: (cls: string) => classes.has(cls) },
        querySelector: (selector: string) => (selector === '.mn-tab-full' ? button : null)
    }
    if (browser) p.doc.fullscreenElement = el
    return { el: fake<HTMLElement>(el), clicks, on: () => classes.has('mn-fullscreen') }
}

describe('fullScreenOf', () => {
    it("is the element's document when it, or an element in it, is in full screen", () => {
        const { doc } = page()
        const child = {}
        const el = element(doc, [child])
        expect(fullScreenOf(el)).toBeNull()
        doc.fullscreenElement = el
        expect(fullScreenOf(el)).toBe(fake<Document>(doc))
        doc.fullscreenElement = child
        expect(fullScreenOf(el)).toBe(fake<Document>(doc))
        doc.fullscreenElement = {}
        expect(fullScreenOf(el)).toBeNull()
    })
})

describe('leaveFullScreen', () => {
    it('runs at once when the element is not in full screen', () => {
        const { doc, calls } = page()
        const runs: boolean[] = []
        leaveFullScreen(element(doc), (left) => runs.push(left))
        expect([calls, runs]).toEqual([[], [false]])
    })

    it('leaves full screen in its own document, then runs once', () => {
        const { doc, calls, change, listeners } = page()
        const el = element(doc)
        doc.fullscreenElement = el
        const runs: boolean[] = []
        leaveFullScreen(el, (left) => runs.push(left))
        expect([calls, runs]).toEqual([['exit'], []])
        // Another change that keeps it in full screen: still waits.
        change(el)
        expect(runs).toEqual([])
        change(null)
        expect(runs).toEqual([true])
        expect(listeners()).toEqual([])
        change(null)
        expect(runs).toEqual([true])
    })

    it('runs anyway when the browser refuses to leave', async () => {
        const { doc } = page(true)
        const el = element(doc)
        doc.fullscreenElement = el
        const runs: boolean[] = []
        leaveFullScreen(el, (left) => runs.push(left))
        await Promise.resolve()
        await Promise.resolve()
        expect(runs).toEqual([true])
    })

    it("ends the library's covering mode through its own button, at once", () => {
        // No browser full screen (an iPhone's web view): the library's block covers the window.
        // Hidden while on, it kept its placeholder and Space, and came back covering the window.
        const p = page()
        const block = libraryBlock(p, false)
        const runs: boolean[] = []
        leaveFullScreen(block.el, (left) => {
            runs.push(left)
            // The library has left when the text shows.
            expect(block.on()).toBe(false)
        })
        expect([block.clicks, runs, p.calls, p.listeners()]).toEqual([
            ['library button'],
            [true],
            [],
            []
        ])
    })

    it("ends the browser's mode through the library's button, then waits for the browser", () => {
        const p = page()
        const block = libraryBlock(p, true)
        const runs: boolean[] = []
        leaveFullScreen(block.el, (left) => runs.push(left))
        // The library's leave() asked the browser, once; nothing shows before the browser left.
        expect([block.clicks, block.on(), p.calls, runs]).toEqual([
            ['library button'],
            false,
            ['exit'],
            []
        ])
        p.change(null)
        expect(runs).toEqual([true])
        expect(p.listeners()).toEqual([])
    })

    it("leaves alone the library's button of a block that is not in full screen", () => {
        const p = page()
        const block = libraryBlock(p, false)
        block.el.querySelector<HTMLElement>('.mn-tab-full')!.click()
        block.clicks.length = 0
        const runs: boolean[] = []
        leaveFullScreen(block.el, (left) => runs.push(left))
        // A click there would have put it in full screen.
        expect([block.clicks, runs, p.calls]).toEqual([[], [false], []])
    })
})

/**
 * A button in a section of the note: the section can be taken out of the page and put back
 * (`detach`, `attach`), as Obsidian's reading view does when the window resizes or when the
 * reader scrolls a long note. `onNodeInserted` keeps its listener for every insertion unless
 * asked for once, as Obsidian's does. The page's clock moves with `wait`.
 */
function sectionButton() {
    const events: string[] = []
    let now = 0
    let timers: { at: number; run: () => void; id: number }[] = []
    let ids = 0
    const doc = {
        activeElement: null as unknown,
        body: { name: 'body' },
        defaultView: {
            setTimeout: (run: () => void, ms: number) => {
                timers.push({ at: now + ms, run, id: ++ids })
                return ids
            },
            clearTimeout: (id: number) => {
                timers = timers.filter((t) => t.id !== id)
            }
        }
    }
    let focusout: ((event: { relatedTarget: unknown }) => void) | null = null
    let inserted: { listener: () => void; once: boolean }[] = []
    const button = {
        ownerDocument: doc,
        isConnected: true,
        addEventListener: (
            _type: string,
            listener: (event: { relatedTarget: unknown }) => void
        ) => {
            focusout = listener
        },
        removeEventListener: () => {
            focusout = null
        },
        onNodeInserted: (listener: () => void, once = false) => {
            const entry = { listener, once }
            inserted.push(entry)
            return () => {
                inserted = inserted.filter((e) => e !== entry)
            }
        },
        focus: () => {
            events.push('focus')
            doc.activeElement = button
        }
    }
    const blur = (to: unknown) => {
        doc.activeElement = to ?? doc.body
        focusout?.({ relatedTarget: to })
    }
    return {
        button: fake<HTMLElement>(button),
        doc,
        events,
        /** Whether it still listens to the focus, to insertions, or has a timer. */
        watching: () => focusout !== null || inserted.length > 0 || timers.length > 0,
        detach: async () => {
            button.isConnected = false
            blur(null)
            await Promise.resolve()
        },
        attach: () => {
            button.isConnected = true
            for (const entry of [...inserted]) {
                if (entry.once) inserted = inserted.filter((e) => e !== entry)
                entry.listener()
            }
        },
        /** The page's clock moves `ms` on. */
        wait: (ms: number) => {
            now += ms
            for (const t of timers.filter((t) => t.at <= now)) {
                timers = timers.filter((other) => other !== t)
                t.run()
            }
        },
        blur
    }
}

describe('refocusWhenBack', () => {
    it('gives the focus back when its section comes back and the focus fell to the body', async () => {
        const s = sectionButton()
        refocusWhenBack(s.button)
        s.wait(300)
        await s.detach()
        expect(s.events).toEqual([])
        s.attach()
        expect(s.events).toEqual(['focus'])
        // Once: it watches no more, not even the time limit.
        expect(s.watching()).toBe(false)
    })

    it('gives the focus back once: a later re-layout leaves it where it is', async () => {
        // The reader scrolls the note: the reading view takes the section out and puts it back,
        // and the focus is on the body. Show as tab must not take it: Space would press it.
        const s = sectionButton()
        refocusWhenBack(s.button)
        await s.detach()
        s.attach()
        s.events.length = 0
        await s.detach()
        s.attach()
        expect(s.events).toEqual([])
    })

    it('ends after REFOCUS_MS: a re-layout after that leaves the focus on the body', async () => {
        const s = sectionButton()
        refocusWhenBack(s.button)
        s.wait(REFOCUS_MS - 1)
        expect(s.watching()).toBe(true)
        s.wait(1)
        expect(s.watching()).toBe(false)
        await s.detach()
        s.attach()
        expect(s.events).toEqual([])
    })

    it('ends after REFOCUS_MS also when the section is out of the page then', async () => {
        const s = sectionButton()
        refocusWhenBack(s.button)
        s.wait(200)
        await s.detach()
        s.wait(REFOCUS_MS)
        expect(s.watching()).toBe(false)
        s.attach()
        expect(s.events).toEqual([])
    })

    it('leaves a focus that another element took meanwhile', async () => {
        const s = sectionButton()
        refocusWhenBack(s.button)
        await s.detach()
        s.doc.activeElement = { name: 'other' }
        s.attach()
        expect(s.events).toEqual([])
        expect(s.watching()).toBe(false)
    })

    it('ends at a move to another element, or a loss with the button on the page', async () => {
        const moved = sectionButton()
        refocusWhenBack(moved.button)
        moved.blur({ name: 'other' })
        expect(moved.watching()).toBe(false)
        const clicked = sectionButton()
        refocusWhenBack(clicked.button)
        clicked.blur(null)
        await Promise.resolve()
        expect(clicked.watching()).toBe(false)
        clicked.attach()
        expect(clicked.events).toEqual([])
    })
})
