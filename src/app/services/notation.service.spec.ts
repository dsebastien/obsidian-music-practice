import { describe, expect, it } from 'bun:test'
import {
    NotationBlocks,
    isTextTab,
    processorExists,
    showSource,
    splitSettings
} from './notation.service'
import type { NotationHost, NotationToggles, TabHost } from './notation.service'
import type {
    LayoutDefaults,
    NotationLanguage,
    RenderOptions,
    RenderResult
} from '@dsebastien/music-notation'
import { TFile } from 'obsidian'
import type { App, MarkdownRenderChild } from 'obsidian'
import { TextTabConverter } from './text-tab.service'
import { textTabToAlphaTex } from '@dsebastien/music-notation'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

/** The block in what the plugin gives Obsidian (a plain holder, see `block-holder.ts`). */
const blockIn = <T>(holder: T): T => (holder as { children?: T[] }).children?.[0] ?? holder

const allOn = (): NotationToggles => ({
    chord: true,
    chords: true,
    keyboard: true,
    fretboard: true,
    tab: true,
    score: true,
    strum: true,
    progression: true,
    circle: true,
    picking: true
})

/** A plugin whose registrations are recorded; `refuse` languages throw like Obsidian does. */
function fakePlugin(refuse: string[] = []) {
    const calls: string[] = []
    const plugin: NotationHost = {
        registerMarkdownCodeBlockProcessor: (language: string) => {
            calls.push(language)
            if (refuse.includes(language))
                throw new Error(
                    `Code block postprocessor for language ${language} is already registered`
                )
            return () => {}
        },
        app: { workspace: { getLeavesOfType: () => [] } }
    }
    return { plugin, calls }
}

describe('NotationBlocks', () => {
    it('registers every language turned on, once', () => {
        const { plugin, calls } = fakePlugin()
        const blocks = new NotationBlocks(plugin, allOn, undefined, () => false)
        blocks.sync()
        blocks.sync()
        expect(calls).toEqual([
            'chord',
            'chords',
            'keyboard',
            'fretboard',
            'strum',
            'picking',
            'progression',
            'circle'
        ])
        expect(blocks.status('chord')).toBe('on')
    })

    it('skips languages turned off, and registers them when turned on', () => {
        const { plugin, calls } = fakePlugin()
        const toggles = { ...allOn(), chords: false }
        const blocks = new NotationBlocks(
            plugin,
            () => toggles,
            undefined,
            () => false
        )
        blocks.sync()
        expect(calls).not.toContain('chords')
        expect(blocks.status('chords')).toBe('off')
        toggles.chords = true
        blocks.sync()
        expect(calls).toContain('chords')
        expect(blocks.status('chords')).toBe('on')
    })

    it("leaves another plugin's language alone without trying to register it", () => {
        const { plugin, calls } = fakePlugin()
        const blocks = new NotationBlocks(plugin, allOn, undefined, (l) => l === 'chord')
        blocks.sync()
        expect(calls).not.toContain('chord')
        expect(blocks.status('chord')).toBe('taken')
    })

    it('tries a refused registration only once when the registry is unreadable', () => {
        const { plugin, calls } = fakePlugin(['keyboard'])
        const blocks = new NotationBlocks(plugin, allOn, undefined, () => null)
        blocks.sync()
        blocks.sync()
        blocks.sync()
        expect(calls.filter((l) => l === 'keyboard')).toHaveLength(1)
        expect(blocks.status('keyboard')).toBe('taken')
        expect(blocks.status('fretboard')).toBe('on')
    })

    it("reads no registry when Obsidian doesn't expose one", () => {
        expect(processorExists('chord')).toBeNull()
    })
})

/** A block's element; `migrate()` moves it to another window (Obsidian's onWindowMigrated). */
function hostEl() {
    const listeners: (() => unknown)[] = []
    let win: object | null = null
    const el = fake<HTMLElement>({
        onWindowMigrated: (listener: () => unknown) => {
            listeners.push(listener)
            return () => {}
        }
    })
    // Its window, which `moveTo` changes without an event (a move before the block is loaded).
    Object.defineProperty(el, 'ownerDocument', { get: () => ({ defaultView: win }) })
    return {
        el,
        migrate: () => listeners.forEach((listener) => listener()),
        moveTo: (to: object) => (win = to)
    }
}

