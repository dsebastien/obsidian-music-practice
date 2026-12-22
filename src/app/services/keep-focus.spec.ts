import { describe, expect, it, mock } from 'bun:test'
import type { MarkdownRenderChild } from 'obsidian'
import type { TabOptions, TabResult } from '@dsebastien/music-notation/tab'
import { KEEP_FOCUS_MS, KEEP_HOLD_MS, KeepFocus } from './keep-focus'
import type { BlockPlace } from './keep-focus'
import type { TabHost } from './notation.service'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

/** The block in what the plugin gives Obsidian (a plain holder, see `block-holder.ts`). */
const blockIn = <T>(holder: T): T => (holder as { children?: T[] }).children?.[0] ?? holder

/** A page: its body, the element that has the focus, and its listeners (`focusin` apart). */
function page() {
    const body = { isConnected: true, contains: () => true }
    type Listener = (event: { target: unknown }) => void
    const listeners = new Set<Listener>()
    /** The listeners of the other events (`focusout`, `keydown`, `pointerdown`). */
    const others = new Map<string, Set<Listener>>()
    const of = (type: string) => {
        if (type === 'focusin') return listeners
        if (!others.has(type)) others.set(type, new Set())
        return others.get(type)!
    }
    const doc = {
        body,
        documentElement: {},
        activeElement: body as unknown,
        listeners,
        others,
        addEventListener: (type: string, run: Listener) => {
            of(type).add(run)
        },
        removeEventListener: (type: string, run: Listener) => {
            of(type).delete(run)
        },
        /** The focus goes to `target`: `focusin` fires on the page. */
        focusOn: (target: unknown) => {
            doc.activeElement = target
            for (const run of [...listeners]) run({ target })
        },
        /** An event of `type` on `target` reaches the page. */
        fire: (type: string, target: unknown) => {
            for (const run of [...of(type)]) run({ target })
        },
        /** The number of listeners there are, all events together. */
        listening: () => [...others.values()].reduce((n, set) => n + set.size, listeners.size)
    }
    return { doc, asDoc: fake<Document>(doc) }
}

/** No expiry timer: these tests read the clock. */
const noTimer = () => {}

/** A timer the test runs by hand. */
function timers() {
    const waiting: { run: () => void; ms: number }[] = []
    const wait = (run: () => void, ms: number) => {
        waiting.push({ run, ms })
    }
    /** Runs the timers waiting now for `ms` or less (not the ones they set). */
    const run = (ms: number) => {
        const due = waiting.filter((w) => w.ms <= ms)
        for (const w of due) waiting.splice(waiting.indexOf(w), 1)
        for (const w of due) w.run()
    }
    return { wait, waiting, run }
}

/** A block's element in `doc`: what it holds, for `contains`. */
function block(doc: Document, holds: unknown[] = []) {
    return fake<HTMLElement>({ ownerDocument: doc, contains: (n: unknown) => holds.includes(n) })
}

/** Panes and embeds a block can show in. */
const pane = fake<Element>({ name: 'pane' })
const otherPane = fake<Element>({ name: 'other pane' })
const embed = fake<Element>({ name: 'embed' })

const OLD = ':4 0.6 2.5'
const NEW = `staves: both\n${OLD}`

/** A block at `line` of a note, with its text and its pane or embed. */
const at = (
    line: number,
    { sourcePath = 'Song.md', source = OLD, holder = pane }: Partial<BlockPlace> = {}
): BlockPlace => ({ sourcePath, line, source, holder })

/** The same block once its view is written. */
const written = (line: number, place: Partial<BlockPlace> = {}) =>
    at(line, { source: NEW, ...place })

