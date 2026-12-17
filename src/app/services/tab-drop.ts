import type { TabResult } from '@dsebastien/music-notation/tab'

/**
 * How long alphaTab's workers may take to load alphaTab's script, which each one imports from
 * the plugin's blob URL as a tab draws. A worker stopped during that load, or whose URL is
 * revoked during it, makes Chromium log "Uncaught NetworkError: Failed to execute
 * 'importScripts'" (#165). The load takes about 0.1 s on a desktop; the rest is for slow devices.
 */
export const WORKER_LOAD_MS = 10_000

/** Runs `run` after `ms` (a window timer; replaced in tests). */
export type Later = (run: () => void, ms: number) => void

export const later: Later = (run, ms) => {
    window.setTimeout(run, ms)
}

/**
 * Frees a tab drawing. A drawn one is destroyed at once. One still drawing has a render worker
 * that may still load alphaTab (a redraw right after the plugin turned on, #165): it leaves the
 * page at once and is destroyed once drawn, or after WORKER_LOAD_MS, so its worker is never
 * stopped during that load.
 */
export function dropTab(
    result: Pick<TabResult, 'el' | 'ready' | 'destroy'>,
    drawn: boolean,
    wait: Later = later
): void {
    if (drawn) {
        result.destroy()
        return
    }
    result.el.remove()
    let done = false
    const destroy = (): void => {
        if (done) return
        done = true
        result.destroy()
    }
    // Drawn means its worker loaded. A failure may come before the load ends: that one waits.
    void result.ready.then(({ ok }) => {
        if (ok) destroy()
    })
    wait(destroy, WORKER_LOAD_MS)
}
