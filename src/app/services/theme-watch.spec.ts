import { describe, expect, it } from 'bun:test'
import { onNextStyleChange } from './theme-watch'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

/** A document whose MutationObserver records what it watches; `change()` reports a change. */
function page() {
    const watched: [string, MutationObserverInit][] = []
    let callback: (() => void) | null = null
    let on = false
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
            }
        }
    }
    return {
        doc: fake<Document>(doc),
        watched,
        on: () => on,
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
        const { doc, on, change } = page()
        const runs: number[] = []
        const stop = onNextStyleChange(doc, () => runs.push(1))
        stop()
        change()
        expect([runs, on()]).toEqual([[], false])
    })

    it('does nothing in a document without MutationObserver', () => {
        const runs: number[] = []
        const stop = onNextStyleChange(fake<Document>({ defaultView: null }), () => runs.push(1))
        stop()
        expect(runs).toEqual([])
    })
})
