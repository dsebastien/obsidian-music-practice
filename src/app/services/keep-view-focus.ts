/**
 * Keep this view (#83) writes `staves:` in the block: Obsidian draws a new block and removes the
 * old one while the focus is in it (the button is in its settings panel), so the focus falls to
 * the page body. The block that asked is remembered here (its note and the line its fence is on:
 * the `staves:` line goes inside the block, so the fence keeps its line), and the new block at
 * that place gives the focus to its Settings button once drawn (music-notation 0.28.1,
 * `focusSettings()`).
 */

/** A block of a note: its note and the line of its opening fence (`getSectionInfo`). */
export interface BlockPlace {
    sourcePath: string
    line: number
}

/** A request is forgotten after this long (the new block draws within a second or two). */
export const KEEP_VIEW_FOCUS_MS = 5000

interface FocusRequest {
    place: BlockPlace
    /** The block that asked: the focus still in it (or lost with it) is no choice of the user. */
    from: HTMLElement
    doc: Document
    until: number
}

export class KeepViewFocus {
    private request: FocusRequest | null = null

    constructor(private readonly now: () => number = () => Date.now()) {}

    /**
     * The block at `place`, drawn in `from`, writes its view: the next block drawn there takes the
     * focus. Nothing is asked when the place is unknown.
     */
    ask(place: BlockPlace | null, from: HTMLElement): void {
        this.request = place
            ? { place, from, doc: from.ownerDocument, until: this.now() + KEEP_VIEW_FOCUS_MS }
            : null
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
            this.request = null
            return false
        }
        if (
            doc !== request.doc ||
            place.sourcePath !== request.place.sourcePath ||
            place.line !== request.place.line
        )
            return false
        if (!focusLost(doc, request.from)) {
            this.request = null
            return false
        }
        if (!focus()) return false
        this.request = null
        return true
    }

    /** Forgets the request (the plugin unloads). */
    clear(): void {
        this.request = null
    }
}

/**
 * Whether the focus is nowhere the user chose: on the page body, gone with a removed element, or
 * still in the block that asked.
 */
function focusLost(doc: Document, from: HTMLElement): boolean {
    const active = doc.activeElement
    if (!active || active === doc.body || active === doc.documentElement) return true
    return !active.isConnected || from.contains(active)
}