describe('NotationBlocks layout', () => {
    type Register = NotationHost['registerMarkdownCodeBlockProcessor']
    type Processor = Parameters<Register>[1]
    type Context = Parameters<Processor>[2]

    function setup() {
        const processors = new Map<string, Processor>()
        const plugin: NotationHost = {
            registerMarkdownCodeBlockProcessor: (language: string, processor: Processor) => {
                processors.set(language, processor)
                return () => {}
            },
            app: { workspace: { getLeavesOfType: () => [] } }
        }
        let layout: LayoutDefaults = {}
        const drawn: { source: string; options: RenderOptions; destroyed: boolean }[] = []
        const render = (
            _language: NotationLanguage,
            source: string,
            host: HTMLElement,
            options: RenderOptions = {}
        ): RenderResult => {
            const entry = { source, options, destroyed: false }
            drawn.push(entry)
            return {
                ok: true,
                el: host,
                error: null,
                picks: [],
                destroy: () => (entry.destroyed = true)
            }
        }
        const blocks = new NotationBlocks(
            plugin,
            allOn,
            () => layout,
            () => false,
            render
        )
        blocks.sync()
        const children: MarkdownRenderChild[] = []
        const ctx: Pick<Context, 'addChild'> = {
            addChild: (child) => {
                children.push(blockIn(child))
                child.load()
            }
        }
        const hosts: ReturnType<typeof hostEl>[] = []
        const draw = (source: string) => {
            const host = hostEl()
            hosts.push(host)
            void processors.get('chord')!(source, host.el, ctx as Context)
        }
        return {
            blocks,
            draw,
            drawn,
            children,
            hosts,
            processors,
            set: (l: LayoutDefaults) => (layout = l)
        }
    }

    it('draws with the layout settings', () => {
        const { draw, drawn, set } = setup()
        set({ orientation: { chord: 'horizontal' }, hand: 'left' })
        draw('A x02220')
        expect(drawn[0]!.options.orientation).toEqual({ chord: 'horizontal' })
        expect(drawn[0]!.options.hand).toBe('left')
        expect(drawn[0]!.options.voicings).toBeDefined()
    })

    it('redraws every block on screen in place when the layout changes, and forgets unloaded ones', () => {
        const { blocks, draw, drawn, children, set } = setup()
        draw('A x02220')
        draw('C x32010')
        set({ hand: 'left' })
        blocks.redrawLayout()
        expect(drawn.map((d) => d.destroyed)).toEqual([true, true, false, false])
        expect(drawn.slice(2).map((d) => [d.source, d.options.hand])).toEqual([
            ['A x02220', 'left'],
            ['C x32010', 'left']
        ])
        children[0]!.unload()
        blocks.redrawLayout()
        expect(drawn.slice(4).map((d) => d.source)).toEqual(['C x32010'])
    })

    it('redraws a diagram moved to another window before it was loaded (no event fires)', () => {
        const { drawn, processors } = setup()
        const host = hostEl()
        let child: MarkdownRenderChild | null = null
        const later: Pick<Context, 'addChild'> = { addChild: (c) => (child = c) }
        void processors.get('chord')!('A x02220', host.el, later as Context)
        // Drawn in one window, moved to a popout, then loaded.
        host.moveTo({})
        child!.load()
        expect(drawn.map((d) => d.destroyed)).toEqual([true, false])
        // Loaded where it was drawn: no second drawing.
        const { drawn: again, processors: p2 } = setup()
        const still = hostEl()
        let c2: MarkdownRenderChild | null = null
        const later2: Pick<Context, 'addChild'> = { addChild: (c) => (c2 = c) }
        void p2.get('chord')!('A x02220', still.el, later2 as Context)
        c2!.load()
        expect(again).toHaveLength(1)
    })

    it('redraws a diagram moved to another window, so it plays through that window', () => {
        const { draw, drawn, hosts } = setup()
        draw('A x02220')
        draw('C x32010')
        hosts[1]!.migrate()
        expect(drawn.map((d) => [d.source, d.destroyed])).toEqual([
            ['A x02220', false],
            ['C x32010', true],
            ['C x32010', false]
        ])
    })
})

