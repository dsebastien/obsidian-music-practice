import type { TabResult } from '@dsebastien/music-notation/tab'

/**
 * The last resort for a dropped drawing whose render worker never answers (it failed to load,
 * or hangs): destroyed after this long. A worker stopped while it still loads alphaTab's script
 * makes Chromium log "Uncaught NetworkError: Failed to execute 'importScripts'" (#165). Measured
 * in Obsidian 1.16 on a desktop: a worker's first message comes 0.1 to 0.31 s after it starts,
 * with 30 tabs drawing at once. The rest is for slow phones.
 */
export const DROP_LIMIT_MS = 3000

/**
 * The width a dropped drawing's renderer gets so its worker answers. Off the page alphaTab
 * measures a width of 0, and its worker skips such a render without a message ("skipped rendering
 * because of width=0"). The worker sends its first message (`preRender`) before it lays anything
 * out, and is stopped then: the width changes no work.
 */
export const PING_WIDTH = 320

/** Runs `run` after `ms` (a window timer; replaced in tests). */
export type Later = (run: () => void, ms: number) => void

export const later: Later = (run, ms) => {
    window.setTimeout(run, ms)
}

type Api = NonNullable<TabResult['api']>

/**
 * Frees a tab drawing. A drawn one is destroyed at once. One still drawing has a render worker
 * that may still load alphaTab (a redraw, the plugin turned off, a note closed while its tabs
 * draw, #165): it leaves the page at once and is destroyed at its worker's first message (the
 * worker has loaded alphaTab then), once drawn, or after DROP_LIMIT_MS, so its worker is never
 * stopped during that load.
 */
export function dropTab(
    result: Pick<TabResult, 'el' | 'ready' | 'destroy' | 'api'>,
    drawn: boolean,
    wait: Later = later
): void {
    if (drawn) {
        result.destroy()
        return
    }
    result.el.remove()
    let done = false
    let settled = false
    const offs: (() => void)[] = []
    const destroy = (): void => {
        if (done) return
        done = true
        for (const off of offs) off()
        result.destroy()
    }
    // Drawn means its worker loaded. A failure may come before the load ends: that one waits.
    void result.ready.then(({ ok }) => {
        settled = true
        if (ok) destroy()
    })
    const look = (): void => {
        if (done) return
        const api = result.api
        // No API after renderTab's first microtask: it failed before making one (no worker).
        if (!api) {
            if (settled) destroy()
            return
        }
        // alphaTab draws without a worker (none to wait for).
        if (!api.settings.core.useWorkers) {
            destroy()
            return
        }
        listen(api, destroy, offs)
    }
    if (result.api) look()
    // The library makes alphaTab's API a microtask after renderTab.
    else wait(look, 0)
    if (!done) wait(destroy, DROP_LIMIT_MS)
}

/**
 * Calls `answered` (on a microtask, out of alphaTab's event loop) at the first message of the
 * render worker, and asks it for a render with a width so it sends one: the worker queues it
 * after its script loads.
 */
function listen(api: Api, answered: () => void, offs: (() => void)[]): void {
    const renderer = api.renderer
    const once = (): void => {
        void Promise.resolve().then(answered)
    }
    offs.push(
        renderer.preRender.on(once),
        renderer.partialLayoutFinished.on(once),
        renderer.partialRenderFinished.on(once),
        renderer.renderFinished.on(once),
        renderer.postRenderFinished.on(once),
        renderer.error.on(once)
    )
    renderer.width = PING_WIDTH
    renderer.render()
}
