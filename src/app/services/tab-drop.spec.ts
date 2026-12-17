import { describe, expect, it } from 'bun:test'
import { DROP_LIMIT_MS, PING_WIDTH, dropTab } from './tab-drop'
import type { Later } from './tab-drop'
import type { TabResult } from '@dsebastien/music-notation/tab'

type Ready = Awaited<TabResult['ready']>

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

/** An alphaTab event: the test fires it; `listeners` counts who listens. */
function emitter() {
    const listeners = new Set<() => void>()
    return {
        listeners,
        on: (run: () => void) => {
            listeners.add(run)
            return () => listeners.delete(run)
        },
        fire: () => {
            for (const run of [...listeners]) run()
        }
    }
}

/** alphaTab's API, with its renderer: its width, its render calls and its events. */
function alphaTab(useWorkers = true) {
    const events = {
        preRender: emitter(),
        partialLayoutFinished: emitter(),
        partialRenderFinished: emitter(),
        renderFinished: emitter(),
        postRenderFinished: emitter(),
        error: emitter()
    }
    const renderer = { width: 0, renders: [] as number[], ...events }
    const api = {
        settings: { core: { useWorkers } },
        renderer: {
            ...events,
            get width() {
                return renderer.width
            },
            set width(value: number) {
                renderer.width = value
            },
            render: () => renderer.renders.push(renderer.width)
        }
    }
    const listening = () => Object.values(events).reduce((n, event) => n + event.listeners.size, 0)
    return { api, renderer, events, listening }
}

/** A drawing whose `ready` settles when the test says, with an alphaTab API or none yet. */
function drawing(api: unknown = alphaTab().api) {
    let settle: (value: Ready) => void = () => {}
    const ready = new Promise<Ready>((resolve) => (settle = resolve))
    const state = { removed: false, destroyed: 0 }
    const result = {
        el: fake<HTMLElement>({ remove: () => (state.removed = true) }),
        ready,
        api: fake<TabResult['api']>(api),
        destroy: () => {
            state.destroyed++
        }
    }
    return { result, state, settle }
}

/** A timer the test runs by hand. */
function timers() {
    const waiting: { run: () => void; ms: number }[] = []
    const wait: Later = (run, ms) => waiting.push({ run, ms })
    const run = (ms: number) => {
        for (const w of waiting.filter((w) => w.ms === ms)) w.run()
    }
    return { wait, waiting, run }
}

const flush = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve()
}

describe('dropTab (#165)', () => {
    it('destroys a drawn tab at once', () => {
        const { result, state } = drawing()
        const { wait, waiting } = timers()
        dropTab(result, true, wait)
        expect(state.destroyed).toBe(1)
        expect(waiting).toHaveLength(0)
    })

    it('takes a tab still drawing off the page and gives its worker a width to answer with', () => {
        // Off the page, alphaTab measures a width of 0 and skips the render: the worker would
        // never send a message, and `ready` would never settle.
        const at = alphaTab()
        const { result, state } = drawing(at.api)
        const { wait, waiting } = timers()
        dropTab(result, false, wait)
        expect(state.removed).toBe(true)
        expect(state.destroyed).toBe(0)
        expect(at.renderer.renders).toEqual([PING_WIDTH])
        expect(waiting.map((w) => w.ms)).toEqual([DROP_LIMIT_MS])
    })

    it("destroys it at its worker's first message (the worker loaded alphaTab), once", async () => {
        for (const name of [
            'preRender',
            'partialLayoutFinished',
            'partialRenderFinished',
            'renderFinished',
            'postRenderFinished',
            'error'
        ] as const) {
            const at = alphaTab()
            const { result, state } = drawing(at.api)
            const { wait, run } = timers()
            dropTab(result, false, wait)
            at.events[name].fire()
            await flush()
            expect([name, state.destroyed]).toEqual([name, 1])
            // Stops listening, and the time limit does nothing more.
            expect(at.listening()).toBe(0)
            at.events.preRender.fire()
            run(DROP_LIMIT_MS)
            await flush()
            expect(state.destroyed).toBe(1)
        }
    })

    it('destroys it as soon as it is drawn (its worker loaded), once', async () => {
        const at = alphaTab()
        const { result, state, settle } = drawing(at.api)
        const { wait, run } = timers()
        dropTab(result, false, wait)
        settle({ ok: true, error: null })
        await flush()
        expect(state.destroyed).toBe(1)
        expect(at.listening()).toBe(0)
        run(DROP_LIMIT_MS)
        expect(state.destroyed).toBe(1)
    })

    it('waits for the worker when it failed (an alphaTex mistake comes before the worker loaded)', async () => {
        const at = alphaTab()
        const { result, state, settle } = drawing(at.api)
        const { wait } = timers()
        dropTab(result, false, wait)
        settle({ ok: false, error: 'bad alphaTex' })
        await flush()
        expect(state.destroyed).toBe(0)
        at.events.preRender.fire()
        await flush()
        expect(state.destroyed).toBe(1)
    })

    it('destroys it after the time limit when its worker never answers', async () => {
        const at = alphaTab()
        const { result, state } = drawing(at.api)
        const { wait, run } = timers()
        dropTab(result, false, wait)
        run(DROP_LIMIT_MS)
        await flush()
        expect(state.destroyed).toBe(1)
        expect(at.listening()).toBe(0)
    })

    it('destroys it at once when alphaTab draws without a worker', () => {
        const at = alphaTab(false)
        const { result, state } = drawing(at.api)
        const { wait, waiting } = timers()
        dropTab(result, false, wait)
        expect(state.destroyed).toBe(1)
        expect(at.renderer.renders).toEqual([])
        expect(waiting).toEqual([])
    })

    it('looks for the API on the next task when it is not made yet', async () => {
        // The library makes alphaTab's API a microtask after renderTab.
        const at = alphaTab()
        const { result, state } = drawing(null)
        const { wait, waiting, run } = timers()
        dropTab(result, false, wait)
        expect(waiting.map((w) => w.ms).sort((a, b) => a - b)).toEqual([0, DROP_LIMIT_MS])
        result.api = fake<TabResult['api']>(at.api)
        run(0)
        expect(at.renderer.renders).toEqual([PING_WIDTH])
        at.events.preRender.fire()
        await flush()
        expect(state.destroyed).toBe(1)
    })

    it('destroys it on the next task when no API was ever made (it failed before: no worker)', async () => {
        const { result, state, settle } = drawing(null)
        const { wait, run } = timers()
        dropTab(result, false, wait)
        settle({ ok: false, error: "alphaTab isn't loaded" })
        await flush()
        expect(state.destroyed).toBe(0)
        run(0)
        expect(state.destroyed).toBe(1)
    })
})
