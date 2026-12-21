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
 * note and the line: the pane or embed, and the new text, tell them apart. Texts are compared line
 * by line without the spaces around each line: live preview gives a list item's block its lines
 * with their indentation, and the new line is written with that indentation.
 *
 * Once the new block took the focus, it holds it a moment (`KEEP_HOLD_MS`): Obsidian can still
 * move the new block in the page (a callout or an embed drawn again: a moved element loses the
 * focus to the page body), or the editor around an embed can take the focus. The block's control
 * then gets it back. A key or a click of the user, or a focus that goes anywhere else, ends that.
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

/**
 * How long the new block holds the focus it took (Obsidian moved it, or the editor took the focus,
 * within 0.6 s in the checks).
 */
export const KEEP_HOLD_MS = 1000

/** How often a hold looks at the focus, for a focus lost without an event. */
const HOLD_LOOK_MS = 50

/** How many times a hold gives the focus back at most. */
const HOLD_TRIES = 3

/**
 * What a new block needs to hold the focus it took: its element (a newer copy is told from the
 * focus taken by an element around it), and how to give the focus to its control again.
 */
export interface FocusHold {
    block: HTMLElement
    /** Gives the focus to its control again, nothing said; false when it can't. */
    again: (kind: KeepKind) => boolean
}

interface Hold {
    doc: Document
    /** The place and text of the block that holds it: a newer copy drawn there takes it on. */
    place: BlockPlace
    expected: string
    kind: KeepKind
    until: number
    /**
     * The control holding it now (the element that took the focus; Obsidian can take it out of
     * the page and put it back), and how to give the focus back to it.
     */
    control: Element | null
    again: (() => boolean) | null
    /** How many times it gave the focus back. */
    tries: number
    /** Listeners: a focus that moved (look again), a key or a click of the user (end). */
    onFocus: () => void
    onInput: () => void
}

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
    /** The new block holding the focus it took; null when none does. */
    private hold: Hold | null = null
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
        this.release()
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
     * without the focus; false: a hidden copy, the request waits for the copy that shows). With
     * `hold`, the block then holds the focus a moment (`holdFocus`).
     */
    settle(
        place: BlockPlace | null,
        doc: Document,
        focus: (kind: KeepKind) => boolean,
        quietly: (kind: KeepKind) => boolean = () => true,
        hold?: FocusHold
    ): boolean {
        const request = this.request
        if (!request && place && hold) return this.takeOn(place, doc, hold)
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
        const kind = request.kind
        this.end()
        if (hold) this.holdFocus(doc, request.place, request.expected, kind, hold)
        return true
    }

    /**
     * A block drawn at the place of the block that holds the focus, with its text, while that one
     * is gone (Obsidian drew it once more): when the focus is lost, the new copy takes it, nothing
     * said again, and holds it on. True when it took the focus.
     */
    private takeOn(place: BlockPlace, doc: Document, next: FocusHold): boolean {
        const hold = this.hold
        if (!hold || doc !== hold.doc || hold.control?.isConnected) return false
        if (!samePlace(place, { place: hold.place, expected: hold.expected })) return false
        if (this.now() > hold.until) {
            this.release()
            return false
        }
        if (!focusTaken(doc, doc.activeElement, next.block)) return false
        const kind = hold.kind
        hold.again = () => next.again(kind)
        return this.giveBack(hold)
    }

    /** Gives the focus back through the hold's control (`again`); the hold ends when it can't. */
    private giveBack(hold: Hold): boolean {
        if (!hold.again?.()) {
            this.release()
            return false
        }
        hold.control = hold.doc.activeElement
        return true
    }

    /** Forgets the request and the hold (the plugin unloads). */
    clear(): void {
        this.end()
        this.release()
    }

    /**
     * The new block took the focus: for `KEEP_HOLD_MS`, a focus lost (the page body, a removed
     * element) or taken by an element around the block (the editor) goes back to it (`again`,
     * `HOLD_TRIES` times at most), looked at on each `focusin` and `focusout` and every
     * `HOLD_LOOK_MS`; when the block is gone, a newer copy drawn at its place takes it on
     * (`takeOn`). A key or a click of the user, or a focus anywhere else, ends the hold, as does
     * the end of its time.
     */
    private holdFocus(
        doc: Document,
        place: BlockPlace,
        expected: string,
        kind: KeepKind,
        first: FocusHold
    ): void {
        this.release()
        const look = () => {
            if (this.hold !== hold) return
            if (this.now() > hold.until) {
                this.release()
                return
            }
            const control = hold.control
            // Out of the page: Obsidian moves it (it comes back), or a newer copy of the block
            // drawn at its place takes it on.
            if (!control?.isConnected) return
            const active = doc.activeElement
            if (active && active.isConnected && control.contains(active)) return
            if (!focusTaken(doc, active, control) || hold.tries >= HOLD_TRIES) {
                this.release()
                return
            }
            hold.tries++
            this.giveBack(hold)
        }
        const poll = () => {
            if (this.hold !== hold) return
            look()
            if (this.hold === hold) this.later(doc, poll, HOLD_LOOK_MS)
        }
        const hold: Hold = {
            doc,
            place,
            expected,
            kind,
            until: this.now() + KEEP_HOLD_MS,
            control: doc.activeElement,
            again: () => first.again(kind),
            tries: 0,
            onFocus: () => this.later(doc, look, 0),
            onInput: () => {
                if (this.hold === hold) this.release()
            }
        }
        this.hold = hold
        doc.addEventListener('focusin', hold.onFocus, true)
        doc.addEventListener('focusout', hold.onFocus, true)
        doc.addEventListener('keydown', hold.onInput, true)
        doc.addEventListener('pointerdown', hold.onInput, true)
        this.later(doc, poll, HOLD_LOOK_MS)
    }

    /** Ends the hold, its listeners with it. */
    private release(): void {
        const hold = this.hold
        if (!hold) return
        this.hold = null
        hold.doc.removeEventListener('focusin', hold.onFocus, true)
        hold.doc.removeEventListener('focusout', hold.onFocus, true)
        hold.doc.removeEventListener('keydown', hold.onInput, true)
        hold.doc.removeEventListener('pointerdown', hold.onInput, true)
    }

    /** Runs `run` in `ms`: the timer given, else one of the page's window (popouts too). */
    private later(doc: Document, run: () => void, ms: number): void {
        if (this.wait) this.wait(run, ms)
        else doc.defaultView?.setTimeout(run, ms)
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
const samePlace = (place: BlockPlace, request: Pick<FocusRequest, 'place' | 'expected'>): boolean =>
    place.sourcePath === request.place.sourcePath &&
    place.line === request.place.line &&
    place.holder === request.place.holder &&
    sameText(place.source, request.expected)

/** A block's text compared: line by line, without the spaces around each line (indentation, CR). */
const textKey = (text: string): string =>
    text
        .split('\n')
        .map((line) => line.trim())
        .join('\n')

const sameText = (a: string, b: string): boolean => textKey(a) === textKey(b)

/**
 * Whether the focus left the new block for nowhere the user chose: lost (the page body, a removed
 * element), or on an element around the block (the editor an embed is in).
 */
function focusTaken(doc: Document, active: Element | null, held: Element): boolean {
    if (!active || active === doc.body || active === doc.documentElement) return true
    return !active.isConnected || active.contains(held)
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
