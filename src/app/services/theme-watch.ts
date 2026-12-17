/**
 * When a theme change reaches a window. Obsidian changes the main window's theme, then fires
 * `css-change`; a popout window gets it only after the event: an observer of the main window
 * copies the main body's classes and styles, and the styles in its head, into each popout, in a
 * microtask (Obsidian 1.16.1, measured: on `css-change` a popout's body still has the previous
 * theme's class, and its text color is the previous one; the next microtask has the new ones.
 * The main window has the new ones at the event already).
 */

/**
 * Calls `run` once, at the next change of `doc`'s styles: its body's class or style, or the
 * style sheets in its head. That is when a popout has taken a new theme. The wait ends there,
 * when its window closes (`pagehide`: the closed window's document is not kept), or when the
 * returned function is called; `ended` is called then, once. Nothing happens in a document
 * without `MutationObserver`.
 */
export function onNextStyleChange(
    doc: Document,
    run: () => void,
    ended: () => void = () => {}
): () => void {
    const win = doc.defaultView
    const Observer = win?.MutationObserver
    if (!win || !Observer) return () => {}
    let on = true
    const stop = () => {
        if (!on) return
        on = false
        observer.disconnect()
        win.removeEventListener('pagehide', stop)
        ended()
    }
    const observer = new Observer(() => {
        stop()
        run()
    })
    observer.observe(doc.body, { attributes: true, attributeFilter: ['class', 'style'] })
    observer.observe(doc.head, {
        attributes: true,
        childList: true,
        subtree: true,
        characterData: true
    })
    win.addEventListener('pagehide', stop)
    return stop
}
