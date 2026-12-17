import { describe, expect, it, mock } from 'bun:test'
import type { MarkdownRenderChild } from 'obsidian'
import type { TabResult } from '@dsebastien/music-notation/tab'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

type Ready = Awaited<TabResult['ready']>

const DARK = 'rgba(218, 218, 218, 1)'
const LIGHT = 'rgba(34, 34, 34, 1)'

/** One tab block as alphaTab holds it: its colors (as alphaTab parses them), what it was asked. */
interface Drawing {
    calls: string[]
    colors: () => string
    settle: (value: Ready) => void
    /** The drawing's element: on the page or not. */
    el: { isConnected: boolean }
}

/**
 * Tab blocks drawn through the plugin with renderTab replaced: each makes an alphaTab API with
 * the text color of its block at that moment, as music-notation does. `theme` is that color, for
 * every block; `blocks.recolorTabs()` is what the plugin calls on `css-change`.
 */
async function setup() {
    const drawings: Drawing[] = []
    let theme = DARK
    const real = await import('@dsebastien/music-notation/tab')
    void mock.module('@dsebastien/music-notation/tab', () => ({
        ...real,
        renderTab: (_language: string, _source: string, host: HTMLElement) => {
            const calls: string[] = []
            const el = {
                ownerDocument: host.ownerDocument,
                isConnected: true,
                remove: () => calls.push('off the page'),
                // A failed block shows its text under the message.
                createEl: () => textNode()
            }
            // alphaTab's Color: the alpha 0 to 255.
            const held = (css: string) => {
                const [r, g, b, a] = css
                    .slice(css.indexOf('(') + 1, -1)
                    .split(',')
                    .map((n) => Number.parseFloat(n))
                return { r, g, b, a: Math.trunc((a ?? 1) * 255) }
            }
            let made = theme
            const resources = () => {
                const color = held(made)
                return {
                    mainGlyphColor: color,
                    secondaryGlyphColor: color,
                    scoreInfoColor: color,
                    staffLineColor: color,
                    barSeparatorColor: color,
                    barNumberColor: color
                }
            }
            let settle: (value: Ready) => void = () => {}
            const ready = new Promise<Ready>((resolve) => (settle = resolve))
            const api = {
                settings: {
                    // alphaTab draws without a worker here: a drop needs no wait.
                    core: { useWorkers: false },
                    display: {
                        get resources() {
                            return resources()
                        }
                    },
                    fillFromJson: (json: {
                        display: { resources: { mainGlyphColor: string } }
                    }) => {
                        made = json.display.resources.mainGlyphColor
                        calls.push(`colors ${made}`)
                    }
                },
                updateSettings: () => calls.push('updateSettings'),
                render: () => calls.push('render'),
                pause: () => {}
            }
            drawings.push({ calls, colors: () => made, settle, el })
            return fake<TabResult>({
                el,
                api,
                ready,
                focusSettings: () => false,
                destroy: () => calls.push('destroy')
            })
        }
    }))
    /**
     * A window's page: its text color (`color()`), observers of its styles, told by `changed()`
     * (Obsidian copies the theme into a popout after css-change: `applyTheme`), and its
     * `pagehide` listeners, told by `close()`; no canvas, so colors are read as written.
     */
    const page = (color: () => string) => {
        const observers: { run: () => void; on: boolean }[] = []
        let hide: (() => void)[] = []
        const doc = {
            body: {},
            head: {},
            defaultView: {
                getComputedStyle: () => ({ color: color() }),
                MutationObserver: class {
                    private readonly entry: { run: () => void; on: boolean }
                    constructor(run: () => void) {
                        this.entry = { run, on: false }
                        observers.push(this.entry)
                    }
                    observe() {
                        this.entry.on = true
                    }
                    disconnect() {
                        this.entry.on = false
                    }
                },
                addEventListener: (_type: 'pagehide', listener: () => void) => hide.push(listener),
                removeEventListener: (_type: 'pagehide', listener: () => void) => {
                    hide = hide.filter((l) => l !== listener)
                }
            },
            createElement: () => ({ getContext: () => null })
        }
        return {
            doc,
            changed: () => {
                for (const observer of [...observers]) if (observer.on) observer.run()
            },
            close: () => {
                for (const listener of [...hide]) listener()
            },
            /** The observers still waiting, and the pagehide listeners left. */
            waiting: () => observers.filter((o) => o.on).length,
            hideListeners: () => hide.length
        }
    }
    // The main window's page: its text color is the theme's.
    const main = page(() => theme)
    const doc = main.doc
    const { NotationBlocks } = await import('./notation.service')
    type Processor = (source: string, el: HTMLElement, ctx: unknown) => void
    const processors = new Map<string, Processor>()
    const blocks = new NotationBlocks(
        fake({
            registerMarkdownCodeBlockProcessor: (language: string, p: Processor) => {
                processors.set(language, p)
            },
            // The workspace is in the main window.
            app: { workspace: { getLeavesOfType: () => [], containerEl: { ownerDocument: doc } } }
        }),
        () => fake({ tab: true, score: true }),
        undefined,
        () => false,
        undefined,
        undefined,
        undefined,
        {
            runtime: fake({ module: () => Promise.resolve({}), assets: () => ({}) }),
            resolveFile: () => Promise.resolve(null)
        }
    )
    blocks.sync()
    // A popout window's page: its own text color, set after css-change.
    let popoutTheme = DARK
    const pop = page(() => popoutTheme)
    const popout = pop.doc
    /** Draws a tab block; resolves once renderTab was called. */
    const draw = async (source = ':4 0.6 2.5', inPage: unknown = doc) => {
        const el = fake<HTMLElement>({
            isConnected: true,
            ownerDocument: inPage,
            closest: () => null,
            createDiv: () => ({ remove: () => {} }),
            onWindowMigrated: () => () => {}
        })
        const ctx = {
            sourcePath: 'Song.md',
            getSectionInfo: () => ({ lineStart: 2, lineEnd: 5, text: '' }),
            addChild: (child: MarkdownRenderChild) => child.onload()
        }
        processors.get('tab')!(source, el, ctx)
        await flush()
        return drawings[drawings.length - 1]!
    }
    /** The last drawing made (after a redraw). */
    const last = () => drawings[drawings.length - 1]!
    return {
        blocks,
        draw,
        last,
        setTheme: (color: string) => {
            theme = color
        },
        popout,
        /** Obsidian copies the theme into the popout: its styles change. */
        applyPopoutTheme: (color: string) => {
            popoutTheme = color
            pop.changed()
        },
        /** The popout's observers still waiting. */
        waiting: () => pop.waiting(),
        main,
        pop,
        /** The windows the plugin waits for (its private state, read for the test only). */
        watched: () => [...fake<{ themeWatch: Map<unknown, unknown> }>(blocks).themeWatch.keys()]
    }
}

