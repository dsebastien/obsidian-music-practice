/**
 * When a theme change reaches a window. Obsidian changes the main window's theme, then fires
 * `css-change`; a popout window gets it only after the event: an observer of the main window
 * copies the main body's classes and styles, and the styles in its head, into each popout, in a
 * microtask (Obsidian 1.16.1, measured: on `css-change` a popout's body still has the previous
 * theme's class, and its text color is the previous one; the next microtask has the new ones).
 */

/**
 * Calls `run` once, at the next change of `doc`'s styles: its body's class or style, or the
 * style sheets in its head. That is when a popout has taken a new theme. Returns a function that
 * stops waiting; nothing happens in a document without `MutationObserver`.
 */
export function onNextStyleChange(doc: Document, run: () => void): () => void {
    const Observer = doc.defaultView?.MutationObserver
    if (!Observer) return () => {}
    const observer = new Observer(() => {
        observer.disconnect()
        run()
    })
    observer.observe(doc.body, { attributes: true, attributeFilter: ['class', 'style'] })
    observer.observe(doc.head, {
        attributes: true,
        childList: true,
        subtree: true,
        characterData: true
    })
    return () => observer.disconnect()
}
