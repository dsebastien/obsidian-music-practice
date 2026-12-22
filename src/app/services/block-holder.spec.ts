import { describe, expect, it } from 'bun:test'
import { MarkdownRenderChild } from 'obsidian'
import type { MarkdownPostProcessorContext } from 'obsidian'
import { NotationBlocks } from './notation.service'
import type { NotationHost, TabHost } from './notation.service'
import { addBlock, drawLeftBlocks, leaveBlocks, noteCodeBlocks, removeBlock } from './block-holder'
import type { NoteFiles } from './block-holder'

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

/** What `run` reports as uncaught (`window.reportError`). */
function reportedBy(run: () => void): unknown[] {
    const reported: unknown[] = []
    const was = Object.getOwnPropertyDescriptor(window, 'reportError')!
    window.reportError = (error: unknown) => void reported.push(error)
    try {
        run()
    } finally {
        Object.defineProperty(window, 'reportError', was)
    }
    return reported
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
        const reported = reportedBy(() => leaveBlocks(blocks))
        expect(order).toEqual(['first', 'second', 'third'])
        expect(held().map((h) => h.blocks)).toEqual([0, 0, 0])
        expect(reported).toEqual([problem])
    })

    it('reports the errors of several blocks together, none left out', () => {
        const problems = [new Error('one'), new Error('two')]
        const blocks = problems.map((problem) => {
            const block = new MarkdownRenderChild(fake<HTMLElement>({}))
            block.onunload = () => {
                throw problem
            }
            block.load()
            return block
        })
        const reported = reportedBy(() => leaveBlocks(blocks))
        expect(reported).toHaveLength(1)
        expect((reported[0] as AggregateError).errors).toEqual(problems)
    })
})

describe('leaveBlocks: what it goes through and what it keeps (#165)', () => {
    it('takes the blocks there when it starts, each once, also when the set changes meanwhile', () => {
        const live = new Set<MarkdownRenderChild>()
        const freed: string[] = []
        for (const name of ['a', 'b']) {
            const block = new MarkdownRenderChild(fake<HTMLElement>({}))
            // Its unload drops it, and something it held comes back in the set.
            block.onunload = () => {
                freed.push(name)
                live.delete(block)
                if (freed.length < 5) live.add(new Late(freed))
            }
            block.load()
            live.add(block)
        }
        leaveBlocks(live)
        expect(freed).toEqual(['a', 'b'])
    })

    it('leaves on the window what the next copy of this code reads, with no hold on the page', () => {
        const { ctx } = embed()
        const block = new Block(fake<HTMLElement>({ closest: () => ({}) }))
        addBlock(ctx, block, 'tab', ':4 0.6')
        leaveBlocks([block])
        // The plugin that comes back is another copy of the module: only this name joins them.
        const key = Symbol.for('music-practice.left-blocks')
        const left = [...(Reflect.get(window, key) as Set<{ holder: unknown }>)]
        expect(left).toHaveLength(1)
        expect(left[0]).toMatchObject({
            language: 'tab',
            source: ':4 0.6',
            note: { path: 'Song.md' }
        })
        // Weak: a callout that Obsidian drops while the plugin is off is not kept.
        expect(left[0]!.holder).toBeInstanceOf(WeakRef)
        Reflect.deleteProperty(window, key)
    })
})

/** A block that joins the set while `leaveBlocks` goes through it. */
class Late extends MarkdownRenderChild {
    constructor(private readonly freed: string[]) {
        super(fake<HTMLElement>({}))
        this.load()
    }
    override onunload(): void {
        this.freed.push('late')
    }
}

