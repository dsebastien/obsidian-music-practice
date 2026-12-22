import { describe, expect, it, mock } from 'bun:test'
import type { MarkdownRenderChild } from 'obsidian'
import type { TabOptions, TabResult } from '@dsebastien/music-notation/tab'
import type { TabHost } from './notation.service'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

const flush = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve()
}

/** Tab blocks drawn through the plugin with renderTab replaced: the options of each call. */
async function setup(
    more: {
        ready?: TabResult['ready']
        module?: () => Promise<unknown>
        decorate?: () => void
    } = {}
) {
    const removed: string[] = []
    const asked: string[] = []
    const given: TabOptions[] = []
    const real = await import('@dsebastien/music-notation/tab')
    void mock.module('@dsebastien/music-notation/tab', () => ({
        ...real,
        renderTab: (_language: string, _source: string, host: HTMLElement, options: TabOptions) => {
            given.push(options)
            return fake<TabResult>({
                el: {
                    ownerDocument: host.ownerDocument,
                    isConnected: true,
                    remove: () => {},
                    querySelectorAll: (selector: string) => [
                        { remove: () => removed.push(selector) }
                    ]
                },
                api: null,
                ready: more.ready ?? new Promise(() => {}),
                focusSettings: () => false,
                destroy: () => {}
            })
        }
    }))
    const doc = {
        body: {},
        head: {},
        defaultView: { setTimeout: () => 0 },
        addEventListener: () => {},
        removeEventListener: () => {}
    }
    const { NotationBlocks } = await import('./notation.service')
    type Processor = (source: string, el: HTMLElement, ctx: unknown) => void
    const processors = new Map<string, Processor>()
    const host: TabHost = {
        runtime: fake({
            module: more.module ?? (() => Promise.resolve({})),
            assets: () => ({
                instruments: (file: string) => {
                    asked.push(file)
                    return Promise.resolve(new Uint8Array(1))
                }
            })
        }),
        resolveFile: (link) => {
            asked.push(link)
            return Promise.resolve(null)
        },
        volume: () => 0.5,
        effects: () => ({ dry: true }),
        saveTempoUnit: (unit) => void asked.push(unit),
        keepView: (_request, staves) => void asked.push(staves),
        keepLoop: (_request, value) => void asked.push(value),
        ...(more.decorate ? { decorate: more.decorate } : {})
    }
    const blocks = new NotationBlocks(
        fake({
            registerMarkdownCodeBlockProcessor: (language: string, p: Processor) => {
                processors.set(language, p)
            },
            app: { workspace: { getLeavesOfType: () => [], containerEl: { ownerDocument: doc } } }
        }),
        () => fake({ tab: true, score: true }),
        undefined,
        () => false,
        undefined,
        undefined,
        undefined,
        host
    )
    blocks.sync()
    const draw = async (language = 'tab', source = ':4 0.6 2.5') => {
        const el = fake<HTMLElement>({
            isConnected: true,
            ownerDocument: doc,
            closest: () => null,
            createDiv: () => ({ remove: () => {} }),
            onWindowMigrated: () => () => {}
        })
        processors.get(language)!(source, el, {
            sourcePath: 'Song.md',
            getSectionInfo: () => ({ lineStart: 2, lineEnd: 5, text: '' }),
            addChild: (child: MarkdownRenderChild) => child.load()
        })
        await flush()
        return given[given.length - 1]
    }
    return { draw, blocks, asked, removed }
}

describe('What a tab was given of the plugin (#165)', () => {
    /** Calls every function the library got for a tab, as it may after the tab is freed. */
    const useAll = async (o: TabOptions) => {
        const { instruments } = fake<{ instruments: (file: string) => Promise<unknown> }>(o.assets)
        await instruments('index.json')
        await o.resolveFile!('Song.gp')
        o.onTempoUnit!('percent')
        o.onKeepView!('tab')
        // True would say that a new block says "Loop kept".
        const kept: unknown = o.onKeepLoop!('1-2')
        const effects = typeof o.effects === 'function' ? o.effects() : o.effects
        const volume = typeof o.volume === 'function' ? o.volume() : o.volume
        return { effects, volume, kept }
    }

    it('is taken back when the plugin unloads: the library may keep the tab until the page goes', async () => {
        const { draw, blocks, asked, removed } = await setup()
        const options = (await draw())!
        expect(await useAll(options)).toEqual({
            effects: { dry: true },
            volume: 0.5,
            kept: true
        })
        expect(asked).toEqual(['index.json', 'Song.gp', 'percent', 'tab', '1-2'])
        expect(removed).toEqual([])
        blocks.unload()
        expect(await useAll(options)).toEqual({ effects: {}, volume: 0, kept: false })
        expect(asked).toHaveLength(5)
        // Its own controls in the bar (export, Save BPM, the text tab's) lead back to it too.
        expect(removed).toEqual(['[class^="mp-"]'])
    })

    it('leaves alone a drawing that finishes after its block began to draw again', async () => {
        // The new one still waits for alphaTab: the old one must not get the plugin's controls,
        // nor take the focus a Keep left for the new one.
        let finish: (drawn: { ok: boolean }) => void = () => {}
        let loads = 0
        let decorated = 0
        const { draw, blocks } = await setup({
            ready: fake(new Promise((resolve) => (finish = resolve))),
            module: () => (loads++ ? new Promise(() => {}) : Promise.resolve({})),
            decorate: () => void decorated++
        })
        await draw()
        blocks.redrawTabs()
        expect(loads).toBe(2)
        finish({ ok: true })
        await flush()
        expect(decorated).toBe(0)
        blocks.unload()
    })
})
