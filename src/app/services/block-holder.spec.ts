import { describe, expect, it } from 'bun:test'
import { MarkdownRenderChild } from 'obsidian'
import type { MarkdownPostProcessorContext } from 'obsidian'
import { NotationBlocks } from './notation.service'
import type { NotationHost, TabHost } from './notation.service'
import { addBlock, drawLeftBlocks, leaveBlocks, removeBlock } from './block-holder'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

/** What the setup's component shows of itself (Obsidian keeps these private). */
type Held = { children: MarkdownRenderChild[]; loaded: boolean }

/** An Obsidian component that keeps its blocks after the plugin is turned off (an embed). */
function embed() {
    const kept = new MarkdownRenderChild(fake<HTMLElement>({}))
    kept.load()
    return {
        ctx: fake<MarkdownPostProcessorContext>({
            sourcePath: 'Song.md',
            addChild: (child: MarkdownRenderChild) => void kept.addChild(child),
            getSectionInfo: () => null
        }),
        kept,
        /** What Obsidian still holds, and what is in it. */
        held: () =>
            fake<Held>(kept).children.map((child) => ({
                own: child.constructor === MarkdownRenderChild,
                blocks: fake<Held>(child).children.length
            }))
    }
}

class Block extends MarkdownRenderChild {
    freed = 0
    override onunload(): void {
        this.freed++
    }
}

describe('addBlock and removeBlock (#165)', () => {
    it('loads and unloads the block with the component Obsidian keeps it in', () => {
        const { ctx, kept } = embed()
        const block = new Block(fake<HTMLElement>({}))
        addBlock(ctx, block, 'tab', ':4 0.6')
        expect(fake<Held>(block).loaded).toBe(true)
        kept.unload()
        expect(block.freed).toBe(1)
        // Obsidian dropped it before the plugin is turned off: freed once.
        removeBlock(block)
        expect(block.freed).toBe(1)
    })

    it('frees the block and leaves Obsidian an empty holder of its own class', () => {
        const { ctx, kept, held } = embed()
        const block = new Block(fake<HTMLElement>({}))
        addBlock(ctx, block, 'tab', ':4 0.6')
        removeBlock(block)
        expect(block.freed).toBe(1)
        expect(held()).toEqual([{ own: true, blocks: 0 }])
        kept.unload()
        expect(block.freed).toBe(1)
    })

    it('unloads a block that has no holder', () => {
        const block = new Block(fake<HTMLElement>({}))
        block.load()
        removeBlock(block)
        expect(block.freed).toBe(1)
    })
})

describe('leaveBlocks with a block that throws (#165)', () => {
    it('frees the others, empties every holder and reports the error once', () => {
        const { ctx, held } = embed()
        const order: string[] = []
        const make = (name: string, problem?: Error) => {
            const block = new MarkdownRenderChild(fake<HTMLElement>({}))
            block.onunload = () => {
                order.push(name)
                if (problem) throw problem
            }
            addBlock(ctx, block, 'tab', name)
            return block
        }
        const problem = new Error('no')
        const blocks = [make('first'), make('second', problem), make('third')]
        const reported: unknown[] = []
        const was = window.reportError
        window.reportError = (error: unknown) => void reported.push(error)
        try {
            leaveBlocks(blocks)
        } finally {
            window.reportError = was
        }
        expect(order).toEqual(['first', 'second', 'third'])
        expect(held().map((h) => h.blocks)).toEqual([0, 0, 0])
        expect(reported).toEqual([problem])
    })
})

