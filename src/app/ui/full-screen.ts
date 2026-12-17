/**
 * The library's Full screen button puts a tab block in the browser's own full screen
 * (`requestFullscreen`). An app control that hides or replaces the block must leave it first:
 * a hidden element that stays the full screen element keeps the window in full screen, with
 * the rest of the page out of reach (no click, no focus) until Escape. music-notation 0.28.1
 * gives an app no way to leave its full screen, so this uses the platform's.
 */

/** The document whose browser full screen holds `el` (or an element in it), else null. */
export function fullScreenOf(el: HTMLElement): Document | null {
    const doc = el.ownerDocument
    const full = doc.fullscreenElement
    return full && el.contains(full) ? doc : null
}

/**
 * Leaves the browser's full screen that holds `el`, in `el`'s own document (a popout's), then
 * calls `next(true)`: once the browser has left it (`fullscreenchange`), after the library's own
 * handler, which puts the block back in the page. `next(false)` at once when `el` is not in full
 * screen. Refused (it never is in Obsidian), `next(true)` runs anyway: Escape still leaves.
 */
export function leaveFullScreen(el: HTMLElement, next: (left: boolean) => void): void {
    const doc = fullScreenOf(el)
    if (!doc) {
        next(false)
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
    doc.exitFullscreen().catch(go)
}

/**
 * Gives `target` the focus back if the note takes it out of the page and puts it back. After
 * full screen the window resizes, and in a popout window Obsidian lays the reading view out
 * again 50 ms later (Obsidian 1.16.1, measured): it can take the section that holds `target` out
 * of the page and put it back a few milliseconds after, and the focus falls to the page's body.
 * Watches only the next time `target` loses the focus: a move to another element, or a loss
 * with `target` still on the page (a click on the page), ends it.
 */
export function refocusWhenBack(target: HTMLElement): void {
    const doc = target.ownerDocument
    const lost = (event: FocusEvent) => {
        target.removeEventListener('focusout', lost)
        if (event.relatedTarget) return
        // Once the removal is done: the focus out comes while the section is taken out.
        void Promise.resolve().then(() => {
            if (target.isConnected) return
            target.onNodeInserted(() => {
                const now = doc.activeElement
                if (!now || now === doc.body) target.focus({ preventScroll: true })
            }, true)
        })
    }
    target.addEventListener('focusout', lost)
}