describe('NotationBlocks and note properties', () => {
    type Register = NotationHost['registerMarkdownCodeBlockProcessor']
    type Processor = Parameters<Register>[1]
    type Context = Parameters<Processor>[2]

    function setup(notes: Record<string, Record<string, unknown>>) {
        const processors = new Map<string, Processor>()
        const plugin: NotationHost = {
            registerMarkdownCodeBlockProcessor: (language: string, processor: Processor) => {
                processors.set(language, processor)
                return () => {}
            },
            app: { workspace: { getLeavesOfType: () => [] } }
        }
        const drawn: { source: string; properties: unknown }[] = []
        const render = (
            _language: NotationLanguage,
            source: string,
            host: HTMLElement,
            options: RenderOptions = {}
        ): RenderResult => {
            drawn.push({ source, properties: options.properties })
            return { ok: true, el: host, error: null, picks: [], destroy: () => {} }
        }
        const blocks = new NotationBlocks(
            plugin,
            allOn,
            () => ({}),
            () => false,
            render,
            (path) => (notes[path] ? { properties: notes[path], instrument: 'guitar' } : null)
        )
        blocks.sync()
        const children: MarkdownRenderChild[] = []
        const draw = (source: string, sourcePath: string) => {
            const ctx: Pick<Context, 'addChild' | 'sourcePath'> = {
                sourcePath,
                addChild: (child) => {
                    children.push(blockIn(child))
                    child.load()
                }
            }
            void processors.get('chord')!(source, hostEl().el, ctx as Context)
        }
        return { blocks, draw, drawn, children }
    }

    it('gives empty blocks the note properties, and blocks with content none', () => {
        const notes = { 'A.md': { chord_symbol: 'A', frets: 'x02220' } }
        const { draw, drawn } = setup(notes)
        draw('', 'A.md')
        draw('G 320003', 'A.md')
        expect(drawn[0]!.properties).toEqual(notes['A.md'])
        expect(drawn[1]!.properties).toBeUndefined()
    })

    it('redraws a note blocks only when their properties make another block', () => {
        const notes: Record<string, Record<string, unknown>> = {
            'A.md': { chord_symbol: 'A', frets: 'x02220' }
        }
        const { blocks, draw, drawn } = setup(notes)
        draw('', 'A.md')
        blocks.redrawNote('A.md')
        expect(drawn).toHaveLength(1)
        notes['A.md'] = { chord_symbol: 'A', frets: 'x02220', mastery: '30 - Can play slowly' }
        blocks.redrawNote('A.md')
        expect(drawn).toHaveLength(1)
        notes['A.md'] = { chord_symbol: 'Am', frets: 'x02210' }
        blocks.redrawNote('A.md')
        expect(drawn).toHaveLength(2)
    })

    it('draws the source Music Practice makes for an empty block, and redraws when it changes (#56)', () => {
        const processors = new Map<string, Processor>()
        const plugin: NotationHost = {
            registerMarkdownCodeBlockProcessor: (language: string, processor: Processor) => {
                processors.set(language, processor)
                return () => {}
            },
            app: { workspace: { getLeavesOfType: () => [] } }
        }
        const drawn: { source: string; properties: unknown }[] = []
        const render = (
            _language: NotationLanguage,
            source: string,
            host: HTMLElement,
            options: RenderOptions = {}
        ): RenderResult => {
            drawn.push({ source, properties: options.properties })
            return { ok: true, el: host, error: null, picks: [], destroy: () => {} }
        }
        let own: string | null = 'arpeggio: Am7\nshape: E'
        const blocks = new NotationBlocks(
            plugin,
            allOn,
            () => ({}),
            () => false,
            render,
            () => ({ properties: { chord_symbol: 'Am7' }, instrument: 'guitar' }),
            () => false,
            null,
            (_path, language) => (language === 'fretboard' ? own : null)
        )
        blocks.sync()
        const ctx: Pick<Context, 'addChild' | 'sourcePath'> = {
            sourcePath: 'Am7.md',
            addChild: (child) => child.load()
        }
        void processors.get('fretboard')!('', hostEl().el, ctx as Context)
        void processors.get('fretboard')!('scale: A minor', hostEl().el, ctx as Context)
        expect(drawn[0]).toEqual({ source: 'arpeggio: Am7\nshape: E', properties: undefined })
        expect(drawn[1]).toEqual({ source: 'scale: A minor', properties: undefined })
        blocks.redrawNote('Am7.md')
        expect(drawn).toHaveLength(2)
        own = 'arpeggio: Am7\nshape: A'
        blocks.redrawNote('Am7.md')
        expect(drawn).toHaveLength(3)
        expect(drawn[2]!.source).toBe('arpeggio: Am7\nshape: A')
        // No source of its own: the library draws from the note's properties.
        own = null
        blocks.redrawNote('Am7.md')
        expect(drawn[3]).toEqual({ source: '', properties: { chord_symbol: 'Am7' } })
    })

    it('follows a renamed note', () => {
        const notes: Record<string, Record<string, unknown>> = {
            'A.md': { chord_symbol: 'A', frets: 'x02220' }
        }
        const { blocks, draw, drawn } = setup(notes)
        draw('', 'A.md')
        notes['B.md'] = { chord_symbol: 'Am', frets: 'x02210' }
        delete notes['A.md']
        blocks.renamed('A.md', 'B.md')
        blocks.redrawNote('B.md')
        expect(drawn).toHaveLength(2)
        expect(drawn[1]!.properties).toEqual(notes['B.md'])
    })
})

