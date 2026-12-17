import { describe, expect, it } from 'bun:test'
import { fullScreenOf, leaveFullScreen, refocusWhenBack } from './full-screen'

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

/** An element of `doc`, holding `inside`. */
const element = (doc: unknown, inside: unknown[] = []) => {
    const el = {
        ownerDocument: doc,
        contains: (other: unknown) => other === el || inside.includes(other)
    }
    return fake<HTMLElement>(el)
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
})

/**
 * A button in a section of the note: the section can be taken out of the page and put back
 * (`detach`, `attach`), as Obsidian's reading view does when the window resizes.
 */
function sectionButton() {
    const events: string[] = []
    const doc = { activeElement: null as unknown, body: { name: 'body' } }
    let focusout: ((event: { relatedTarget: unknown }) => void) | null = null
    let inserted: (() => void) | null = null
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
        onNodeInserted: (listener: () => void) => {
            inserted = listener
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
        watching: () => focusout !== null,
        detach: async () => {
            button.isConnected = false
            blur(null)
            await Promise.resolve()
        },
        attach: () => {
            button.isConnected = true
            inserted?.()
        },
        blur
    }
}

describe('refocusWhenBack', () => {
    it('gives the focus back when its section comes back and the focus fell to the body', async () => {
        const s = sectionButton()
        refocusWhenBack(s.button)
        await s.detach()
        expect(s.events).toEqual([])
        s.attach()
        expect(s.events).toEqual(['focus'])
        // Once: it watches no more.
        expect(s.watching()).toBe(false)
    })

    it('leaves a focus that another element took meanwhile', async () => {
        const s = sectionButton()
        refocusWhenBack(s.button)
        await s.detach()
        s.doc.activeElement = { name: 'other' }
        s.attach()
        expect(s.events).toEqual([])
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
        clicked.attach()
        expect(clicked.events).toEqual([])
    })
})
