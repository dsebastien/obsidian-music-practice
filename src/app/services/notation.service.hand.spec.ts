import { describe, expect, it, mock } from 'bun:test'
import type { MarkdownRenderChild } from 'obsidian'
import type { Hand } from '@dsebastien/music-notation'
import type { TabOptions, TabResult } from '@dsebastien/music-notation/tab'
import type { TabHost } from './notation.service'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

const flush = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve()
}

/** Tab blocks drawn through the plugin with renderTab replaced: the options of each call. */
async function setup(hand?: () => Hand) {
    const given: TabOptions[] = []
    const real = await import('@dsebastien/music-notation/tab')
    void mock.module('@dsebastien/music-notation/tab', () => ({
        ...real,
        renderTab: (_language: string, _source: string, host: HTMLElement, options: TabOptions) => {
            given.push(options)
            return fake<TabResult>({
                el: { ownerDocument: host.ownerDocument, isConnected: true, remove: () => {} },
                api: null,
                ready: new Promise(() => {}),
                focusSettings: () => false,
                destroy: () => {}
            })
        }
    }))
    const doc = { body: {}, head: {}, defaultView: {} }
    const { NotationBlocks } = await import('./notation.service')
    type Processor = (source: string, el: HTMLElement, ctx: unknown) => void
    const processors = new Map<string, Processor>()
    const host: TabHost = {
        runtime: fake({ module: () => Promise.resolve({}), assets: () => ({}) }),
        resolveFile: () => Promise.resolve(null),
        ...(hand ? { hand } : {})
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
            addChild: (child: MarkdownRenderChild) => child.onload()
        })
        await flush()
        return given[given.length - 1]
    }
    return { draw }
}

describe('The hand of the fretboard that follows a tab (music-notation 0.29.0)', () => {
    it('mirrors it for left-handed players, from Settings → Notation → Left-handed', async () => {
        let hand: Hand = 'left'
        const { draw } = await setup(() => hand)
        expect((await draw('tab'))?.hand).toBe('left')
        expect((await draw('score'))?.hand).toBe('left')
        // Read at each drawing: a change of the setting applies to the next one.
        hand = 'right'
        expect((await draw('tab'))?.hand).toBe('right')
    })

    it("passes no hand without the host's, so the library's default stays", async () => {
        const { draw } = await setup()
        const options = await draw('tab')
        expect(options).toBeDefined()
        expect(options && 'hand' in options).toBe(false)
    })
})