describe('NotationBlocks: tabs and scores', () => {
    type Register = NotationHost['registerMarkdownCodeBlockProcessor']
    type Processor = Parameters<Register>[1]
    type Context = Parameters<Processor>[2]

    /** An element recording what's created in it (Obsidian's createEl). */
    function fakeEl(clicks: (() => void)[] = []) {
        const made: { tag: string; cls?: string; text?: string }[] = []
        const el = {
            createEl: (tag: string, options: { cls?: string; text?: string } = {}) => {
                const { cls, text } = options
                made.push({ tag, ...(cls ? { cls } : {}), ...(text ? { text } : {}) })
                return el
            },
            addEventListener: (type: string, listener: (event: unknown) => void) => {
                const event = { preventDefault: () => {}, stopPropagation: () => {} }
                if (type === 'click') clicks.push(() => listener(event))
            }
        }
        return { el: fake<HTMLElement>(el), made }
    }

    function setup(toggles: NotationToggles = allOn(), taken: string[] = []) {
        const processors = new Map<string, Processor>()
        const plugin: NotationHost = {
            registerMarkdownCodeBlockProcessor: (language: string, processor: Processor) => {
                processors.set(language, processor)
                return () => {}
            },
            app: { workspace: { getLeavesOfType: () => [] } }
        }
        const converted: string[] = []
        const kept: string[] = []
        const tabs: TabHost = {
            runtime: {} as TabHost['runtime'],
            resolveFile: () => Promise.resolve(null),
            convert: (request) => converted.push(request.source),
            keepView: (request, staves) => kept.push(`${request.source} → ${staves}`)
        }
        const blocks = new NotationBlocks(
            plugin,
            () => toggles,
            undefined,
            (l) => taken.includes(l),
            undefined,
            undefined,
            undefined,
            tabs
        )
        blocks.sync()
        const children: MarkdownRenderChild[] = []
        const clicks: (() => void)[] = []
        const draw = (language: string, source: string, sourcePath = 'Song.md') => {
            const { el, made } = fakeEl(clicks)
            const ctx: Pick<Context, 'addChild' | 'sourcePath' | 'getSectionInfo'> = {
                sourcePath,
                addChild: (child) => children.push(blockIn(child)),
                getSectionInfo: () => null
            }
            void processors.get(language)!(source, el, ctx as Context)
            return made
        }
        return { blocks, processors, draw, children, clicks, converted, kept }
    }

    it('registers tab and score only with a tab host, unless another plugin has them', () => {
        expect([...setup().processors.keys()]).toContain('score')
        const { blocks, processors } = setup(allOn(), ['tab'])
        expect(processors.has('tab')).toBe(false)
        expect(blocks.status('tab')).toBe('taken')
        const { plugin, calls } = fakePlugin()
        new NotationBlocks(plugin, allOn, undefined, () => false).sync()
        expect(calls).not.toContain('tab')
    })

    it('draws alphaTex through alphaTab', () => {
        const { draw, children } = setup()
        const made = draw('tab', ':4 0.6 2.5 2.4 1.3')
        expect(made).toEqual([])
        expect(children).toHaveLength(1)
    })

    /** What a tab block drew: its child, with what it draws (TabChild). */
    type Drawn = {
        source: string
        textTab: { text: string; edit: (() => void) | null } | null
        keepView: ((staves: string) => void) | null
    }
    const TEXT =
        'e|-----0---|\nB|---1-----|\nG|-2-------|\nD|---------|\nA|---------|\nE|---------|'

    it('draws a plain-text tab as tablature, converted in memory (#84)', () => {
        const { draw, children, converted } = setup()
        expect(draw('tab', TEXT)).toEqual([])
        expect(children).toHaveLength(1)
        const child = fake<Drawn>(children[0])
        expect(child.source).toBe(textTabToAlphaTex(TEXT)!)
        expect(child.textTab!.text).toBe(TEXT)
        // Edit as alphaTex converts the block as written, in its note.
        child.textTab!.edit!()
        expect(converted).toEqual([TEXT])
    })

    it("keeps a text tab's settings lines above its alphaTex", () => {
        const { draw, children } = setup()
        draw('score', `staves: both\ntracks: 1\n\n${TEXT}`)
        const child = fake<Drawn>(children[0])
        expect(child.source).toBe(`staves: both\ntracks: 1\n${textTabToAlphaTex(TEXT)!}`)
    })

    it('passes every setting line of a text tab to the library, loop: and hand: included', () => {
        const { draw, children } = setup()
        draw('tab', `loop: 5-8\nhand: left\nstaves: both\nsolo: 2\n\n${TEXT}`)
        const child = fake<Drawn>(children[0])
        expect(child.source).toBe(
            `loop: 5-8\nhand: left\nstaves: both\nsolo: 2\n${textTabToAlphaTex(TEXT)!}`
        )
        expect(child.textTab!.text).toBe(`loop: 5-8\nhand: left\nstaves: both\nsolo: 2\n\n${TEXT}`)
    })

    it('offers no note changes on a canvas card (its text is no note)', () => {
        const { draw, children } = setup()
        draw('tab', TEXT, 'Board.canvas')
        draw('tab', ':4 0.6', 'Board.canvas')
        expect(children.map((c) => fake<Drawn>(c).textTab?.edit ?? null)).toEqual([null, null])
        expect(children.map((c) => fake<Drawn>(c).keepView)).toEqual([null, null])
    })

    it('shows blank staves as code, and draws the text tabs the library reads', () => {
        const { draw, children } = setup()
        const blank = 'e|--------|\nB|--------|\nG|--------|'
        // A blank stave is a template: the library reads it as empty bars, but it stays text.
        expect(draw('tab', blank)).toEqual([
            { tag: 'pre' },
            { tag: 'code', cls: 'language-tab', text: blank }
        ])
        expect(children).toHaveLength(0)
        // Drum tabs and short excerpts the library reads draw.
        draw('tab', 'HH|x-x-x-x-|\nS |----o---|\nBD|o-------|')
        draw('tab', 'A|--0--3--|')
        expect(children.map((c) => fake<Drawn>(c).textTab !== null)).toEqual([true, true])
    })

    it('writes the view kept in the block it was drawn from (#83)', () => {
        const { draw, children, kept } = setup()
        draw('score', ':4 C4 E4')
        draw('tab', TEXT)
        fake<Drawn>(children[0]).keepView!('both')
        fake<Drawn>(children[1]).keepView!('score')
        expect(kept).toEqual([':4 C4 E4 → both', `${TEXT} → score`])
    })

    it('shows a block as code when its language is turned off', () => {
        const toggles = allOn()
        const { draw } = setup(toggles)
        toggles.score = false
        expect(draw('score', ':4 C4')[1]).toEqual({
            tag: 'code',
            cls: 'language-score',
            text: ':4 C4'
        })
    })
})

