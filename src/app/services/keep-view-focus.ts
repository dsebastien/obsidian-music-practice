/**
 * Keep this view (#83) writes `staves:` in the block: Obsidian draws a new block and removes the
 * old one while the focus is in it (the button is in its settings panel), so the focus falls to
 * the page body. The block that asked is remembered here, and the new block at its place gives
 * the focus to its Settings button once drawn (music-notation 0.28.1, `focusSettings()`).
 *
 * Its place: its note, the line Obsidian gives its section (the `staves:` line goes inside the
 * block, so that line stays), the pane or embed it shows in, and the text it will have. A callout
 * or a list is one section, so its blocks share a line; two panes on one note, or an embed of it,
 * share the note and the line: the pane or embed, and the new text, tell them apart.
 */

import type { Later } from './tab-drop'

/** A block as drawn: where it is, and its text. */
export interface BlockPlace {
    sourcePath: string
    /** The first line of its section (`getSectionInfo`). */
    line: number
    /** Its text, as Obsidian gives it to the code block processor. */
    source: string
    /** The pane or embed it shows in (`blockHolder`); null when it's in none. */
    holder: Element | null
}

/** The pane (`.workspace-leaf-content`) or embed (`.markdown-embed`) a block shows in. */
export const blockHolder = (el: HTMLElement): Element | null =>
    el.closest('.markdown-embed, .workspace-leaf-content')

/** A request is forgotten after this long (the new block draws within a second or two). */
export const KEEP_VIEW_FOCUS_MS = 5000

interface FocusRequest {
    place: BlockPlace
    /** The text the block has once its view is written. */
    expected: string
    /** The block that asked: the focus still in it (or lost with it) is no choice of the user. */
    from: HTMLElement
    doc: Document
    until: number
    /** Ends the request when the user moves the focus out of the block that asked. */
    onFocusIn: (event: FocusEvent) => void
}

export class KeepViewFocus {
    private request: FocusRequest | null = null
    /** Set while the request's own block takes the focus (its `focusin` is no choice). */
    private focusing = false

    constructor(
        private readonly now: () => number = () => Date.now(),
        /** Ends a request once it expired; null: a timer of the page's window (popouts too). */
        private readonly wait: Later | null = null
    ) {}

    /**
     * The block at `place`, drawn in `from`, writes its view, so its text becomes `expected`
     * (`withStaves`, as the note is written): the next block drawn at that place with that text
     * takes the focus. Nothing is asked when the place is unknown. Until then, a `focusin` on the
     * page outside `from` ends the request: the user moved the focus on purpose (to the editor,
     * another control, another tab block).
     */
    ask(place: BlockPlace | null, expected: string, from: HTMLElement): void {
        this.end()
        if (!place) return
        const request: FocusRequest = {
            place,
            expected,
            from,
            doc: from.ownerDocument,
            until: this.now() + KEEP_VIEW_FOCUS_MS,
            onFocusIn: (event) => {
                if (this.focusing || from.contains(event.target as Node | null)) return
                this.end(request)
            }
        }
        this.request = request
        request.doc.addEventListener('focusin', request.onFocusIn, true)
        const expire = () => this.end(request)
        if (this.wait) this.wait(expire, KEEP_VIEW_FOCUS_MS)
        else request.doc.defaultView?.setTimeout(expire, KEEP_VIEW_FOCUS_MS)
    }

    /**
     * A block at `place`, in `doc`, is drawn: when it is the one asked for, `focus` gives the focus
     * to its Settings button (false when it can't: a hidden copy, such as the live preview of a
     * note in reading view; the request then waits for the copy that shows). True when it took
     * the focus. The request is used once, and dropped when it expired or when the focus is on
     * something the user chose in the meantime (an editor, another control).
     */
    settle(place: BlockPlace | null, doc: Document, focus: () => boolean): boolean {
        const request = this.request
        if (!request || !place) return false
        if (this.now() > request.until) {
            this.end()
            return false
        }
        if (doc !== request.doc || !samePlace(place, request)) return false
        if (!focusLost(doc, request.from)) {
            this.end()
            return false
        }
        this.focusing = true
        let took: boolean
        try {
            took = focus()
        } finally {
            this.focusing = false
        }
        if (!took) return false
        this.end()
        return true
    }

    /** Forgets the request (the plugin unloads). */
    clear(): void {
        this.end()
    }

    /** Ends the request (`only` that one when given) and removes its listener. */
    private end(only?: FocusRequest): void {
        const request = this.request
        if (!request || (only && request !== only)) return
        request.doc.removeEventListener('focusin', request.onFocusIn, true)
        this.request = null
    }
}

/** Whether a drawn block is the one a request waits for: same note, line, pane or embed, text. */
const samePlace = (place: BlockPlace, request: FocusRequest): boolean =>
    place.sourcePath === request.place.sourcePath &&
    place.line === request.place.line &&
    place.holder === request.place.holder &&
    place.source === request.expected

/**
 * Whether the focus is nowhere the user chose: on the page body, gone with a removed element, or
 * still in the block that asked.
 */
function focusLost(doc: Document, from: HTMLElement): boolean {
    const active = doc.activeElement
    if (!active || active === doc.body || active === doc.documentElement) return true
    return !active.isConnected || from.contains(active)
}
