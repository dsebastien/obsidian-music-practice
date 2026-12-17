import { describe, expect, it } from 'bun:test'
import { WORKER_LOAD_MS, dropTab } from './tab-drop'
import type { Later } from './tab-drop'
import type { TabResult } from '@dsebastien/music-notation/tab'

type Ready = Awaited<TabResult['ready']>

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

/** A drawing whose `ready` settles when the test says. */
function drawing() {
    let settle: (value: Ready) => void = () => {}
    const ready = new Promise<Ready>((resolve) => (settle = resolve))
    const state = { removed: false, destroyed: 0 }
    const result = {
        el: fake<HTMLElement>({ remove: () => (state.removed = true) }),
        ready,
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
    return { wait, waiting }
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

    it('takes a tab still drawing off the page, and destroys it only after its worker had time to load', () => {
        const { result, state } = drawing()
        const { wait, waiting } = timers()
        dropTab(result, false, wait)
        expect(state.removed).toBe(true)
        expect(state.destroyed).toBe(0)
        expect(waiting.map((w) => w.ms)).toEqual([WORKER_LOAD_MS])
        waiting[0]!.run()
        expect(state.destroyed).toBe(1)
    })

    it('destroys it as soon as it is drawn (its worker loaded), once', async () => {
        const { result, state, settle } = drawing()
        const { wait, waiting } = timers()
        dropTab(result, false, wait)
        settle({ ok: true, error: null })
        await flush()
        expect(state.destroyed).toBe(1)
        waiting[0]!.run()
        expect(state.destroyed).toBe(1)
    })

    it('waits for the time limit when it failed (a failure can come before the worker loaded)', async () => {
        const { result, state, settle } = drawing()
        const { wait, waiting } = timers()
        dropTab(result, false, wait)
        settle({ ok: false, error: 'bad alphaTex' })
        await flush()
        expect(state.destroyed).toBe(0)
        waiting[0]!.run()
        expect(state.destroyed).toBe(1)
    })
})