describe('A tab block of a note renamed while the plugin stays on (#165)', () => {
    type Processor = Parameters<NotationHost['registerMarkdownCodeBlockProcessor']>[1]
    type Drawn = {
        keepView: (staves: string) => void
        keepLoop: (value: string) => boolean
        textTab: { edit: () => void }
        onDrawn: (result: unknown) => void
        domEvents: { type: string; callback: (event: unknown) => void; options?: unknown }[]
    }
    const RIFF = ['e|--0--2--|', 'B|--1--3--|', 'G|--0--2--|'].join('\n')
    const quoted = (body: string) =>
        ['> [!note] Riff', '> ```tab', ...body.split('\n').map((l) => `> ${l}`), '> ```'].join('\n')

    /** A tab in a callout of Song.md in live preview (no section from Obsidian), then renamed. */
    async function renamed() {
        const file = Object.assign(new TFile(), { path: 'Song.md' })
        const vault = { text: quoted(RIFF), notices: [] as string[] }
        const find = (path: string) => (path === file.path ? file : null)
        const app = fake<App>({
            workspace: { getLeavesOfType: () => [] },
            vault: {
                getFileByPath: find,
                getAbstractFileByPath: find,
                process: (_file: TFile, change: (data: string) => string) => {
                    vault.text = change(vault.text)
                    return Promise.resolve(vault.text)
                }
            }
        })
        const converter = new TextTabConverter(
            app,
            () => {},
            (message) => void vault.notices.push(message)
        )
        const writes: Promise<void>[] = []
        const processors = new Map<string, Processor>()
        const blocks = new NotationBlocks(
            {
                registerMarkdownCodeBlockProcessor: (language: string, processor: Processor) => {
                    processors.set(language, processor)
                    return () => {}
                },
                app: { workspace: app.workspace, vault: app.vault }
            },
            allOn,
            undefined,
            () => false,
            undefined,
            undefined,
            undefined,
            {
                runtime: {} as TabHost['runtime'],
                resolveFile: () => Promise.resolve(null),
                convert: (request) => void writes.push(converter.convertBlock(request)),
                keepView: (request, staves) =>
                    void writes.push(converter.keepView(request, staves)),
                keepLoop: (request, value) => void writes.push(converter.keepLoop(request, value)),
                checkKeepLoop: (request) => converter.checkKeepLoop(request),
                // The editor's section, for the note its pane shows.
                editorSection: (_el, sourcePath) =>
                    sourcePath === file.path
                        ? { lineStart: 0, lineEnd: vault.text.split('\n').length, text: vault.text }
                        : null
            }
        )
        blocks.sync()
        const doc = {
            activeElement: null,
            addEventListener: () => {},
            removeEventListener: () => {}
        }
        /** Drawn by Obsidian, with the path the note has then. */
        const draw = async (source: string): Promise<Drawn> => {
            let child: unknown
            const el = { closest: () => null, contains: () => false, ownerDocument: doc }
            await processors.get('tab')!(
                source,
                fake<HTMLElement>(el),
                fake({
                    sourcePath: file.path,
                    getSectionInfo: () => null,
                    addChild: (holder: MarkdownRenderChild) => (child = blockIn(holder))
                })
            )
            return child as Drawn
        }
        const block = await draw(RIFF)
        file.path = 'Songs/Renamed.md'
        return { block, draw, vault, written: () => Promise.all(writes) }
    }

    it('writes Keep this view and Edit as alphaTex in the renamed note', async () => {
        const view = await renamed()
        view.block.keepView('tab')
        await view.written()
        expect(view.vault).toEqual({ text: quoted(`staves: tab\n${RIFF}`), notices: [] })

        const edit = await renamed()
        edit.block.textTab.edit()
        await edit.written()
        expect(edit.vault.notices).toEqual([])
        expect(edit.vault.text).toContain('> /* Converted from this text tab:')
    })

    it('lets Keep through, writes it in the renamed note, and the new block takes the focus', async () => {
        const { block, draw, vault, written } = await renamed()
        const check = block.domEvents.find(
            (e) => e.type === 'click' && fake<{ capture?: boolean }>(e.options ?? {}).capture
        )!
        let stopped = false
        check.callback({
            target: { closest: () => ({}) },
            stopPropagation: () => void (stopped = true),
            preventDefault: () => {}
        })
        expect([stopped, vault.notices]).toEqual([false, []])
        // True: the new block says "Loop kept", as its place is known.
        expect(block.keepLoop('1-2')).toBe(true)
        await written()
        expect(vault).toEqual({ text: quoted(`loop: 1-2\n${RIFF}`), notices: [] })
        const did: string[] = []
        const next = await draw(`loop: 1-2\n${RIFF}`)
        next.onDrawn({
            focusLoopClear: () => did.push('focus'),
            sayLoopKept: () => did.push('said')
        })
        expect(did).toEqual(['focus', 'said'])
    })
})