describe('leaveBlocks and drawLeftBlocks (#165)', () => {
    /** The size observers alive in the element's window: each fires when `show` is called. */
    let observers: (() => void)[] = []
    /** A block's element, in what `closest` finds around it (`around` changes with the page). */
    const elIn = (around: string | null) => {
        const el = {
            around,
            isConnected: true,
            offsetWidth: 600,
            emptied: 0,
            empty: () => void el.emptied++,
            closest: (selector: string) =>
                selector.split(', ').includes(`.${el.around}`) ? {} : null,
            ownerDocument: {
                defaultView: {
                    ResizeObserver: class {
                        constructor(private readonly fire: () => void) {}
                        observe() {
                            observers.push(this.fire)
                        }
                        disconnect() {
                            observers = observers.filter((fire) => fire !== this.fire)
                        }
                    }
                }
            }
        }
        return fake<HTMLElement & typeof el>(el)
    }
    const show = () => {
        for (const fire of [...observers]) fire()
    }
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

    it('draws a block of an embed again, unless Obsidian took its element out of the embed', () => {
        // In live preview, a canvas card or a hover preview the embed keeps the element; in
        // reading view Obsidian draws a new one, and the old one is in no embed any more.
        const { ctx } = embed()
        const kept = elIn('markdown-embed')
        const replaced = elIn('markdown-embed')
        const blocks = [kept, replaced, elIn(null)].map((el) => new Block(el))
        for (const [i, block] of blocks.entries()) addBlock(ctx, block, 'tab', `:4 ${i}.6`)
        leaveBlocks(blocks)
        replaced.around = null
        expect(back(['tab'])).toEqual([['tab', ':4 0.6', 'Song.md']])
        // What a block that threw when it was freed left there is gone.
        expect(kept.emptied).toBe(1)
        expect(back(['tab'])).toEqual([])
    })

    it('draws a block with the present path of its note, renamed before or while it was off', () => {
        const { ctx } = embed()
        const note = { path: 'Song.md' }
        const files = fake<NoteFiles>({
            getFileByPath: (path: string) => (path === note.path ? note : null)
        })
        const block = new Block(elIn('cm-callout'))
        addBlock(ctx, block, 'tab', ':4 0.6', files)
        note.path = 'Renamed.md'
        leaveBlocks([block])
        note.path = 'Songs/Renamed.md'
        expect(back(['tab'])).toEqual([['tab', ':4 0.6', 'Songs/Renamed.md']])
    })

    it('draws a hidden block once, when it shows: alphaTab draws nothing in a width of 0', () => {
        const { ctx } = embed()
        const el = elIn('cm-callout')
        const block = new Block(el)
        addBlock(ctx, block, 'tab', ':4 0.6')
        leaveBlocks([block])
        el.offsetWidth = 0
        const drawn = back(['tab'])
        const [waiting] = observers
        show()
        expect(drawn).toEqual([])
        // The same one waits on: a new one fires at once, and would go on for ever.
        expect(observers[0]).toBe(waiting)
        // A setting changed meanwhile: still one wait.
        back(['tab'])
        expect(observers).toHaveLength(1)
        el.offsetWidth = 600
        show()
        expect(drawn).toEqual([['tab', ':4 0.6', 'Song.md']])
        expect(observers).toEqual([])
        expect(back(['tab'])).toEqual([])
    })

    it('ends the wait of a hidden block with the plugin, for the next one to draw it', () => {
        const { ctx, held } = embed()
        const el = elIn('cm-callout')
        const block = new Block(el)
        addBlock(ctx, block, 'tab', ':4 0.6')
        leaveBlocks([block])
        el.offsetWidth = 0
        const drawn = back(['tab'])
        leaveBlocks([])
        expect(observers).toEqual([])
        expect(held()).toEqual([{ own: true, blocks: 0 }])
        el.offsetWidth = 600
        expect(back(['tab'])).toHaveLength(1)
        expect(drawn).toEqual([])
    })

    it('gives each hidden block its own wait, and ends them all with the plugin', () => {
        const { ctx, held } = embed()
        const els = [0, 1, 2].map(() => elIn('cm-callout'))
        const blocks = els.map((el) => new Block(el))
        for (const [i, block] of blocks.entries()) addBlock(ctx, block, 'tab', `:4 ${i}.6`)
        leaveBlocks(blocks)
        for (const el of els) el.offsetWidth = 0
        const drawn = back(['tab'])
        expect(observers).toHaveLength(3)
        // The last one shows first: it doesn't wait for the others.
        els[2]!.offsetWidth = 600
        show()
        expect(drawn).toEqual([['tab', ':4 2.6', 'Song.md']])
        leaveBlocks([])
        expect(observers).toEqual([])
        expect(held().map((h) => h.blocks)).toEqual([0, 0, 1])
        for (const el of els) el.offsetWidth = 600
        expect(back(['tab'])).toHaveLength(2)
    })

    it('ends the wait of a hidden block when Obsidian drops it', () => {
        const { ctx, kept } = embed()
        const el = elIn('cm-callout')
        const block = new Block(el)
        addBlock(ctx, block, 'tab', ':4 0.6')
        leaveBlocks([block])
        el.offsetWidth = 0
        back(['tab'])
        kept.unload()
        expect(observers).toEqual([])
        expect(back(['tab'])).toEqual([])
    })

    it('draws the others when a block throws, reports it, and does not try that one again', () => {
        const { ctx } = embed()
        const blocks = [0, 1, 2].map(() => new Block(elIn('cm-callout')))
        for (const [i, block] of blocks.entries()) addBlock(ctx, block, 'tab', `:4 ${i}.6`)
        leaveBlocks(blocks)
        const tried: string[] = []
        const problem = new Error('no')
        const turnOn = () =>
            drawLeftBlocks(() => (source) => {
                tried.push(source)
                if (source === ':4 0.6') throw problem
            })
        // Nothing comes out: it would stop the plugin's onload.
        expect(reportedBy(turnOn)).toEqual([problem])
        expect(tried).toEqual([':4 0.6', ':4 1.6', ':4 2.6'])
        // A later sync (a setting changed), or an off and on.
        expect(reportedBy(turnOn)).toEqual([])
        expect(tried).toHaveLength(3)
    })

    it('does not try a hidden block again when it throws once it shows', () => {
        const { ctx } = embed()
        const el = elIn('cm-callout')
        const block = new Block(el)
        addBlock(ctx, block, 'tab', ':4 0.6')
        leaveBlocks([block])
        el.offsetWidth = 0
        const problem = new Error('no')
        let tried = 0
        const turnOn = () =>
            drawLeftBlocks(() => () => {
                tried++
                throw problem
            })
        turnOn()
        el.offsetWidth = 600
        // Out of the observer's own call: the browser reports it, and nothing else runs in it.
        expect(show).toThrow(problem)
        expect(reportedBy(turnOn)).toEqual([])
        expect(tried).toBe(1)
        expect(observers).toEqual([])
    })

    /** A block that Obsidian drew as code: its `pre` in a callout or not, and what replaces it. */
    const codeIn = (around: string | null, language: string, text: string) => {
        const pre = Object.assign(elIn(around), {
            tagName: 'PRE',
            replacedBy: fake<unknown>(null),
            replaceWith: (el: unknown) => void (pre.replacedBy = el)
        })
        const code = {
            parentElement: pre,
            textContent: text,
            classList: { contains: (name: string) => name === `language-${language}` }
        }
        return { pre, code }
    }
    /** What a post-processor gets: a part of the note that holds these blocks. */
    const part = (...codes: { code: unknown }[]) =>
        fake<HTMLElement>({ querySelectorAll: () => codes.map(({ code }) => code) })
    /** The blocks noted on the window; none stays there. */
    const noted = () => {
        const key = Symbol.for('music-practice.left-blocks')
        const left = [...((Reflect.get(window, key) as Set<LeftNote> | undefined) ?? [])]
        Reflect.deleteProperty(window, key)
        return left
    }
    type LeftNote = { holder: unknown; language: string; source: string; note: { path: string } }

    it("notes a code block with its text as written, its note's file and no hold on the page", () => {
        const note = { path: 'Song.md' }
        const files = fake<NoteFiles>({ getFileByPath: () => note })
        // Blank first and last lines, and indentation: only the line end Obsidian adds goes, as it
        // gives the text to a processor. Keep finds the block in the note by this text.
        const { pre, code } = codeIn('cm-callout', 'tab', '\n  :4 0.6\n\n')
        noteCodeBlocks(part({ code }), embed().ctx, ['tab'], files)
        // Renamed before the languages are registered.
        note.path = 'Songs/Renamed.md'
        const [left, ...more] = noted()
        expect(more).toEqual([])
        expect(left).toMatchObject({
            language: 'tab',
            source: '\n  :4 0.6\n',
            note: { path: 'Songs/Renamed.md' }
        })
        expect(left!.holder).toBeInstanceOf(WeakRef)
        expect((left!.holder as WeakRef<MarkdownRenderChild>).deref()?.containerEl).toBe(pre)
    })

    it('leaves inline code alone, also with the class of a language (HTML in a note)', () => {
        // Its parent is the paragraph: drawing there would take the text around it away.
        const { code } = codeIn('cm-callout', 'tab', ':4 0.6')
        const el = fake<HTMLElement>({
            querySelectorAll: (selector: string) => (/\bpre\b/.test(selector) ? [] : [code])
        })
        noteCodeBlocks(el, embed().ctx, ['tab'])
        expect(noted()).toEqual([])
    })

    it("draws the code Obsidian showed in a callout before the plugin's languages", () => {
        // Obsidian starts with the note open: it draws it before the layout is ready.
        const { ctx, held } = embed()
        const callout = codeIn('cm-callout', 'tab', ':4 0.6\n')
        const plain = codeIn(null, 'tab', ':4 1.6\n')
        const other = codeIn('cm-callout', 'js', 'let a\n')
        noteCodeBlocks(part(callout, plain, other), ctx, ['tab', 'playalong'])
        const made: { cls: string; el: HTMLElement }[] = []
        const g = globalThis as { createDiv?: unknown }
        const was = g.createDiv
        g.createDiv = ({ cls }: { cls: string }) => {
            const el = elIn('cm-callout')
            made.push({ cls, el })
            return el
        }
        const blocks: Block[] = []
        try {
            expect(back(['tab'], blocks)).toEqual([['tab', ':4 0.6', 'Song.md']])
        } finally {
            g.createDiv = was
        }
        // As Obsidian does it: the block's own element in place of the code.
        expect(made.map(({ cls }) => cls)).toEqual(['block-language-tab'])
        expect(callout.pre.replacedBy).toBe(made[0]!.el)
        expect(blocks[0]!.containerEl).toBe(made[0]!.el)
        expect([plain.pre.replacedBy, other.pre.replacedBy]).toEqual([null, null])
        expect(held().map((h) => h.blocks)).toEqual([1, 0])
        // An off and on later: drawn again in that element.
        leaveBlocks(blocks)
        const again: Block[] = []
        expect(back(['tab'], again)).toHaveLength(1)
        expect(again[0]!.containerEl).toBe(made[0]!.el)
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

    /** The note, as its vault gives it: a rename changes its path. */
    const file = { path: 'Song.md' }
    /** The plugin's blocks as one load of the plugin makes them; `loads`: the tabs drawn. */
    function load() {
        const processors = new Map<string, Processor>()
        const loads: string[] = []
        const plugin: NotationHost = {
            registerMarkdownCodeBlockProcessor: (language: string, processor: Processor) => {
                processors.set(language, processor)
                return () => {}
            },
            app: {
                workspace: { getLeavesOfType: () => [] },
                vault: fake({ getFileByPath: () => file })
            }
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
            empty: () => {},
            closest: () => (callout ? {} : null)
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

    it('unloads the tabs before the diagrams (a fretboard frees its exercise tab too)', async () => {
        const { blocks, processors } = load()
        const { ctx, kept } = embed()
        const order: string[] = []
        for (const [language, source] of [
            ['chord', 'G'],
            ['tab', ':4 0.6']
        ] as const) {
            await processors.get(language)!(source, el(false), ctx)
            const block = fake<Held>(fake<Held>(kept).children.at(-1)).children[0]!
            block.register(() => void order.push(language))
        }
        blocks.unload()
        expect(order).toEqual(['tab', 'chord'])
    })

    it("keeps a text tab's text, not the alphaTex it draws, for the next draw", async () => {
        const text = ['e', 'B', 'G', 'D', 'A', 'E'].map((s) => `${s}|--0--2--|`).join('\n')
        const { blocks, processors } = load()
        await processors.get('tab')!(text, el(true), embed().ctx)
        blocks.unload()
        const key = Symbol.for('music-practice.left-blocks')
        const left = [...(Reflect.get(window, key) as Set<{ source: string }>)]
        expect(left.map(({ source }) => source)).toEqual([text])
        Reflect.deleteProperty(window, key)
    })

    it('draws the blocks of a callout in live preview again when it is back on', async () => {
        const { blocks, processors } = load()
        const { ctx, held, kept } = embed()
        await processors.get('tab')!(':4 0.6', el(true), ctx)
        await processors.get('chord')!('G', el(true), ctx)
        blocks.unload()
        const back = load()
        expect(back.loads.sort()).toEqual(['chord G', 'tab'])
        expect(held().map((h) => h.blocks)).toEqual([1, 1])
        // Once: a later sync (a setting changed) draws nothing more.
        back.blocks.sync()
        expect(back.loads).toHaveLength(2)
        // The note was renamed: both blocks take its present path.
        file.path = 'Renamed.md'
        back.blocks.unload()
        const again = load()
        expect(
            fake<Held>(kept).children.map(
                (holder) => fake<{ sourcePath: string }>(fake<Held>(holder).children[0]).sourcePath
            )
        ).toEqual(['Renamed.md', 'Renamed.md'])
        again.blocks.unload()
        Reflect.deleteProperty(window, Symbol.for('music-practice.left-blocks'))
    })
})
