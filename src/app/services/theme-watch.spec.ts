import { describe, expect, it } from 'bun:test'
import { onNextStyleChange } from './theme-watch'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

/** A document whose MutationObserver records what it watches; `change()` reports a change. */
function page() {
    const watched: [string, MutationObserverInit][] = []
    let callback: (() => void) | null = null
    let on = false
    let hide: (() => void)[] = []
    const body = { name: 'body' }
    const head = { name: 'head' }
    const doc = {
        body,
        head,
        defaultView: {
            MutationObserver: class {
                constructor(run: () => void) {
                    callback = run
                }
                observe(target: { name: string }, options: MutationObserverInit) {
                    on = true
                    watched.push([target.name, options])
                }
                disconnect() {
                    on = false
                }
            },
            addEventListener: (type: string, listener: () => void) => {
                if (type === 'pagehide') hide.push(listener)
            },
            removeEventListener: (_type: string, listener: () => void) => {
                hide = hide.filter((l) => l !== listener)
            }
        }
    }
    return {
        doc: fake<Document>(doc),
        watched,
        on: () => on,
        /** The window closes. */
        close: () => {
            for (const listener of [...hide]) listener()
        },
        hideListeners: () => hide.length,
        change: () => {
            if (on) callback?.()
        }
    }
}

describe('onNextStyleChange', () => {
    it("watches the body's class and style and the head's style sheets, once", () => {
        const { doc, watched, on, change } = page()
        const runs: number[] = []
        onNextStyleChange(doc, () => runs.push(1))
        expect(watched).toEqual([
            ['body', { attributes: true, attributeFilter: ['class', 'style'] }],
            ['head', { attributes: true, childList: true, subtree: true, characterData: true }]
        ])
        change()
        change()
        expect(runs).toEqual([1])
        expect(on()).toBe(false)
    })

    it('stops waiting when asked', () => {
        const { doc, on, change, hideListeners } = page()
        const runs: number[] = []
        const ends: number[] = []
        const stop = onNextStyleChange(
            doc,
            () => runs.push(1),
            () => ends.push(1)
        )
        stop()
        stop()
        change()
        expect([runs, on(), hideListeners(), ends]).toEqual([[], false, 0, [1]])
    })

    it('stops waiting when its window closes, so that its page is not kept', () => {
        const { doc, on, change, close, hideListeners } = page()
        const runs: number[] = []
        const ends: number[] = []
        onNextStyleChange(
            doc,
            () => runs.push(1),
            () => ends.push(1)
        )
        expect([on(), hideListeners()]).toEqual([true, 1])
        close()
        change()
        expect([runs, on(), hideListeners(), ends]).toEqual([[], false, 0, [1]])
    })

    it('says it ended once it ran, and lets go of the window', () => {
        const { doc, change, hideListeners } = page()
        const order: string[] = []
        onNextStyleChange(
            doc,
            () => order.push('run'),
            () => order.push('ended')
        )
        change()
        expect([order, hideListeners()]).toEqual([['ended', 'run'], 0])
    })

    it('does nothing in a document without MutationObserver', () => {
        const runs: number[] = []
        const stop = onNextStyleChange(fake<Document>({ defaultView: null }), () => runs.push(1))
        stop()
        expect(runs).toEqual([])
    })
})