describe('NotationBlocks: exercise tabs under fretboards (#70)', () => {
    type Register = NotationHost['registerMarkdownCodeBlockProcessor']
    type Processor = Parameters<Register>[1]
    type Context = Parameters<Processor>[2]

    function setup(withTabs: boolean) {
        const processors = new Map<string, Processor>()
        const plugin: NotationHost = {
            registerMarkdownCodeBlockProcessor: (language: string, processor: Processor) => {
                processors.set(language, processor)
                return () => {}
            },
            app: { workspace: { getLeavesOfType: () => [] } }
        }
        const options: RenderOptions[] = []
        const render = (
            _language: NotationLanguage,
            _source: string,
            host: HTMLElement,
            o: RenderOptions = {}
        ): RenderResult => {
            options.push(o)
            return { ok: true, el: host, error: null, picks: [], destroy: () => {} }
        }
        let resolve: (value: unknown) => void = () => {}
        const loads: unknown[] = []
        const tabs: TabHost = {
            runtime: fake({
                module: (win: unknown) => {
                    loads.push(win)
                    return new Promise((r) => (resolve = r))
                }
            }),
            resolveFile: () => Promise.resolve(null)
        }
        const blocks = new NotationBlocks(
            plugin,
            allOn,
            undefined,
            () => false,
            render,
            undefined,
            undefined,
            withTabs ? tabs : null
        )
        blocks.sync()
        const ctx = {
            sourcePath: 'Scale.md',
            addChild: (child: MarkdownRenderChild) => child.load()
        }
        void processors.get('fretboard')!(
            'scale: A minor pentatonic\nposition: 1\nexercise: up-down',
            hostEl().el,
            fake<Context>(ctx)
        )
        return { blocks, options, loads, resolve: (value: unknown) => resolve(value) }
    }

    it('gives fretboard blocks a tab hook only with a tab host', () => {
        expect(setup(false).options[0]!.tab).toBeUndefined()
        expect(typeof setup(true).options[0]!.tab).toBe('function')
    })

    /** A holder on the page: what it shows, and whether its "Loading…" was removed. */
    function holder() {
        const shown: string[] = []
        const win = {}
        const el = fake<HTMLElement>({
            isConnected: true,
            ownerDocument: { defaultView: win },
            createDiv: (o: { text?: string }) => {
                shown.push(o.text ?? '')
                return { remove: () => shown.splice(shown.indexOf(o.text ?? ''), 1) }
            },
            onWindowMigrated: () => () => {}
        })
        return { el, win, shown }
    }

    it("draws an exercise's tab with the alphaTab of the holder's window, and frees it", async () => {
        const { options, loads, resolve } = setup(true)
        const { el, win, shown } = holder()
        const free = options[0]!.tab!(':8 5.6 8.6', el)
        expect(loads).toEqual([win])
        expect(shown).toEqual(['Loading…'])
        expect(typeof free).toBe('function')
        ;(free as () => void)()
        expect(shown).toEqual([])
        resolve({})
        await Promise.resolve()
        expect(shown).toEqual([])
    })

    it('frees the exercise tabs still on screen when the plugin unloads', () => {
        const { blocks, options } = setup(true)
        const { el, shown } = holder()
        options[0]!.tab!(':8 5.6 8.6', el)
        blocks.unload()
        expect(shown).toEqual([])
    })
})

describe('splitSettings', () => {
    it('takes every setting line the library reads at the top of a tab block', () => {
        // layout:, names: and engine: are settings since music-notation 0.23.0: a text tab under
        // them is still a text tab, and Edit as alphaTex keeps them.
        const source =
            'staves: both\nlayout: line\n// a note\nnames: on\nengine: light\n\n:4 0.6 2.5'
        expect(splitSettings(source)).toEqual({
            settings: ['staves: both', 'layout: line', '// a note', 'names: on', 'engine: light'],
            rest: ':4 0.6 2.5'
        })
        expect(splitSettings(':4 0.6 2.5')).toEqual({ settings: [], rest: ':4 0.6 2.5' })
    })

    it('a text tab under layout: and names: lines is still read as a text tab', () => {
        expect(
            isTextTab('layout: line\nnames: on\ne|---0---|\nB|---1---|\nG|---0---|\nD|---2---|')
        ).toBe(true)
    })
})

describe('isTextTab', () => {
    it('tells a plain-text tab from alphaTex', () => {
        expect(isTextTab('e|---0---|\nB|---1---|\nG|---0---|\nD|---2---|')).toBe(true)
        expect(isTextTab('\\title "Song"\n.\n:4 0.6 2.5 | 3.6')).toBe(false)
    })

    it('knows text tabs the converter does not read', () => {
        const blank = 'e|--------|\nB|--------|\nG|--------|\nD|--------|\nA|--------|\nE|--------|'
        expect(isTextTab(blank)).toBe(true)
        expect(isTextTab('e|---0---| let ring\nB|---1---|\nG|---0---|')).toBe(true)
        expect(isTextTab('HH|x-x-x-x-x-x-x-x-|\nSD|----o-------o---|\nBD|o-------o-------|')).toBe(
            true
        )
        expect(isTextTab('e|--5//7--5//7--|\nB|--------------|')).toBe(true)
        expect(isTextTab('Crash |x---------------|\nHi-hat|--x-x-x-x-x-x-x-|')).toBe(true)
        expect(isTextTab('1|-----0-----|\n2|---1---1---|')).toBe(true)
    })

    it('reads alphaTex with a text tab in a comment as alphaTex', () => {
        const tex = '/*\ne|---0---|\nB|---1---|\nG|---0---|\nD|---2---|\n*/\n:4 0.6 2.5 | 3.6'
        expect(isTextTab(tex)).toBe(false)
    })
})

/** A DOM node recording what's made in it (Obsidian's createEl helpers). */
interface Node {
    tag: string
    cls?: string
    text?: string
    children: Node[]
}

