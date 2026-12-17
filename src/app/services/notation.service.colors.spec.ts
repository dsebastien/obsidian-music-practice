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
            drawings.push({ calls, colors: () => made, settle })
            return fake<TabResult>({
                el: host,
                api,
                ready,
                focusSettings: () => false,
                destroy: () => calls.push('destroy')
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
            resolveFile: () => Promise.resolve(null)
        }
    )
    blocks.sync()
    // A page whose text color is the theme's; no canvas here, so colors are read as written.
    const doc = {
        defaultView: { getComputedStyle: () => ({ color: theme }) },
        createElement: () => ({ getContext: () => null })
    }
    /** Draws a tab block; resolves once renderTab was called. */
    const draw = async (source = ':4 0.6 2.5') => {
        const el = fake<HTMLElement>({
            isConnected: true,
            ownerDocument: doc,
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
    return {
        blocks,
        draw,
        setTheme: (color: string) => {
            theme = color
        }
    }
}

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
