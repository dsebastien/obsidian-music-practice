/**
 * Keep this view (#83) writes `staves:` in the block, and Keep (on the loop's chip, music-notation
 * 0.31.0) writes `loop:`: Obsidian draws a new block and removes the old one while the focus is in
 * it (the button is in its settings panel or on its position bar), so the focus falls to the page
 * body. The block that asked is remembered here, with the Keep it was, and the new block at its
 * place acts once drawn: its Settings button takes the focus (`focusSettings()`, music-notation
 * 0.28.1) after Keep this view; after Keep, the clear button of its loop's chip takes it
 * (`focusLoopClear()`) and the block says "Loop kept" (`sayLoopKept()`).
 *
 * Its place: its note, the line Obsidian gives its section (the line goes inside the block, so
 * that line stays), the pane or embed it shows in, and the text it will have. A callout or a list
 * is one section, so its blocks share a line; two panes on one note, or an embed of it, share the
 * note and the line: the pane or embed, and the new text, tell them apart.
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

/** Which Keep asked: Keep this view (`staves:`) or Keep on the loop's chip (`loop:`). */
export type KeepKind = 'view' | 'loop'

/** A request is forgotten after this long (the new block draws within a second or two). */
export const KEEP_FOCUS_MS = 5000

interface FocusRequest {
    place: BlockPlace
    /** The text the block has once its view is written. */
    expected: string
    kind: KeepKind
    /** The block that asked: the focus still in it (or lost with it) is no choice of the user. */
    from: HTMLElement
    /** The user moved the focus out of the block that asked: the new block leaves it there. */
    moved: boolean
    doc: Document
    until: number
    /**
     * The user moves the focus out of the block that asked: a Keep this view request ends; a Keep
     * request stays, `moved`, for its new block to say "Loop kept" without the focus.
     */
    onFocusIn: (event: FocusEvent) => void
}

export class KeepFocus {
    private request: FocusRequest | null = null
    /** Set while the request's own block takes the focus (its `focusin` is no choice). */
    private focusing = false

    constructor(
        private readonly now: () => number = () => Date.now(),
        /** Ends a request once it expired; null: a timer of the page's window (popouts too). */
        private readonly wait: Later | null = null
    ) {}

    /**
     * The block at `place`, drawn in `from`, writes its view or its loop (`kind`), so its text
     * becomes `expected` (`withSetting`, as the note is written): the next block drawn at that
     * place with that text takes the focus. Nothing is asked when the place is unknown. Until
     * then, a `focusin` on the page outside `from` means the user moved the focus on purpose (to
     * the editor, another control, another tab block): a view request ends, a loop request only
     * keeps its new block from taking the focus.
     */
    ask(
        place: BlockPlace | null,
        expected: string,
        from: HTMLElement,
        kind: KeepKind = 'view'
    ): void {
        this.end()
        if (!place) return
        const request: FocusRequest = {
            place,
            expected,
            kind,
            from,
            moved: false,
            doc: from.ownerDocument,
            until: this.now() + KEEP_FOCUS_MS,
            onFocusIn: (event) => {
                if (this.focusing || from.contains(event.target as Node | null)) return
                if (kind === 'view') {
                    this.end(request)
                    return
                }
                request.moved = true
                request.doc.removeEventListener('focusin', request.onFocusIn, true)
            }
        }
        this.request = request
        request.doc.addEventListener('focusin', request.onFocusIn, true)
        const expire = () => this.end(request)
        if (this.wait) this.wait(expire, KEEP_FOCUS_MS)
        else request.doc.defaultView?.setTimeout(expire, KEEP_FOCUS_MS)
    }

    /**
     * A block at `place`, in `doc`, is drawn: when it is the one asked for, `focus(kind)` gives the
     * focus to its control (false when it can't: a hidden copy, such as the live preview of a
     * note in reading view; the request then waits for the copy that shows). True when it took
     * the focus. The request is used once, and dropped when it expired. When the focus is on
     * something the user chose in the meantime (an editor, another control), a view request is
     * dropped, and a loop request calls `quietly(kind)` instead (the block says "Loop kept"
     * without the focus; false: a hidden copy, the request waits for the copy that shows).
     */
    settle(
        place: BlockPlace | null,
        doc: Document,
        focus: (kind: KeepKind) => boolean,
        quietly: (kind: KeepKind) => boolean = () => true
    ): boolean {
        const request = this.request
        if (!request || !place) return false
        if (this.now() > request.until) {
            this.end()
            return false
        }
        if (doc !== request.doc || !samePlace(place, request)) return false
        if (request.moved || !focusLost(doc, request.from)) {
            if (request.kind === 'view' || quietly(request.kind)) this.end()
            return false
        }
        this.focusing = true
        let took: boolean
        try {
            took = focus(request.kind)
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