function nodeEl(tag = 'div', options: { cls?: string; text?: string } = {}) {
    const node: Node = { tag, ...options, children: [] }
    const make = (t: string, o: { cls?: string; text?: string } = {}) => {
        const child = nodeEl(t, o)
        node.children.push(child.node)
        return child.el
    }
    const el = {
        isConnected: true,
        ownerDocument: { defaultView: {} },
        createEl: make,
        createDiv: (o: { cls?: string; text?: string } = {}) => make('div', o),
        createSpan: (o: { cls?: string; text?: string } = {}) => make('span', o),
        setText: (text: string) => (node.text = text),
        addClass: (cls: string) => (node.cls = `${node.cls ?? ''} ${cls}`.trim()),
        remove: () => {},
        onWindowMigrated: () => () => {}
    }
    return { el: fake<HTMLElement>(el), node }
}

const textOf = (node: Node): string[] =>
    node.children.flatMap((child) => [...(child.text ? [child.text] : []), ...textOf(child)])

describe('Tab and score errors show the block text', () => {
    it('marks no line when the error has no place in the block', () => {
        const { el, node } = nodeEl()
        showSource(el, ':4 0.6\n:4 zz.6', null)
        const lines = node.children[0]!.children[1]!.children[0]!.children
        expect(lines.map((l) => l.cls?.includes('mp-tab-source-error'))).toEqual([false, false])
    })

    it('folds the text under the message, the error line marked', () => {
        const { el, node } = nodeEl()
        // The line comes from the library as a number (music-notation 0.23.0): the message is
        // translated, so nothing is read out of it.
        showSource(el, ':4 0.6\n\n:4 zz.6', 3)
        const details = node.children[0]!
        expect(details.tag).toBe('details')
        expect(details.children[0]).toMatchObject({ tag: 'summary', text: 'Block text' })
        const lines = details.children[1]!.children[0]!.children
        expect(lines.map((l) => l.text)).toEqual([':4 0.6', ' ', ':4 zz.6'])
        expect(lines.map((l) => l.cls?.includes('mp-tab-source-error'))).toEqual([
            false,
            false,
            true
        ])
    })

    it("shows the text when alphaTab can't load", async () => {
        const processors = new Map<
            string,
            Parameters<NotationHost['registerMarkdownCodeBlockProcessor']>[1]
        >()
        const plugin: NotationHost = {
            registerMarkdownCodeBlockProcessor: (language, processor) => {
                processors.set(language, processor)
                return fake(undefined)
            },
            app: { workspace: { getLeavesOfType: () => [] } }
        }
        const tabs: TabHost = {
            runtime: fake({ module: () => Promise.reject(new Error('no alphaTab')) }),
            resolveFile: () => Promise.resolve(null)
        }
        const blocks = new NotationBlocks(
            plugin,
            allOn,
            undefined,
            () => false,
            undefined,
            undefined,
            undefined,
            tabs
        )
        blocks.sync()
        const { el, node } = nodeEl()
        const ctx = {
            sourcePath: 'Song.md',
            addChild: (child: MarkdownRenderChild) => child.load()
        }
        void processors.get('tab')!(':4 0.6 (', el, fake(ctx))
        await Promise.resolve()
        await Promise.resolve()
        expect(textOf(node)).toEqual(['tab: no alphaTab', 'Block text', ':4 0.6 ('])
    })
})

describe('NotationBlocks playback in time (#69)', () => {
    type Register = NotationHost['registerMarkdownCodeBlockProcessor']
    type Processor = Parameters<Register>[1]
    type Context = Parameters<Processor>[2]

    it("gives progression blocks and chord charts the app's player and tempo, like diagrams", () => {
        const processors = new Map<string, Processor>()
        const plugin: NotationHost = {
            registerMarkdownCodeBlockProcessor: (language: string, processor: Processor) => {
                processors.set(language, processor)
                return () => {}
            },
            app: { workspace: { getLeavesOfType: () => [] } }
        }
        const drawn: { language: string; play: unknown }[] = []
        const render = (
            language: NotationLanguage,
            _source: string,
            host: HTMLElement,
            options: RenderOptions = {}
        ): RenderResult => {
            drawn.push({ language, play: options.play })
            return { ok: true, el: host, error: null, picks: [], destroy: () => {} }
        }
        const player = { play: () => ({ stop: () => {} }) }
        const play = { player, bpm: 72, volume: 0.5 }
        const blocks = new NotationBlocks(
            plugin,
            allOn,
            () => ({}),
            () => false,
            render,
            () => null,
            () => play
        )
        blocks.sync()
        const ctx: Pick<Context, 'addChild' | 'sourcePath'> = {
            sourcePath: 'Song.md',
            addChild: (child) => child.load()
        }
        void processors.get('progression')!('key: G\nI V vi IV', hostEl().el, ctx as Context)
        void processors.get('chords')!('[G]Hello [D]world', hostEl().el, ctx as Context)
        expect(drawn).toEqual([
            { language: 'progression', play },
            { language: 'chords', play }
        ])
    })

    it("passes the note's timed-bar hook in the play options, only when it gives one (#88)", () => {
        const processors = new Map<string, Processor>()
        const plugin: NotationHost = {
            registerMarkdownCodeBlockProcessor: (language: string, processor: Processor) => {
                processors.set(language, processor)
                return () => {}
            },
            app: { workspace: { getLeavesOfType: () => [] } }
        }
        const drawn: { path: string; play: Record<string, unknown> | undefined }[] = []
        let path = ''
        const render = (
            _language: NotationLanguage,
            _source: string,
            host: HTMLElement,
            options: RenderOptions = {}
        ): RenderResult => {
            drawn.push({ path, play: options.play as Record<string, unknown> | undefined })
            return { ok: true, el: host, error: null, picks: [], destroy: () => {} }
        }
        const hook = () => {}
        let playing = true
        const blocks = new NotationBlocks(
            plugin,
            allOn,
            () => ({}),
            () => false,
            render,
            () => null,
            () => (playing ? { bpm: 72 } : false),
            null,
            () => null,
            (sourcePath) => (sourcePath === 'Pattern.md' ? hook : null)
        )
        blocks.sync()
        const draw = (sourcePath: string) => {
            path = sourcePath
            const ctx: Pick<Context, 'addChild' | 'sourcePath'> = {
                sourcePath,
                addChild: (child) => child.load()
            }
            void processors.get('strum')!('D DU UDU', hostEl().el, ctx as Context)
        }
        draw('Pattern.md')
        draw('Other.md')
        playing = false
        draw('Pattern.md')
        expect(drawn[0]!.play).toEqual({ bpm: 72, timedBar: hook })
        expect(drawn[1]!.play).toEqual({ bpm: 72 })
        expect(drawn[2]!.play).toBeUndefined()
    })
})