/** An element that takes children (the block text a failed tab shows). */
const textNode = (): unknown => ({ createEl: () => textNode(), createSpan: () => textNode() })

const flush = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve()
}

describe('Tab colors and the theme (#165)', () => {
    it('takes a theme change made while the tab loaded, once drawn', async () => {
        const { blocks, draw, setTheme } = await setup()
        const tab = await draw()
        expect(tab.colors()).toBe(DARK)
        // The theme turns light before alphaTab drew the tab: css-change finds it not drawn.
        setTheme(LIGHT)
        blocks.recolorTabs()
        expect(tab.calls).toEqual([])
        // Drawn: it was made with the dark colors, so it takes the light ones.
        tab.settle({ ok: true, error: null })
        await flush()
        expect(tab.calls).toEqual([`colors ${LIGHT}`, 'updateSettings', 'render'])
        expect(tab.colors()).toBe(LIGHT)
        // And knows it: the next css-change with the same theme draws nothing.
        tab.calls.length = 0
        blocks.recolorTabs()
        expect(tab.calls).toEqual([])
    })
})

describe('A tab is drawn once alphaTab says so (#165)', () => {
    it('is not drawn before ready, nor when ready says it failed: dropped as such', async () => {
        const { blocks, draw, last } = await setup()
        const tab = await draw()
        // Drawn again before alphaTab drew it: its drawing leaves the page first (dropTab).
        blocks.redrawTabs()
        await flush()
        expect(tab.calls).toEqual(['off the page', 'destroy'])
        const failed = last()
        failed.settle({ ok: false, error: 'bad alphaTex' })
        await flush()
        blocks.redrawTabs()
        await flush()
        expect(failed.calls).toEqual(['off the page', 'destroy'])
    })

    it('is drawn once ready says ok: dropped at once, with the colors of its API', async () => {
        const { blocks, draw, last } = await setup()
        const tab = await draw()
        tab.settle({ ok: true, error: null })
        await flush()
        // Drawn in the colors it was made with: nothing drawn again for them.
        expect(tab.calls).toEqual([])
        blocks.redrawTabs()
        await flush()
        expect(tab.calls).toEqual(['destroy'])
        // The new drawing starts again: not drawn.
        const again = last()
        expect(again).not.toBe(tab)
        blocks.recolorTabs()
        expect(again.calls).toEqual([])
    })
})

