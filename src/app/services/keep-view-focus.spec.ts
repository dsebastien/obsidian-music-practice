import { describe, expect, it, mock } from 'bun:test'
import type { MarkdownRenderChild } from 'obsidian'
import type { TabOptions, TabResult } from '@dsebastien/music-notation/tab'
import { KEEP_VIEW_FOCUS_MS, KeepViewFocus } from './keep-view-focus'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

/** A page: its body, and the element that has the focus. */
function page() {
    const body = { isConnected: true }
    const doc = { body, documentElement: {}, activeElement: body as unknown }
    return { doc, asDoc: fake<Document>(doc) }
}

/** A block's element in `doc`: what it holds, for `contains`. */
function block(doc: Document, holds: unknown[] = []) {
    return fake<HTMLElement>({ ownerDocument: doc, contains: (n: unknown) => holds.includes(n) })
}

const at = (line: number, sourcePath = 'Song.md') => ({ sourcePath, line })

describe('KeepViewFocus (#165)', () => {
    it('gives the focus to the new block at the place that asked, once', () => {
        const { asDoc } = page()
        const focus = new KeepViewFocus(() => 0)
        focus.ask(at(4), block(asDoc))
        const took: string[] = []
        expect(focus.settle(at(4), asDoc, () => took.push('settings') > 0)).toBe(true)
        expect(took).toEqual(['settings'])
        // Used: a later draw at the same place does nothing.
        expect(focus.settle(at(4), asDoc, () => took.push('again') > 0)).toBe(false)
        expect(took).toEqual(['settings'])
    })

    it('leaves the focus to the blocks at other places, and in other notes or windows', () => {
        const { asDoc } = page()
        const other = page().asDoc
        const focus = new KeepViewFocus(() => 0)
        focus.ask(at(4), block(asDoc))
        const took: string[] = []
        const settle = (place: ReturnType<typeof at>, doc = asDoc) =>
            focus.settle(place, doc, () => took.push(`${place.sourcePath}:${place.line}`) > 0)
        expect(settle(at(12))).toBe(false)
        expect(settle(at(4, 'Other.md'))).toBe(false)
        expect(settle(at(4), other)).toBe(false)
        expect(focus.settle(null, asDoc, () => took.push('unknown') > 0)).toBe(false)
        expect(took).toEqual([])
        // The request still waits for its own block.
        expect(settle(at(4))).toBe(true)
        expect(took).toEqual(['Song.md:4'])
    })

    it('waits for the copy that shows: a hidden copy cannot take the focus', () => {
        // A note in reading view also draws its live preview copy, hidden.
        const { asDoc } = page()
        const focus = new KeepViewFocus(() => 0)
        focus.ask(at(4), block(asDoc))
        expect(focus.settle(at(4), asDoc, () => false)).toBe(false)
        expect(focus.settle(at(4), asDoc, () => true)).toBe(true)
    })

    it('does nothing once the request expired', () => {
        const { asDoc } = page()
        let now = 1000
        const focus = new KeepViewFocus(() => now)
        focus.ask(at(4), block(asDoc))
        now += KEEP_VIEW_FOCUS_MS + 1
        let called = false
        expect(focus.settle(at(4), asDoc, () => (called = true))).toBe(false)
        expect(called).toBe(false)
        // Forgotten, even if the clock went back.
        now = 1000
        expect(focus.settle(at(4), asDoc, () => (called = true))).toBe(false)
        expect(called).toBe(false)
    })

    it('never takes the focus the user moved somewhere else', () => {
        const { doc, asDoc } = page()
        const focus = new KeepViewFocus(() => 0)
        focus.ask(at(4), block(asDoc))
        // The user clicked in the editor before the new block was drawn.
        doc.activeElement = { isConnected: true }
        let called = false
        expect(focus.settle(at(4), asDoc, () => (called = true))).toBe(false)
        expect(called).toBe(false)
        // Dropped: when the focus falls to the body later, it stays there.
        doc.activeElement = doc.body
        expect(focus.settle(at(4), asDoc, () => (called = true))).toBe(false)
        expect(called).toBe(false)
    })

    it('moves a focus left in the old block, or lost with it', () => {
        const { doc, asDoc } = page()
        const keep = { isConnected: true }
        const focus = new KeepViewFocus(() => 0)
        focus.ask(at(4), block(asDoc, [keep]))
        // Still on Keep this view, in the old block.
        doc.activeElement = keep
        expect(focus.settle(at(4), asDoc, () => true)).toBe(true)
        // On an element removed from the page.
        focus.ask(at(4), block(asDoc))
        doc.activeElement = { isConnected: false }
        expect(focus.settle(at(4), asDoc, () => true)).toBe(true)
    })

    it('asks nothing when the place is unknown, and forgets on clear', () => {
        const { asDoc } = page()
        const focus = new KeepViewFocus(() => 0)
        focus.ask(null, block(asDoc))
        expect(focus.settle(at(4), asDoc, () => true)).toBe(false)
        focus.ask(at(4), block(asDoc))
        focus.clear()
        expect(focus.settle(at(4), asDoc, () => true)).toBe(false)
    })
})

describe('Keep this view in tab blocks: the new block takes the focus (#165)', () => {
    /** What each drawn block's Settings button was asked. */
    const focused: string[] = []
    /** Each renderTab call: its source and its Keep this view. */
    const drawn: { source: string; keep: ((staves: 'tab' | 'score' | 'both') => void) | null }[] =
        []

    async function setup() {
        const real = await import('@dsebastien/music-notation/tab')
        void mock.module('@dsebastien/music-notation/tab', () => ({
            ...real,
            renderTab: (_language: string, source: string, host: HTMLElement, o: TabOptions) => {
                drawn.push({ source, keep: o.onKeepView ?? null })
                return fake<TabResult>({
                    el: host,
                    api: null,
                    ready: Promise.resolve({ ok: true }),
                    focusSettings: () => focused.push(source) > 0,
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
        Object.assign(doc, { defaultView: { getComputedStyle: () => ({ color: '' }) } })
        /** Draws a block at `line` of `sourcePath`, and waits until it is drawn. */
        const draw = async (source: string, line: number, sourcePath = 'Song.md') => {
            const el = fake<HTMLElement>({
                isConnected: true,
                ownerDocument: asDoc,
                contains: () => false,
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
        await draw(':4 0.6 2.5', 2)
        await draw(':4 3.6', 10)
        expect(focused).toEqual([])
        // Keep this view on the first block, then the note draws its blocks again.
        drawn[0]!.keep!('both')
        await draw(':4 3.6', 10)
        expect(focused).toEqual([])
        await draw('staves: both\n:4 0.6 2.5', 2)
        expect(focused).toEqual(['staves: both\n:4 0.6 2.5'])
        // Used once: a further draw of that block keeps the focus where it is.
        await draw('staves: both\n:4 0.6 2.5', 2)
        expect(focused).toEqual(['staves: both\n:4 0.6 2.5'])
    })
})