describe('KeepFocus (#165)', () => {
    it('gives the focus to the new block at the place that asked, once', () => {
        const { asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        focus.ask(at(4), NEW, block(asDoc))
        const took: string[] = []
        expect(focus.settle(written(4), asDoc, () => took.push('settings') > 0)).toBe(true)
        expect(took).toEqual(['settings'])
        // Used: a later draw at the same place does nothing.
        expect(focus.settle(written(4), asDoc, () => took.push('again') > 0)).toBe(false)
        expect(took).toEqual(['settings'])
    })

    it('leaves the focus to the blocks at other places, and in other notes or windows', () => {
        const { asDoc } = page()
        const other = page().asDoc
        const focus = new KeepFocus(() => 0, noTimer)
        focus.ask(at(4), NEW, block(asDoc))
        const took: string[] = []
        const settle = (place: BlockPlace, doc = asDoc) =>
            focus.settle(place, doc, () => took.push(`${place.sourcePath}:${place.line}`) > 0)
        expect(settle(written(12))).toBe(false)
        expect(settle(written(4, { sourcePath: 'Other.md' }))).toBe(false)
        expect(settle(written(4), other)).toBe(false)
        expect(focus.settle(null, asDoc, () => took.push('unknown') > 0)).toBe(false)
        expect(took).toEqual([])
        // The request still waits for its own block.
        expect(settle(written(4))).toBe(true)
        expect(took).toEqual(['Song.md:4'])
    })

    it('tells two blocks of one callout apart by the text the block that asked will have', () => {
        // A callout (or a list) is one section: both blocks have its first line.
        const { asDoc } = page()
        const first = ':4 3.6'
        const focus = new KeepFocus(() => 0, noTimer)
        focus.ask(at(2), NEW, block(asDoc))
        const took: string[] = []
        const settle = (place: BlockPlace) =>
            focus.settle(place, asDoc, () => took.push(place.source) > 0)
        // The note draws the callout again: its first block, then the one that asked.
        expect(settle(at(2, { source: first }))).toBe(false)
        // The old text (a copy drawn before the write) is not the new block either.
        expect(settle(at(2))).toBe(false)
        expect(settle(written(2))).toBe(true)
        expect(took).toEqual([NEW])
    })

    it('leaves another pane on the same note alone: only the pane that asked', () => {
        const { asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        focus.ask(at(4, { holder: pane }), NEW, block(asDoc))
        const took: string[] = []
        const settle = (holder: Element) =>
            focus.settle(
                written(4, { holder }),
                asDoc,
                () => took.push(holder === pane ? 'pane' : 'other pane') > 0
            )
        // Both panes draw the block again, the other one first.
        expect(settle(otherPane)).toBe(false)
        expect(settle(pane)).toBe(true)
        expect(took).toEqual(['pane'])
    })

    it('leaves the note and its embeds apart: only the embed, or the note, that asked', () => {
        const { asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        const took: string[] = []
        const settle = (holder: Element) =>
            focus.settle(
                written(4, { holder }),
                asDoc,
                () => took.push(holder === embed ? 'embed' : 'note') > 0
            )
        // Asked from an embed of Song.md in another note, with Song.md open next to it.
        focus.ask(at(4, { holder: embed }), NEW, block(asDoc))
        expect(settle(pane)).toBe(false)
        expect(settle(embed)).toBe(true)
        // Asked from the note: its embed draws again too.
        focus.ask(at(4, { holder: pane }), NEW, block(asDoc))
        expect(settle(embed)).toBe(false)
        expect(settle(pane)).toBe(true)
        expect(took).toEqual(['embed', 'note'])
    })

    it('waits for the copy that shows: a hidden copy cannot take the focus', () => {
        // A note in reading view also draws its live preview copy, hidden.
        const { asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        focus.ask(at(4), NEW, block(asDoc))
        expect(focus.settle(written(4), asDoc, () => false)).toBe(false)
        expect(focus.settle(written(4), asDoc, () => true)).toBe(true)
    })

    it('does nothing once the request expired', () => {
        const { asDoc } = page()
        let now = 1000
        const focus = new KeepFocus(() => now, noTimer)
        focus.ask(at(4), NEW, block(asDoc))
        now += KEEP_FOCUS_MS + 1
        let called = false
        expect(focus.settle(written(4), asDoc, () => (called = true))).toBe(false)
        expect(called).toBe(false)
        // Forgotten, even if the clock went back.
        now = 1000
        expect(focus.settle(written(4), asDoc, () => (called = true))).toBe(false)
        expect(called).toBe(false)
    })

    it('never takes the focus the user moved somewhere else', () => {
        const { doc, asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        focus.ask(at(4), NEW, block(asDoc))
        // The user clicked in the editor before the new block was drawn.
        doc.activeElement = { isConnected: true }
        let called = false
        expect(focus.settle(written(4), asDoc, () => (called = true))).toBe(false)
        expect(called).toBe(false)
        // Dropped: when the focus falls to the body later, it stays there.
        doc.activeElement = doc.body
        expect(focus.settle(written(4), asDoc, () => (called = true))).toBe(false)
        expect(called).toBe(false)
    })

    it('moves a focus left in the old block, or lost with it', () => {
        const { doc, asDoc } = page()
        const keep = { isConnected: true }
        const focus = new KeepFocus(() => 0, noTimer)
        focus.ask(at(4), NEW, block(asDoc, [keep]))
        // Still on Keep this view, in the old block.
        doc.activeElement = keep
        expect(focus.settle(written(4), asDoc, () => true)).toBe(true)
        // On an element removed from the page.
        focus.ask(at(4), NEW, block(asDoc))
        doc.activeElement = { isConnected: false }
        expect(focus.settle(written(4), asDoc, () => true)).toBe(true)
    })

    it('asks nothing when the place is unknown, and forgets on clear', () => {
        const { asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        focus.ask(null, NEW, block(asDoc))
        expect(focus.settle(written(4), asDoc, () => true)).toBe(false)
        focus.ask(at(4), NEW, block(asDoc))
        focus.clear()
        expect(focus.settle(written(4), asDoc, () => true)).toBe(false)
    })
})

describe('KeepFocus: a focus moved on purpose ends the request (#165)', () => {
    it('drops the request when the focus goes outside the block that asked', () => {
        const { doc, asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        focus.ask(at(4), NEW, block(asDoc))
        expect(doc.listeners.size).toBe(1)
        // The user tabs to the editor, then the focus falls to the body as the old block goes.
        doc.focusOn({ isConnected: true })
        doc.focusOn(doc.body)
        let called = false
        expect(focus.settle(written(4), asDoc, () => (called = true))).toBe(false)
        expect(called).toBe(false)
        expect(doc.listeners.size).toBe(0)
    })

    it('drops it when the focus goes to another tab block, also one at the same place', () => {
        const { doc, asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        focus.ask(at(4), NEW, block(asDoc))
        // Another block's Settings button, then that block goes with the redraw.
        const other = { isConnected: true }
        doc.focusOn(other)
        other.isConnected = false
        expect(focus.settle(written(4), asDoc, () => true)).toBe(false)
        expect(doc.listeners.size).toBe(0)
    })

    it('keeps it while the focus moves inside the block that asked (its settings panel)', () => {
        const { doc, asDoc } = page()
        const button = { isConnected: true }
        const focus = new KeepFocus(() => 0, noTimer)
        focus.ask(at(4), NEW, block(asDoc, [button]))
        doc.focusOn(button)
        expect(doc.listeners.size).toBe(1)
        // The old block goes, the focus with it: the new one takes it.
        button.isConnected = false
        expect(focus.settle(written(4), asDoc, () => true)).toBe(true)
    })

    it("doesn't count its own focus on the new block", () => {
        const { doc, asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        focus.ask(at(4), NEW, block(asDoc))
        const settings = { isConnected: true }
        expect(focus.settle(written(4), asDoc, () => (doc.focusOn(settings), true))).toBe(true)
        expect(doc.activeElement).toBe(settings)
    })

    it('removes its listener when the request ends: used, expired, cleared, replaced', () => {
        const { doc, asDoc } = page()
        const other = page()
        const { wait, waiting } = timers()
        const focus = new KeepFocus(() => 0, wait)
        // Used.
        focus.ask(at(4), NEW, block(asDoc))
        expect(waiting.map((w) => w.ms)).toEqual([KEEP_FOCUS_MS])
        expect(focus.settle(written(4), asDoc, () => true)).toBe(true)
        expect(doc.listeners.size).toBe(0)
        // Expired: its timer ends it, and a timer of an older request does nothing.
        focus.ask(at(4), NEW, block(asDoc))
        expect(doc.listeners.size).toBe(1)
        waiting[0]!.run()
        expect(doc.listeners.size).toBe(1)
        waiting[1]!.run()
        expect(doc.listeners.size).toBe(0)
        expect(focus.settle(written(4), asDoc, () => true)).toBe(false)
        // Cleared (the plugin unloads).
        focus.ask(at(4), NEW, block(asDoc))
        focus.clear()
        expect(doc.listeners.size).toBe(0)
        // Replaced by a request in another window.
        focus.ask(at(4), NEW, block(asDoc))
        focus.ask(at(4), NEW, block(other.asDoc))
        expect([doc.listeners.size, other.doc.listeners.size]).toEqual([0, 1])
        // An unknown place asks nothing and ends the request before it.
        focus.ask(null, NEW, block(other.asDoc))
        expect(other.doc.listeners.size).toBe(0)
    })
})

describe('KeepFocus: Keep (the loop) and Keep this view, each with its own action', () => {
    it('tells the new block which Keep asked: its view or its loop', () => {
        const { asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        const kinds: string[] = []
        focus.ask(at(4), NEW, block(asDoc), 'loop')
        expect(focus.settle(written(4), asDoc, (kind) => kinds.push(kind) > 0)).toBe(true)
        focus.ask(at(4), NEW, block(asDoc))
        expect(focus.settle(written(4), asDoc, (kind) => kinds.push(kind) > 0)).toBe(true)
        expect(kinds).toEqual(['loop', 'view'])
    })

    it('still has the new block say "Loop kept" when the user moved the focus', () => {
        const { doc, asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        const done: string[] = []
        const take = () => done.push('focus') > 0
        const say = (kind: string) => done.push(`say ${kind}`) > 0
        focus.ask(at(4), NEW, block(asDoc), 'loop')
        // The user tabs to the editor: the focus stays there, the listener goes at once.
        doc.focusOn({ isConnected: true })
        expect(doc.listeners.size).toBe(0)
        expect(focus.settle(written(4), asDoc, take, say)).toBe(false)
        expect(done).toEqual(['say loop'])
        // Used once.
        expect(focus.settle(written(4), asDoc, take, say)).toBe(false)
        expect(done).toEqual(['say loop'])
    })

    it('leaves the focus the user moved, also when that control goes before the redraw', () => {
        const { doc, asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        const done: string[] = []
        const take = () => done.push('focus') > 0
        const say = (kind: string) => done.push(`say ${kind}`) > 0
        focus.ask(at(4), NEW, block(asDoc), 'loop')
        // The user tabs to a control outside the block (a button of a notice), which goes away
        // before the new block is drawn: the focus is lost, but it was the user's choice.
        const button = { isConnected: true }
        doc.focusOn(button)
        button.isConnected = false
        expect(focus.settle(written(4), asDoc, take, say)).toBe(false)
        expect(done).toEqual(['say loop'])
    })

    it('says it from the copy that shows: a hidden copy cannot say it', () => {
        const { doc, asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        focus.ask(at(4), NEW, block(asDoc), 'loop')
        doc.activeElement = { isConnected: true }
        let said = 0
        expect(
            focus.settle(
                written(4),
                asDoc,
                () => true,
                () => false
            )
        ).toBe(false)
        expect(
            focus.settle(
                written(4),
                asDoc,
                () => true,
                () => ++said > 0
            )
        ).toBe(false)
        expect(said).toBe(1)
        expect(
            focus.settle(
                written(4),
                asDoc,
                () => true,
                () => ++said > 0
            )
        ).toBe(false)
        expect(said).toBe(1)
    })

    it('tells the block of a list item in live preview by its text, its indentation aside', () => {
        // Live preview gives a list item's block its lines with their indentation; the note
        // gets the new line with that indentation too, but `withSetting` adds it without.
        const { asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        const done: string[] = []
        focus.ask(at(19, { source: '    :4 0.6\r' }), 'loop: 5\n    :4 0.6\r', block(asDoc), 'loop')
        expect(
            focus.settle(at(19, { source: '    loop: 5\n    :4 0.6\r' }), asDoc, (kind) => {
                done.push(kind)
                return true
            })
        ).toBe(true)
        expect(done).toEqual(['loop'])
    })

    it('still tells apart two blocks whose texts differ by more than indentation', () => {
        const { asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        focus.ask(at(2), 'loop: 5\n:4 0.6', block(asDoc), 'loop')
        expect(focus.settle(at(2, { source: 'loop: 5\n:4 0.6 2.5' }), asDoc, () => true)).toBe(
            false
        )
        expect(focus.settle(at(2, { source: 'loop: 5\n\n:4 0.6' }), asDoc, () => true)).toBe(false)
    })

    it('leaves Keep this view as it was: a focus moved on purpose ends it, nothing said', () => {
        const { doc, asDoc } = page()
        const focus = new KeepFocus(() => 0, noTimer)
        const done: string[] = []
        focus.ask(at(4), NEW, block(asDoc))
        doc.focusOn({ isConnected: true })
        expect(
            focus.settle(
                written(4),
                asDoc,
                () => done.push('focus') > 0,
                (kind) => (kind === 'loop' ? done.push('say') > 0 : true)
            )
        ).toBe(false)
        expect(done).toEqual([])
    })
})

describe('KeepFocus: the new block holds the focus a moment after it took it', () => {
    /**
     * A Keep that the new block settles, with a hold: its clear button takes the focus, and
     * `again` gives it back to it (counted).
     */
    function held(now = { t: 0 }) {
        const { doc, asDoc } = page()
        const { wait, run } = timers()
        const focus = new KeepFocus(() => now.t, wait)
        const clear: { isConnected: boolean; contains: (n: unknown) => boolean } = {
            isConnected: true,
            contains: (n) => n === clear
        }
        const newBlock = fake<HTMLElement & { isConnected: boolean }>({
            isConnected: true,
            ownerDocument: asDoc,
            contains: (n: unknown) => n === clear
        })
        /** The editor around the new block (live preview, an embed in a note). */
        const editor = {
            isConnected: true,
            contains: (n: unknown) => n === newBlock || n === clear
        }
        const again: string[] = []
        focus.ask(at(4), NEW, block(asDoc), 'loop')
        const took = focus.settle(
            written(4),
            asDoc,
            () => {
                doc.activeElement = clear
                return true
            },
            () => true,
            {
                block: newBlock,
                again: (kind) => {
                    again.push(kind)
                    doc.activeElement = clear
                    return true
                }
            }
        )
        expect(took).toBe(true)
        return { doc, run, focus, clear, newBlock, editor, again, now }
    }

    it('gives it back when it falls to the page body right after (Obsidian moved the block)', () => {
        const { doc, run, clear, again } = held()
        doc.activeElement = doc.body
        doc.fire('focusout', clear)
        run(0)
        expect(again).toEqual(['loop'])
        expect(doc.activeElement).toBe(clear)
    })

    it('gives it back when the editor around the block takes it', () => {
        const { doc, run, editor, again } = held()
        doc.focusOn(editor)
        run(0)
        expect(again).toEqual(['loop'])
    })

    it('finds a focus lost without an event too, by looking again a few times', () => {
        const { doc, run, again } = held()
        doc.activeElement = doc.body
        run(100)
        expect(again).toEqual(['loop'])
    })

    it('leaves the focus the user moves: a key or a click ends the hold', () => {
        for (const input of ['keydown', 'pointerdown']) {
            const { doc, run, clear, again } = held()
            doc.fire(input, clear)
            doc.activeElement = doc.body
            doc.fire('focusout', clear)
            run(100)
            expect(again).toEqual([])
            expect(doc.listening()).toBe(0)
        }
    })

    it('leaves a focus that goes to another control, and ends there', () => {
        const { doc, run, again } = held()
        doc.focusOn({ isConnected: true, contains: () => false })
        run(0)
        doc.activeElement = doc.body
        run(100)
        expect(again).toEqual([])
        expect(doc.listening()).toBe(0)
    })

    it('holds it only a moment, and not for a block that is gone', () => {
        const late = held()
        late.now.t = KEEP_HOLD_MS + 1
        late.doc.activeElement = late.doc.body
        late.doc.fire('focusout', late.clear)
        late.run(100)
        expect(late.again).toEqual([])
        expect(late.doc.listening()).toBe(0)
        // A block that is gone gives nothing back; it waits for a newer copy until its time ends.
        const gone = held()
        gone.newBlock.isConnected = false
        gone.clear.isConnected = false
        gone.doc.activeElement = gone.doc.body
        gone.run(100)
        expect(gone.again).toEqual([])
        gone.now.t = KEEP_HOLD_MS + 1
        gone.run(100)
        expect(gone.doc.listening()).toBe(0)
    })

    it('a control taken out of the page and put back (Obsidian moved it) gets it back', () => {
        const { doc, run, clear, again } = held()
        clear.isConnected = false
        doc.activeElement = doc.body
        run(100)
        expect(again).toEqual([])
        clear.isConnected = true
        run(100)
        expect(again).toEqual(['loop'])
    })

    it('a newer copy drawn at its place, once the block is gone, takes it on: nothing said again', () => {
        const { doc, run, focus, newBlock, clear, again, now } = held()
        // Obsidian draws the block once more: the one that took the focus goes, the focus too.
        newBlock.isConnected = false
        clear.isConnected = false
        doc.activeElement = doc.body
        run(100)
        const copyClear: { isConnected: boolean; contains: (n: unknown) => boolean } = {
            isConnected: true,
            contains: (n) => n === copyClear
        }
        const copy = fake<HTMLElement>({
            isConnected: true,
            contains: (n: unknown) => n === copyClear
        })
        const done: string[] = []
        const settle = (place: BlockPlace) =>
            focus.settle(
                place,
                fake<Document>(doc),
                () => done.push('focus') > 0,
                () => done.push('say') > 0,
                {
                    block: copy,
                    again: (kind) => {
                        again.push(`copy ${kind}`)
                        doc.activeElement = copyClear
                        return true
                    }
                }
            )
        // Not a copy at another place, or with another text.
        expect(settle(written(9))).toBe(false)
        expect(settle(at(4))).toBe(false)
        expect(settle(written(4))).toBe(true)
        expect(again).toEqual(['copy loop'])
        expect(done).toEqual([])
        // It holds it on: lost again, it gets it back.
        doc.activeElement = doc.body
        run(100)
        expect(again).toEqual(['copy loop', 'copy loop'])
        // Not once its time ended.
        now.t = KEEP_HOLD_MS + 1
        expect(settle(written(4))).toBe(false)
    })

    it('holds it for its whole time: a focus lost near its end still goes back', () => {
        const { doc, run, clear, again, now } = held()
        now.t = KEEP_HOLD_MS - 100
        doc.activeElement = doc.body
        doc.fire('focusout', clear)
        run(0)
        expect(again).toEqual(['loop'])
        expect(KEEP_HOLD_MS).toBeGreaterThanOrEqual(1000)
    })

    it('a new Keep ends the hold: the block that held it gives nothing back', () => {
        const { doc, run, clear, again, focus } = held()
        focus.ask(at(12), NEW, block(fake<Document>(doc)), 'loop')
        doc.activeElement = doc.body
        doc.fire('focusout', clear)
        run(100)
        expect(again).toEqual([])
    })

    it('a newer copy leaves a focus the user moved while the block was gone', () => {
        const { doc, run, focus, newBlock, clear, again } = held()
        newBlock.isConnected = false
        clear.isConnected = false
        // The user clicks a control elsewhere (no key or pointer event reaches the page: a
        // screen reader's move), then the note draws the block once more.
        doc.focusOn({ isConnected: true, contains: () => false })
        run(100)
        const copy = fake<HTMLElement>({ isConnected: true, contains: () => false })
        expect(
            focus.settle(
                written(4),
                fake<Document>(doc),
                () => true,
                () => true,
                {
                    block: copy,
                    again: (kind) => again.push(`copy ${kind}`) > 0
                }
            )
        ).toBe(false)
        expect(again).toEqual([])
    })

    it('a newer copy drawn once the hold ended takes nothing on', () => {
        const { doc, focus, newBlock, clear, again, now } = held()
        newBlock.isConnected = false
        clear.isConnected = false
        doc.activeElement = doc.body
        now.t = KEEP_HOLD_MS + 1
        const copy = fake<HTMLElement>({ isConnected: true, contains: () => false })
        expect(
            focus.settle(
                written(4),
                fake<Document>(doc),
                () => true,
                () => true,
                {
                    block: copy,
                    again: (kind) => again.push(`copy ${kind}`) > 0
                }
            )
        ).toBe(false)
        expect(again).toEqual([])
    })

    it('gives it back a few times at most, and ends on clear', () => {
        const { doc, run, again, focus } = held()
        for (let i = 0; i < 10; i++) {
            doc.activeElement = doc.body
            run(100)
        }
        expect(again.length).toBeGreaterThan(0)
        expect(again.length).toBeLessThanOrEqual(3)
        const other = held()
        other.focus.clear()
        expect(other.doc.listening()).toBe(0)
        focus.clear()
    })
})

describe('Keep this view in tab blocks: the new block takes the focus (#165)', () => {
    /** What each drawn block's Settings button was asked: its pane and source. */
    const focused: string[] = []
    /** Each renderTab call: its source, its Keep this view and its Keep. */
    const drawn: {
        source: string
        keep: ((staves: 'tab' | 'score' | 'both') => void) | null
        keepLoop: ((value: string) => unknown) | null
    }[] = []
    /** The loops each Keep asked the host to write: the block's text and the value. */
    const writes: string[] = []
    /** Whether a drawn block's loop chip has a clear button to focus. */
    const chip = { clear: true }
    /** The clear button of a chip: it has the focus once a block focused it. */
    const clearButton: { isConnected: boolean; contains: (n: unknown) => boolean } = {
        isConnected: true,
        contains: (n) => n === clearButton
    }
    /** The page of the latest setup, and the timers its window was asked for. */
    const current: { doc: { activeElement: unknown } | null } = { doc: null }
    const timeouts: { run: () => void; ms: number }[] = []

    /** The section each Keep asked the host to write at (`request.section()`). */
    const sections: unknown[] = []
    /** The blocks drawn (their render children), in order. */
    const children: MarkdownRenderChild[] = []

    async function setup(
        options: {
            /** Where the editor says a block is, when Obsidian gives no section. */
            editorSection?: (el: HTMLElement, sourcePath: string) => unknown
            /** Whether the host finds the block to write in (Keep's check). */
            canKeep?: boolean
        } = {}
    ) {
        sections.length = 0
        children.length = 0
        focused.length = 0
        drawn.length = 0
        writes.length = 0
        chip.clear = true
        const real = await import('@dsebastien/music-notation/tab')
        void mock.module('@dsebastien/music-notation/tab', () => ({
            ...real,
            renderTab: (_language: string, source: string, host: HTMLElement, o: TabOptions) => {
                drawn.push({
                    source,
                    keep: o.onKeepView ?? null,
                    keepLoop: o.onKeepLoop ?? null
                })
                const where = (host.closest('*') as { name: string } | null)?.name ?? '?'
                return fake<TabResult>({
                    el: host,
                    api: null,
                    ready: Promise.resolve({ ok: true }),
                    focusSettings: () => focused.push(`${where}: ${source}`) > 0,
                    focusLoopClear: () => {
                        if (!chip.clear) return false
                        focused.push(`${where}: clear of ${source}`)
                        if (current.doc) current.doc.activeElement = clearButton
                        return true
                    },
                    sayLoopKept: () => focused.push(`${where}: Loop kept`) > 0,
                    destroy: () => {}
                })
            }
        }))
        const { NotationBlocks } = await import('./notation.service')
        type Processor = (source: string, el: HTMLElement, ctx: unknown) => void
        const processors = new Map<string, Processor>()
        const blocks = new NotationBlocks(
            fake({
                registerMarkdownCodeBlockProcessor: (language: string, p: Processor) => {
                    processors.set(language, p)
                },
                app: { workspace: { getLeavesOfType: () => [] } }
            }),
            () => fake({ tab: true, score: true }),
            undefined,
            () => false,
            undefined,
            undefined,
            undefined,
            {
                runtime: fake({ module: () => Promise.resolve({}), assets: () => ({}) }),
                resolveFile: () => Promise.resolve(null),
                keepView: () => {},
                keepLoop: (request: { source: string; section: () => unknown }, value: string) => {
                    writes.push(`${request.source} <- ${value}`)
                    sections.push(request.section())
                },
                ...(options.canKeep === undefined
                    ? {}
                    : { checkKeepLoop: () => options.canKeep === true }),
                ...(options.editorSection
                    ? { editorSection: fake<TabHost['editorSection']>(options.editorSection) }
                    : {})
            }
        )
        blocks.sync()
        const { doc, asDoc } = page()
        Object.assign(doc, {
            defaultView: {
                getComputedStyle: () => ({ color: '' }),
                setTimeout: (run: () => void, ms: number) => timeouts.push({ run, ms })
            }
        })
        current.doc = doc
        timeouts.length = 0
        /** One element per pane or embed, as on a page. */
        const holders = new Map<string, { name: string }>()
        const holderOf = (name: string) => {
            if (!holders.has(name)) holders.set(name, { name })
            return holders.get(name)!
        }
        /** Draws a block at `line` of `sourcePath`, in a pane or embed, and waits until drawn. */
        const draw = async (
            source: string,
            line: number,
            holder = 'pane',
            sourcePath = 'Song.md',
            /** Whether Obsidian gives the block's section (`getSectionInfo`). */
            section = true
        ) => {
            const el = fake<HTMLElement>({
                isConnected: true,
                ownerDocument: asDoc,
                contains: () => false,
                closest: () => holderOf(holder),
                createDiv: () => ({ remove: () => {} }),
                onWindowMigrated: () => () => {}
            })
            const ctx = {
                sourcePath,
                getSectionInfo: () =>
                    section ? { lineStart: line, lineEnd: line + 3, text: '' } : null,
                addChild: (child: MarkdownRenderChild) => {
                    children.push(blockIn(child))
                    child.load()
                }
            }
            processors.get('tab')!(source, el, ctx)
            for (let i = 0; i < 5; i++) await Promise.resolve()
        }
        return { draw, doc }
    }

    it('focuses the Settings button of the block drawn again, not another block', async () => {
        const { draw } = await setup()
        await draw(OLD, 2)
        await draw(':4 3.6', 10)
        expect(focused).toEqual([])
        // Keep this view on the first block, then the note draws its blocks again.
        drawn[0]!.keep!('both')
        await draw(':4 3.6', 10)
        expect(focused).toEqual([])
        await draw(NEW, 2)
        expect(focused).toEqual([`pane: ${NEW}`])
        // Used once: a further draw of that block keeps the focus where it is.
        await draw(NEW, 2)
        expect(focused).toEqual([`pane: ${NEW}`])
    })

    it('focuses the block that asked in a callout, in its own pane', async () => {
        const { draw } = await setup()
        // Two blocks in one callout (one section, line 2), the note open in two panes.
        await draw(':4 3.6', 2, 'left')
        await draw(OLD, 2, 'left')
        await draw(':4 3.6', 2, 'right')
        await draw(OLD, 2, 'right')
        // Keep this view on the second block, in the left pane.
        drawn[1]!.keep!('both')
        // Both panes draw the callout again, the right one first.
        await draw(':4 3.6', 2, 'right')
        await draw(NEW, 2, 'right')
        await draw(':4 3.6', 2, 'left')
        expect(focused).toEqual([])
        await draw(NEW, 2, 'left')
        expect(focused).toEqual([`left: ${NEW}`])
    })

    it('Keep writes the loop, returns true at once, and the new block focuses its chip', async () => {
        const { draw } = await setup()
        await draw(OLD, 2)
        await draw(':4 3.6', 10)
        // True, not a promise: the old block then leaves "Loop kept" to the new one.
        expect(drawn[0]!.keepLoop!('5-8')).toBe(true)
        expect(writes).toEqual([`${OLD} <- 5-8`])
        await draw(':4 3.6', 10)
        await draw(OLD, 2)
        expect(focused).toEqual([])
        await draw(`loop: 5-8\n${OLD}`, 2)
        expect(focused).toEqual([`pane: clear of loop: 5-8\n${OLD}`, 'pane: Loop kept'])
        // Once.
        await draw(`loop: 5-8\n${OLD}`, 2)
        expect(focused).toHaveLength(2)
    })

    it('Keep: the new block holds the focus a moment (Obsidian can move it right after)', async () => {
        const { draw, doc } = await setup()
        await draw(OLD, 2)
        drawn[0]!.keepLoop!('5-8')
        await draw(`loop: 5-8\n${OLD}`, 2)
        expect(doc.activeElement).toBe(clearButton)
        // Obsidian takes the focus away: it goes back to the clear button, nothing said again.
        doc.activeElement = doc.body
        doc.fire('focusout', clearButton)
        for (const { run } of timeouts.splice(0).filter((t) => t.ms <= 50)) run()
        expect(focused).toEqual([
            `pane: clear of loop: 5-8\n${OLD}`,
            'pane: Loop kept',
            `pane: clear of loop: 5-8\n${OLD}`
        ])
    })

    it("Keep: the new block's Settings button when its chip has no clear button", async () => {
        const { draw } = await setup()
        await draw('loop: 1\n:4 0.6 2.5', 2)
        chip.clear = false
        drawn[0]!.keepLoop!('Chorus')
        await draw('loop: Chorus\n:4 0.6 2.5', 2)
        expect(focused).toEqual(['pane: loop: Chorus\n:4 0.6 2.5', 'pane: Loop kept'])
    })

    it('Keep: the focus the user moved stays there, and the new block says "Loop kept"', async () => {
        const { draw, doc } = await setup()
        await draw(OLD, 2)
        drawn[0]!.keepLoop!('5')
        doc.focusOn({ isConnected: true })
        await draw(`loop: 5\n${OLD}`, 2)
        expect(focused).toEqual(['pane: Loop kept'])
    })

    it('Keep without the section of the block: the old block says "Loop kept" itself', async () => {
        const { draw } = await setup()
        await draw(OLD, 2, 'pane', 'Song.md', false)
        // Not true: no new block can be told apart, so the block that asked says it.
        expect(drawn[0]!.keepLoop!('5-8')).not.toBe(true)
        expect(writes).toEqual([`${OLD} <- 5-8`])
        await draw(`loop: 5-8\n${OLD}`, 2, 'pane', 'Song.md', false)
        await draw(`loop: 5-8\n${OLD}`, 2)
        expect(focused).toEqual([])
    })

    it('Keep in a note open in two panes: the pane that asked', async () => {
        const { draw } = await setup()
        await draw(OLD, 2, 'left')
        await draw(OLD, 2, 'right')
        drawn[1]!.keepLoop!('5')
        await draw(`loop: 5\n${OLD}`, 2, 'left')
        expect(focused).toEqual([])
        await draw(`loop: 5\n${OLD}`, 2, 'right')
        expect(focused).toEqual([`right: clear of loop: 5\n${OLD}`, 'right: Loop kept'])
    })

    it('Keep in a callout in live preview: the editor tells where the block is', async () => {
        // Obsidian gives no section to a block in a callout in live preview.
        const asked: string[] = []
        const { draw } = await setup({
            editorSection: (_el, sourcePath) => {
                asked.push(sourcePath)
                return { lineStart: 2, lineEnd: 11, text: '' }
            }
        })
        await draw(OLD, 2, 'pane', 'Song.md', false)
        // Its place is known: the new block says "Loop kept", not this one.
        expect(drawn[0]!.keepLoop!('5-8')).toBe(true)
        expect(sections).toEqual([{ lineStart: 2, lineEnd: 11, text: '' }])
        await draw(`loop: 5-8\n${OLD}`, 2, 'pane', 'Song.md', false)
        expect(focused).toEqual([`pane: clear of loop: 5-8\n${OLD}`, 'pane: Loop kept'])
        expect(asked.every((path) => path === 'Song.md')).toBe(true)
    })

    it("the editor isn't asked when Obsidian gives the section", async () => {
        const asked: string[] = []
        const { draw } = await setup({
            editorSection: () => {
                asked.push('asked')
                return null
            }
        })
        await draw(OLD, 2)
        drawn[0]!.keepLoop!('5-8')
        expect(sections).toEqual([{ lineStart: 2, lineEnd: 5, text: '' }])
        expect(asked).toEqual([])
    })

    /** A click on the Keep of a drawn block, as the page dispatches it to the block's listeners. */
    function clickKeep(child: MarkdownRenderChild, on = '.mn-tab-keep-loop') {
        const stopped: string[] = []
        const event = {
            target: { closest: (selector: string) => (selector === on ? {} : null) },
            stopPropagation: () => stopped.push('stop'),
            preventDefault: () => stopped.push('prevent')
        }
        const listeners = fake<{
            domEvents: { type: string; callback: (event: unknown) => unknown }[]
        }>(child).domEvents.filter((e) => e.type === 'click')
        for (const listener of listeners) listener.callback(event)
        return stopped
    }

    it("Keep that can't write stops before the chip: nothing said, Keep stays", async () => {
        const { draw } = await setup({ canKeep: false })
        await draw(OLD, 2)
        // The click never reaches the chip, so the block neither hides Keep nor says "Loop kept".
        expect(clickKeep(children[0]!)).toEqual(['stop', 'prevent'])
        expect(writes).toEqual([])
        // Other clicks in the block go on.
        expect(clickKeep(children[0]!, '.mn-tab-clear')).toEqual([])
    })

    it("Keep's check runs on the way in: before the chip's own listener", async () => {
        const { draw } = await setup({ canKeep: false })
        await draw(OLD, 2)
        const clicks = fake<{ domEvents: { type: string; options?: unknown }[] }>(
            children[0]!
        ).domEvents.filter((e) => e.type === 'click')
        // The check and the listener that keeps a callout drawn, both on the way in.
        expect(clicks.map((e) => e.options)).toEqual([{ capture: true }, { capture: true }])
    })

    it('Keep that can write goes on to the chip', async () => {
        const { draw } = await setup({ canKeep: true })
        await draw(OLD, 2)
        expect(clickKeep(children[0]!)).toEqual([])
    })

    it('no Keep on a canvas card: its text is no note', async () => {
        const { draw } = await setup()
        await draw(OLD, 2, 'pane', 'Board.canvas')
        expect(drawn[0]!.keepLoop).toBeNull()
        expect(drawn[0]!.keep).toBeNull()
    })
})