describe('leaveBlocks and drawLeftBlocks (#165)', () => {
    /** A block's element, in what `closest` finds around it. */
    const elIn = (around: string | null) =>
        fake<HTMLElement>({
            closest: () =>
                around ? { classList: { contains: (name: string) => name === around } } : null
        })
    /** The plugin turned on: what it draws again, each as [language, source, path]. */
    const back = (languages: string[], blocks: Block[] = []) => {
        const drawn: string[][] = []
        drawLeftBlocks((language) =>
            languages.includes(language)
                ? (source, el, ctx) => {
                      drawn.push([language, source, ctx.sourcePath])
                      const block = new Block(el)
                      blocks.push(block)
                      addBlock(ctx, block, language, source)
                  }
                : undefined
        )
        return drawn
    }

    it('draws a block of a callout again in its element, in the holder Obsidian has', () => {
        const { ctx, held, kept } = embed()
        const el = elIn('cm-callout')
        const block = new Block(el)
        addBlock(ctx, block, 'tab', ':4 0.6')
        let last = block
        for (let i = 0; i < 3; i++) {
            const blocks: Block[] = []
            leaveBlocks([last])
            expect(held()).toEqual([{ own: true, blocks: 0 }])
            expect(back(['tab'], blocks)).toEqual([['tab', ':4 0.6', 'Song.md']])
            last = blocks[0]!
            expect(last.containerEl).toBe(el)
            // One holder, however many times the plugin is turned off and on.
            expect(held()).toEqual([{ own: true, blocks: 1 }])
        }
        // Obsidian drops the callout: the block drawn again goes with it.
        kept.unload()
        expect(last.freed).toBe(1)
        expect(back(['tab'])).toEqual([])
    })

    it('leaves the blocks Obsidian draws again itself: outside a callout, in an embed', () => {
        const { ctx } = embed()
        const blocks = [new Block(elIn(null)), new Block(elIn('markdown-embed'))]
        for (const block of blocks) addBlock(ctx, block, 'tab', ':4 0.6')
        leaveBlocks(blocks)
        expect(back(['tab'])).toEqual([])
    })

    it('draws nothing in a callout that is gone, and keeps the blocks of other languages', () => {
        const gone = embed()
        const a = new Block(elIn('cm-callout'))
        addBlock(gone.ctx, a, 'tab', ':4 0.6')
        const open = embed()
        const b = new Block(elIn('cm-callout'))
        addBlock(open.ctx, b, 'playalong', 'file: a.mp3')
        leaveBlocks([a, b])
        gone.kept.unload()
        expect(back(['tab'])).toEqual([])
        expect(back(['playalong'])).toEqual([['playalong', 'file: a.mp3', 'Song.md']])
        expect(back(['playalong'])).toEqual([])
    })
})

describe('NotationBlocks turned off and on (#165)', () => {
    type Processor = Parameters<NotationHost['registerMarkdownCodeBlockProcessor']>[1]

    /** The plugin's blocks as one load of the plugin makes them; `loads`: the tabs drawn. */
    function load() {
        const processors = new Map<string, Processor>()
        const loads: string[] = []
        const plugin: NotationHost = {
            registerMarkdownCodeBlockProcessor: (language: string, processor: Processor) => {
                processors.set(language, processor)
                return () => {}
            },
            app: { workspace: { getLeavesOfType: () => [] } }
        }
        const tabs: TabHost = {
            runtime: fake({
                module: () => {
                    loads.push('tab')
                    return new Promise(() => {})
                }
            }),
            resolveFile: () => Promise.resolve(null)
        }
        const blocks = new NotationBlocks(
            plugin,
            fake(() => new Proxy({}, { get: () => true })),
            undefined,
            () => false,
            (language, source, el) => {
                loads.push(`${language} ${source}`)
                return { ok: true, el, error: null, picks: [], destroy: () => {} }
            },
            undefined,
            undefined,
            tabs
        )
        blocks.sync()
        return { blocks, processors, loads }
    }
    const el = (callout: boolean) =>
        fake<HTMLElement>({
            isConnected: true,
            ownerDocument: { defaultView: {} },
            createDiv: () => ({ remove: () => {} }),
            onWindowMigrated: () => () => {},
            closest: () => (callout ? { classList: { contains: () => true } } : null)
        })

    it('leaves none of its blocks in a component of Obsidian that lives on', async () => {
        const { blocks, processors } = load()
        const { ctx, held } = embed()
        await processors.get('tab')!(':4 0.6', el(false), ctx)
        await processors.get('chord')!('G', el(false), ctx)
        expect(held().map((h) => h.blocks)).toEqual([1, 1])
        blocks.unload()
        expect(held()).toEqual([
            { own: true, blocks: 0 },
            { own: true, blocks: 0 }
        ])
        // Outside a callout, Obsidian asks for them again itself.
        expect(load().loads).toEqual([])
    })

    it('draws the blocks of a callout in live preview again when it is back on', async () => {
        const { blocks, processors } = load()
        const { ctx, held } = embed()
        await processors.get('tab')!(':4 0.6', el(true), ctx)
        await processors.get('chord')!('G', el(true), ctx)
        blocks.unload()
        const back = load()
        expect(back.loads.sort()).toEqual(['chord G', 'tab'])
        expect(held().map((h) => h.blocks)).toEqual([1, 1])
        // Once: a later sync (a setting changed) draws nothing more.
        back.blocks.sync()
        expect(back.loads).toHaveLength(2)
        back.blocks.unload()
        Reflect.deleteProperty(window, Symbol.for('music-practice.left-blocks'))
    })
})
