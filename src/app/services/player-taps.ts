/**
 * Taps on a player keep the reading view (#175).
 *
 * In reading view, Obsidian switches a note to editing on a double tap of a finger: it counts the
 * touch `pointerup` events of its view (two within 500 ms and 30 px), and a `pointerup` whose
 * default action was cancelled resets the count. A player asks for quick repeated taps (Faster,
 * a loop handle, a part's name), so each tap on its controls cancels its `pointerup`: Obsidian
 * does not count it, and the tap still does what it does (its `click` still comes). A double tap
 * on the music of a tab or score and outside the players keeps Obsidian's behaviour; a playable
 * diagram counts as a control (quick taps play it again).
 */

/**
 * The controls of the players in a block: every bar of the library (tabs and scores, diagrams,
 * strumming and picking patterns, progressions, chord charts) with its panels (Settings, Tracks),
 * a tab's area (the fretboard that follows, the position bar, the parts and their list), the loop
 * range's handles in the score, a playable chord, keyboard or fretboard diagram (a tap plays it),
 * a text tab's buttons and the play-along block's controls (not its file name line). The panels
 * and the area's parts are named too, in case one shows outside its bar.
 */
export const PLAYER_CONTROLS = [
    '.mn-play',
    '.mn-tab-bar-area',
    '.mn-tab-position',
    '.mn-tab-parts-list',
    '.mn-tab-neck',
    '.mn-settings-panel',
    '.mn-mixer-panel',
    '.mn-tab-grip',
    '.mn-playable',
    '.mp-tab-actions',
    '.mp-playalong-main',
    '.mp-playalong-controls',
    '.mp-playalong-sections'
].join(', ')

/** An element (in any window: a popout has its own `Element`), not a text node or a document. */
function isElement(target: EventTarget | null): target is Element {
    return (
        target !== null &&
        (target as Partial<Node>).nodeType === 1 &&
        typeof (target as Partial<Element>).closest === 'function'
    )
}

/** Whether a `pointerup` ends a finger's tap on a control of a player of `block`. */
export function isPlayerControlTap(event: PointerEvent, block: HTMLElement): boolean {
    if (event.pointerType !== 'touch') return false
    const target = event.target
    if (!isElement(target)) return false
    const control = target.closest(PLAYER_CONTROLS)
    return control !== null && block.contains(control)
}

/** How a listener is added and removed with its owner (a render child's `registerDomEvent`). */
export type ListenTo = (
    el: HTMLElement,
    type: 'pointerup',
    listener: (event: PointerEvent) => void
) => void

/**
 * Taps on the players of `block` never switch its note to editing: a block's own listener, so it
 * runs after the controls' own (they never see the cancel) and before Obsidian's on its view.
 */
export function keepReadingViewOnTaps(block: HTMLElement, listen: ListenTo): void {
    listen(block, 'pointerup', (event) => {
        if (isPlayerControlTap(event, block)) event.preventDefault()
    })
}

/** Whether a `click` is on a button of `block` (its target, or an element inside it). */
export function isBlockButtonClick(event: MouseEvent, block: HTMLElement): boolean {
    const target = event.target
    if (!isElement(target)) return false
    const button = target.closest('button')
    return button !== null && block.contains(button)
}

/**
 * Clicks on the buttons of a tab or score block never turn a callout around it into its text in
 * live preview. There, Obsidian selects a callout's lines (so it shows as text) on a click inside
 * it, unless the focus is in it or the click's default action was cancelled. The library clicks
 * its own Loop button when it draws a `loop:` line, with the focus elsewhere, and Keep draws the
 * block again, the focus going with the old one: so each click on a button of the block cancels
 * its default action (a button of type `button` has none). A block's own listener, on the way in
 * (capture): Keep draws a new block within the click, and the old block's listeners go with it
 * before the click comes back out to Obsidian's, around the block.
 */
export function keepSourceHiddenOnClicks(
    block: HTMLElement,
    listen: (
        el: HTMLElement,
        type: 'click',
        listener: (event: MouseEvent) => void,
        options: { capture: true }
    ) => void
): void {
    listen(
        block,
        'click',
        (event) => {
            if (isBlockButtonClick(event, block)) event.preventDefault()
        },
        { capture: true }
    )
}
