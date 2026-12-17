import { describe, expect, it, mock } from 'bun:test'
import type { MarkdownRenderChild } from 'obsidian'
import type { TabOptions, TabResult } from '@dsebastien/music-notation/tab'
import { KEEP_VIEW_FOCUS_MS, KeepViewFocus } from './keep-view-focus'
import type { BlockPlace } from './keep-view-focus'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

/** A page: its body, the element that has the focus, and its `focusin` listeners. */
function page() {
    const body = { isConnected: true }
    const listeners = new Set<(event: { target: unknown }) => void>()
    const doc = {
        body,
        documentElement: {},
        activeElement: body as unknown,
        listeners,
        addEventListener: (type: string, run: (event: { target: unknown }) => void) => {
            if (type === 'focusin') listeners.add(run)
        },
        removeEventListener: (type: string, run: (event: { target: unknown }) => void) => {
            if (type === 'focusin') listeners.delete(run)
        },
        /** The focus goes to `target`: `focusin` fires on the page. */
        focusOn: (target: unknown) => {
            doc.activeElement = target
            for (const run of [...listeners]) run({ target })
        }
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
    return { wait, waiting }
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

describe('KeepViewFocus (#165)', () => {
    it('gives the focus to the new block at the place that asked, once', () => {
        const { asDoc } = page()
        const focus = new KeepViewFocus(() => 0, noTimer)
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
        const focus = new KeepViewFocus(() => 0, noTimer)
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
        const focus = new KeepViewFocus(() => 0, noTimer)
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
        const focus = new KeepViewFocus(() => 0, noTimer)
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
        const focus = new KeepViewFocus(() => 0, noTimer)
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
        const focus = new KeepViewFocus(() => 0, noTimer)
        focus.ask(at(4), NEW, block(asDoc))
        expect(focus.settle(written(4), asDoc, () => false)).toBe(false)
        expect(focus.settle(written(4), asDoc, () => true)).toBe(true)
    })

    it('does nothing once the request expired', () => {
        const { asDoc } = page()
        let now = 1000
        const focus = new KeepViewFocus(() => now, noTimer)
        focus.ask(at(4), NEW, block(asDoc))
        now += KEEP_VIEW_FOCUS_MS + 1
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
        const focus = new KeepViewFocus(() => 0, noTimer)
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
        const focus = new KeepViewFocus(() => 0, noTimer)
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
        const focus = new KeepViewFocus(() => 0, noTimer)
        focus.ask(null, NEW, block(asDoc))
        expect(focus.settle(written(4), asDoc, () => true)).toBe(false)
        focus.ask(at(4), NEW, block(asDoc))
        focus.clear()
        expect(focus.settle(written(4), asDoc, () => true)).toBe(false)
    })
})

describe('KeepViewFocus: a focus moved on purpose ends the request (#165)', () => {
    it('drops the request when the focus goes outside the block that asked', () => {
        const { doc, asDoc } = page()
        const focus = new KeepViewFocus(() => 0, noTimer)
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
        const focus = new KeepViewFocus(() => 0, noTimer)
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
        const focus = new KeepViewFocus(() => 0, noTimer)
        focus.ask(at(4), NEW, block(asDoc, [button]))
        doc.focusOn(button)
        expect(doc.listeners.size).toBe(1)
        // The old block goes, the focus with it: the new one takes it.
        button.isConnected = false
        expect(focus.settle(written(4), asDoc, () => true)).toBe(true)
    })

    it("doesn't count its own focus on the new block", () => {
        const { doc, asDoc } = page()
        const focus = new KeepViewFocus(() => 0, noTimer)
        focus.ask(at(4), NEW, block(asDoc))
        const settings = { isConnected: true }
        expect(focus.settle(written(4), asDoc, () => (doc.focusOn(settings), true))).toBe(true)
        expect(doc.activeElement).toBe(settings)
    })

    it('removes its listener when the request ends: used, expired, cleared, replaced', () => {
        const { doc, asDoc } = page()
        const other = page()
        const { wait, waiting } = timers()
        const focus = new KeepViewFocus(() => 0, wait)
        // Used.
        focus.ask(at(4), NEW, block(asDoc))
        expect(waiting.map((w) => w.ms)).toEqual([KEEP_VIEW_FOCUS_MS])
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

describe('Keep this view in tab blocks: the new block takes the focus (#165)', () => {
    /** What each drawn block's Settings button was asked: its pane and source. */
    const focused: string[] = []
    /** Each renderTab call: its source and its Keep this view. */
    const drawn: { source: string; keep: ((staves: 'tab' | 'score' | 'both') => void) | null }[] =
        []

    async function setup() {
        focused.length = 0
        drawn.length = 0
        const real = await import('@dsebastien/music-notation/tab')
        void mock.module('@dsebastien/music-notation/tab', () => ({
            ...real,
            renderTab: (_language: string, source: string, host: HTMLElement, o: TabOptions) => {
                drawn.push({ source, keep: o.onKeepView ?? null })
                const where = (host.closest('*') as { name: string } | null)?.name ?? '?'
                return fake<TabResult>({
                    el: host,
                    api: null,
                    ready: Promise.resolve({ ok: true }),
                    focusSettings: () => focused.push(`${where}: ${source}`) > 0,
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
                keepView: () => {}
            }
        )
        blocks.sync()
        const { doc, asDoc } = page()
        Object.assign(doc, {
            defaultView: { getComputedStyle: () => ({ color: '' }), setTimeout: () => 0 }
        })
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
            sourcePath = 'Song.md'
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
                getSectionInfo: () => ({ lineStart: line, lineEnd: line + 3, text: '' }),
                addChild: (child: MarkdownRenderChild) => child.onload()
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
})