describe('css-change: recolorTabs (#165)', () => {
    it('draws again only the drawn tabs whose colors changed', async () => {
        const { blocks, draw, setTheme } = await setup()
        const drawn = await draw()
        const loading = await draw(':4 3.6')
        drawn.settle({ ok: true, error: null })
        await flush()
        // The same theme (a CSS snippet that changes no color): nothing is drawn again.
        blocks.recolorTabs()
        expect(drawn.calls).toEqual([])
        // Another theme: the drawn tab takes it; the one not drawn yet is left alone.
        setTheme(LIGHT)
        blocks.recolorTabs()
        expect(drawn.calls).toEqual([`colors ${LIGHT}`, 'updateSettings', 'render'])
        expect(loading.calls).toEqual([])
        // Once: a second css-change in that theme draws nothing.
        drawn.calls.length = 0
        blocks.recolorTabs()
        expect(drawn.calls).toEqual([])
    })

    it("recolors a popout's tab once the theme reached the popout, after css-change", async () => {
        // Obsidian copies the theme into a popout after the event: read then, a popout tab kept
        // the previous theme's colors.
        const { blocks, draw, setTheme, popout, applyPopoutTheme, waiting } = await setup()
        const main = await draw()
        const pop = await draw(':4 3.6', popout)
        main.settle({ ok: true, error: null })
        pop.settle({ ok: true, error: null })
        await flush()
        setTheme(LIGHT)
        blocks.recolorTabs()
        // The main window has the theme: its tab takes it; the popout still has the old one.
        expect(main.calls).toEqual([`colors ${LIGHT}`, 'updateSettings', 'render'])
        expect(pop.calls).toEqual([])
        main.calls.length = 0
        applyPopoutTheme(LIGHT)
        expect(pop.calls).toEqual([`colors ${LIGHT}`, 'updateSettings', 'render'])
        expect(main.calls).toEqual([])
        expect(pop.colors()).toBe(LIGHT)
        // Once: the popout's next style change is not waited for.
        expect(waiting()).toBe(0)
        pop.calls.length = 0
        applyPopoutTheme(DARK)
        expect(pop.calls).toEqual([])
        // A new css-change stops the previous wait; the plugin's unload stops the last one.
        blocks.recolorTabs()
        blocks.recolorTabs()
        expect(waiting()).toBe(1)
        blocks.unload()
        expect(waiting()).toBe(0)
    })

    it('waits for no style change in the main window: it has the theme at css-change', async () => {
        // A wait there ended only at a later, unrelated change, and read every tab again.
        const { blocks, draw, setTheme, popout, main, watched } = await setup()
        const tab = await draw()
        await draw(':4 3.6', popout)
        tab.settle({ ok: true, error: null })
        await flush()
        setTheme(LIGHT)
        blocks.recolorTabs()
        expect(tab.calls).toEqual([`colors ${LIGHT}`, 'updateSettings', 'render'])
        expect(main.waiting()).toBe(0)
        expect(watched()).toEqual([popout])
        tab.calls.length = 0
        main.changed()
        expect(tab.calls).toEqual([])
    })

    it('stops waiting for a popout when it closes, and keeps no reference to its page', async () => {
        const { blocks, draw, setTheme, popout, pop, watched } = await setup()
        const tab = await draw(':4 3.6', popout)
        tab.settle({ ok: true, error: null })
        await flush()
        setTheme(LIGHT)
        blocks.recolorTabs()
        expect([pop.waiting(), pop.hideListeners(), watched()]).toEqual([1, 1, [popout]])
        pop.close()
        expect([pop.waiting(), pop.hideListeners(), watched()]).toEqual([0, 0, []])
        // A wait that ran is let go too.
        blocks.recolorTabs()
        expect(watched()).toEqual([popout])
        pop.changed()
        expect([pop.waiting(), pop.hideListeners(), watched()]).toEqual([0, 0, []])
    })

    it('leaves a drawn tab that is off the page', async () => {
        const { blocks, draw, setTheme } = await setup()
        const tab = await draw()
        tab.settle({ ok: true, error: null })
        await flush()
        tab.el.isConnected = false
        setTheme(LIGHT)
        blocks.recolorTabs()
        expect(tab.calls).toEqual([])
    })
})
