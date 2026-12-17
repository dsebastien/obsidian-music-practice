/**
 * The library's Full screen button puts a tab block in full screen, in one of two modes
 * (music-notation 0.28.1, `fullScreenControl`): the browser's own (`requestFullscreen`), or,
 * where the browser has none or refuses it (an iPhone's web view), a block that covers the
 * window. An app control that hides or replaces the block must leave it first: a hidden element
 * that stays the browser's full screen element keeps the window in full screen, with the rest of
 * the page out of reach (no click, no focus) until Escape; a hidden block that stays in the
 * library's mode keeps its placeholder in the note and its Space key, and comes back covering
 * the window. The library gives an app no way to leave its full screen (`TabResult` has no full
 * screen member), so this clicks the library's own button, which runs its `leave()`.
 */

/**
 * The class the library puts on a block in full screen, in both modes, and takes off in its
 * `leave()` (music-notation 0.28.1: not exported).
 */
export const LIBRARY_FULL_SCREEN = 'mn-fullscreen'

/** The library's Full screen button, in the block's bar: a click while on runs `leave()`. */
export const LIBRARY_FULL_SCREEN_BUTTON = '.mn-tab-full'

/** The document whose browser full screen holds `el` (or an element in it), else null. */
export function fullScreenOf(el: HTMLElement): Document | null {
    const doc = el.ownerDocument
    const full = doc.fullscreenElement
    return full && el.contains(full) ? doc : null
}

/**
 * Leaves the full screen of `el`, the library's block, in either mode, then calls `next(true)`;
 * `next(false)` at once when `el` is not in full screen.
 * - In the library's full screen (its class), a click on its own button runs its `leave()`:
 *   the placeholder goes, the block is back in the note, its Space key stops, and in the
 *   browser's mode it leaves that full screen in its own document (a popout's).
 * - Without the library's class but holding the browser's full screen: the platform's
 *   `exitFullscreen()`; refused (it never is in Obsidian), `next(true)` runs anyway.
 * In the browser's mode `next` waits for `fullscreenchange`, after the library's own handler;
 * in the library's covering mode nothing is waited for: `leave()` is done when the click returns.
 */
export function leaveFullScreen(el: HTMLElement, next: (left: boolean) => void): void {
    const doc = fullScreenOf(el)
    const button = el.classList.contains(LIBRARY_FULL_SCREEN)
        ? el.querySelector<HTMLElement>(LIBRARY_FULL_SCREEN_BUTTON)
        : null
    if (!doc) {
        button?.click()
        next(button !== null)
        return
    }
    let done = false
    const go = () => {
        if (done) return
        done = true
        doc.removeEventListener('fullscreenchange', changed)
        next(true)
    }
    const changed = () => {
        if (!fullScreenOf(el)) go()
    }
    doc.addEventListener('fullscreenchange', changed)
    if (button) button.click()
    else doc.exitFullscreen().catch(go)
}

/**
 * How long `refocusWhenBack` watches: the popout's re-layout comes 50 ms after the resize, and
 * gave the focus back 304 ms after Text at the latest (measured); a second is well past it.
 */
export const REFOCUS_MS = 1000

/**
 * Gives `target` the focus back if the note takes it out of the page and puts it back. After
 * full screen the window resizes, and in a popout window Obsidian lays the reading view out
 * again 50 ms later (Obsidian 1.16.1, measured): it can take the section that holds `target` out
 * of the page and put it back a few milliseconds after, and the focus falls to the page's body.
 * Watches only the next time `target` loses the focus, and only for `REFOCUS_MS`: a move to
 * another element, a loss with `target` still on the page (a click on the page), or the time
 * limit ends it. Without the limit, a later re-layout (the reader scrolls a long note, and the
 * reading view takes the section out and puts it back) would give `target` the focus long after,
 * and the next Space would press it instead of scrolling.
 */
export function refocusWhenBack(target: HTMLElement, ms = REFOCUS_MS): void {
    const doc = target.ownerDocument
    const win = doc.defaultView
    let ended = false
    let unhook: (() => void) | null = null
    const timer = win?.setTimeout(end, ms)
    function end(): void {
        if (ended) return
        ended = true
        if (timer !== undefined) win?.clearTimeout(timer)
        target.removeEventListener('focusout', lost)
        unhook?.()
    }
    function lost(event: FocusEvent): void {
        // A move to another element: the reader's.
        if (event.relatedTarget) {
            end()
            return
        }
        target.removeEventListener('focusout', lost)
        // Once the removal is done: the focus out comes while the section is taken out.
        void Promise.resolve().then(() => {
            if (ended) return
            // Still on the page: the reader clicked the page.
            if (target.isConnected) {
                end()
                return
            }
            unhook = target.onNodeInserted(() => {
                if (ended) return
                end()
                const now = doc.activeElement
                if (!now || now === doc.body) target.focus({ preventScroll: true })
            }, true)
        })
    }
    target.addEventListener('focusout', lost)
}