describe('Taps on a player keep reading view (#175)', () => {
    type Register = NotationHost['registerMarkdownCodeBlockProcessor']
    type Processor = Parameters<Register>[1]
    type Context = Parameters<Processor>[2]

    /** The pointerup listeners a render child registered, with the element they listen on. */
    const pointerUps = (child: MarkdownRenderChild | undefined): unknown[] =>
        fake<{ domEvents: { el: unknown; type: string }[] }>(child)
            .domEvents.filter((e) => e.type === 'pointerup')
            .map((e) => e.el)

    function setup() {
        const processors = new Map<string, Processor>()
        const plugin: NotationHost = {
            registerMarkdownCodeBlockProcessor: (language: string, processor: Processor) => {
                processors.set(language, processor)
                return () => {}
            },
            app: { workspace: { getLeavesOfType: () => [] } }
        }
        const render = (_l: NotationLanguage, _s: string, host: HTMLElement): RenderResult => ({
            ok: true,
            el: host,
            error: null,
            picks: [],
            destroy: () => {}
        })
        const tabs: TabHost = {
            runtime: fake({ module: () => new Promise(() => {}) }),
            resolveFile: () => Promise.resolve(null)
        }
        const blocks = new NotationBlocks(
            plugin,
            allOn,
            undefined,
            () => false,
            render,
            undefined,
            undefined,
            tabs
        )
        blocks.sync()
        const draw = (language: string, source: string) => {
            const children: MarkdownRenderChild[] = []
            const { el } = nodeEl()
            const ctx = {
                sourcePath: 'Song.md',
                addChild: (child: MarkdownRenderChild) => {
                    children.push(blockIn(child))
                    child.load()
                },
                getSectionInfo: () => null
            }
            void processors.get(language)!(source, el, fake<Context>(ctx))
            return { el, child: children[0] }
        }
        return { draw }
    }

    it('guards the bars of diagrams, patterns, progressions and chord charts', () => {
        const { draw } = setup()
        for (const [language, source] of [
            ['chord', 'G'],
            ['fretboard', 'A minor pentatonic'],
            ['keyboard', 'F# major'],
            ['strum', 'D - D U'],
            ['picking', 'p i m a'],
            ['progression', 'ii V I'],
            ['chords', '| [G] / / / |']
        ] as const) {
            const { el, child } = draw(language, source)
            expect([language, pointerUps(child)]).toEqual([language, [el]])
        }
    })

    it('keeps a callout around a tab or score drawn in live preview: clicks on its buttons', () => {
        const { draw } = setup()
        for (const [language, source] of [
            ['tab', ':4 0.6 2.5'],
            ['score', ':4 0.6 2.5'],
            ['tab', 'e|---0---|\nB|---1---|\nG|---0---|\nD|---2---|\nA|---3---|\nE|-------|']
        ] as const) {
            const { el, child } = draw(language, source)
            const clicks = fake<{
                domEvents: {
                    el: unknown
                    type: string
                    callback: (event: unknown) => unknown
                    options?: unknown
                }[]
            }>(child).domEvents.filter((e) => e.type === 'click')
            // One listener on the block, on the way in (`keepSourceHiddenOnClicks`).
            expect([language, clicks.map((e) => [e.el, e.options])]).toEqual([
                language,
                [[el, { capture: true }]]
            ])
            // A click on a button of the block: its default action is cancelled.
            const button = {}
            const event = {
                target: {
                    nodeType: 1,
                    closest: (selector: string) => (selector === 'button' ? button : null)
                },
                prevented: false,
                preventDefault: () => (event.prevented = true)
            }
            Object.assign(el, { contains: (node: unknown) => node === button })
            clicks[0]!.callback(event)
            expect([language, event.prevented]).toEqual([language, true])
        }
    })

    it('guards the players of tabs and scores, alphaTex and plain text', () => {
        const { draw } = setup()
        for (const [language, source] of [
            ['tab', ':4 0.6 2.5'],
            ['score', ':4 0.6 2.5'],
            ['tab', 'e|---0---|\nB|---1---|\nG|---0---|\nD|---2---|\nA|---3---|\nE|-------|']
        ] as const) {
            const { el, child } = draw(language, source)
            expect([language, pointerUps(child)]).toEqual([language, [el]])
        }
    })
})
