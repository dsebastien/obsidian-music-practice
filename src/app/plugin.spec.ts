import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { produce } from 'immer'
import { Menu } from 'obsidian'
import type { App, PluginManifest } from 'obsidian'
import { MusicPracticePlugin } from './plugin'
import { DEFAULT_SETTINGS, createDefaultSettings } from './types/plugin-settings.intf'
import type { PluginSettings } from './types/plugin-settings.intf'
import { TunerModal } from './ui/tuner-modal'
import type { TunerDeps } from './ui/tuner-modal'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

describe('default settings', () => {
    test('constructing the plugin never freezes the shared defaults', () => {
        const plugin = new MusicPracticePlugin({} as App, {} as PluginManifest)
        expect(Object.isFrozen(plugin.settings)).toBe(true)
        expect(Object.isFrozen(DEFAULT_SETTINGS)).toBe(false)
    })

    test('loadSettings with no stored data never freezes the shared defaults', async () => {
        // Skip the constructor: its field initializer is the other test's case.
        const settings = produce(createDefaultSettings(), () => {})
        const plugin = Object.assign(
            Object.create(MusicPracticePlugin.prototype) as MusicPracticePlugin,
            {
                settings,
                loadData: (): Promise<unknown> => Promise.resolve(null)
            }
        )

        await plugin.loadSettings()

        // Immer deep-freezes what produce returns, including subtrees shared
        // with its base: producing from DEFAULT_SETTINGS froze the constant
        // for the rest of the process.
        expect(plugin.settings).toBe(settings)
        expect(Object.isFrozen(DEFAULT_SETTINGS)).toBe(false)
    })

    test('each default settings object is an independent copy', () => {
        const one = createDefaultSettings()
        one.defaultPlanMinutes = 99
        expect(createDefaultSettings().defaultPlanMinutes).toBe(30)
        expect(DEFAULT_SETTINGS.defaultPlanMinutes).toBe(30)
    })
})

describe('loading and unloading (#90)', () => {
    /** A plugin whose Obsidian calls are recorded; loadSettings runs `during` while it waits. */
    const recorded = (during: (plugin: MusicPracticePlugin) => void) => {
        const calls: string[] = []
        const record =
            (name: string) =>
            (..._args: unknown[]): void => {
                calls.push(name)
            }
        const plugin = Object.assign(
            Object.create(MusicPracticePlugin.prototype) as MusicPracticePlugin,
            {
                manifest: { id: 'music-practice', name: 'Music Practice', version: '0.0.0' },
                app: { workspace: { onLayoutReady: record('onLayoutReady') } },
                loadData: (): Promise<unknown> => Promise.resolve(null),
                registerView: record('registerView'),
                register: record('register'),
                registerEvent: record('registerEvent'),
                registerObsidianProtocolHandler: record('registerObsidianProtocolHandler'),
                registerMarkdownCodeBlockProcessor: record('registerMarkdownCodeBlockProcessor'),
                addCommand: record('addCommand'),
                addRibbonIcon: record('addRibbonIcon'),
                addStatusBarItem: record('addStatusBarItem'),
                addSettingTab: record('addSettingTab')
            }
        )
        plugin.loadSettings = (): Promise<void> => {
            during(plugin)
            return Promise.resolve()
        }
        return { plugin, calls }
    }

    test('an instance unloaded while it waits for its settings stops loading', async () => {
        // Obsidian unloads a plugin whose onload is still running (an overlapping reload). What
        // the rest of onload registered then is never removed: the protocol handler stays taken,
        // every later load fails, and an orphaned instance keeps drawing the code blocks.
        const { plugin, calls } = recorded((p) => p.onunload())
        await plugin.onload()
        expect(calls).not.toContain('registerObsidianProtocolHandler')
        expect(calls).not.toContain('registerEvent')
        expect(calls).not.toContain('addCommand')
        expect(Reflect.get(plugin, 'notation')).toBeUndefined()
    })
})

describe('the tuner window (#49)', () => {
    /** The plugin with a bare app; the tuner windows it opens and closes, by number. */
    function setUp() {
        const did: string[] = []
        const windows: TunerModal[] = []
        const number = (w: TunerModal): number => {
            if (!windows.includes(w)) windows.push(w)
            return windows.indexOf(w) + 1
        }
        spyOn(TunerModal.prototype, 'open').mockImplementation(function (this: TunerModal) {
            this.contentEl = fake<HTMLElement>({ empty: () => {} })
            did.push(`open ${number(this)}`)
        })
        spyOn(TunerModal.prototype, 'close').mockImplementation(function (this: TunerModal) {
            did.push(`close ${number(this)}`)
        })
        spyOn(TunerModal.prototype, 'setVolume').mockImplementation((v) => void did.push(`${v}`))
        const plugin = Object.assign(
            new MusicPracticePlugin(fake<App>({}), fake<PluginManifest>({})),
            {
                app: { workspace: { getLeavesOfType: () => [] } },
                saveData: (): Promise<void> => Promise.resolve()
            }
        )
        const button = () => {
            const el = { isConnected: true, focused: 0, focus: () => void el.focused++ }
            return el
        }
        return { plugin, did, windows, button }
    }
    afterEach(() => mock.restore())

    test('is one at a time: opened again, the one before closes', () => {
        const { plugin, did } = setUp()
        plugin.openTuner()
        plugin.openTuner()
        expect(did).toEqual(['open 1', 'close 1', 'open 2'])
    })

    test('a window that closes late takes neither the focus nor the place of the newer one', () => {
        const { plugin, windows, button, did } = setUp()
        const [first, second] = [button(), button()]
        plugin.openTuner(fake<HTMLElement>(first))
        plugin.openTuner(fake<HTMLElement>(second))
        windows[0]!.onClose()
        expect(first.focused).toBe(0)
        // The newer one is still the plugin's: it closes with it.
        plugin.onunload()
        expect(did.at(-1)).toBe('close 2')
        windows[1]!.onClose()
        expect(second.focused).toBe(1)
    })

    test('opened again by its command, it still gives the focus back to its first button', () => {
        const { plugin, windows, button } = setUp()
        const tune = button()
        plugin.openTuner(fake<HTMLElement>(tune))
        plugin.openTuner()
        // A phone: the first one closes after its animation.
        windows[0]!.onClose()
        expect(tune.focused).toBe(0)
        windows[1]!.onClose()
        expect(tune.focused).toBe(1)
    })

    test('closes when the plugin unloads', () => {
        const { plugin, did } = setUp()
        plugin.openTuner()
        plugin.onunload()
        expect(did).toEqual(['open 1', 'close 1'])
    })

    test('takes a new volume at once', async () => {
        const { plugin, did } = setUp()
        plugin.openTuner()
        await plugin.updateSettings((draft) => {
            draft.playback.volume = 30
        })
        expect(did).toEqual(['open 1', '0.3'])
    })

    test('follows a sync, with the settings it brought', async () => {
        const { plugin, did } = setUp()
        const stored = structuredClone<PluginSettings>(plugin.settings)
        Object.assign(stored.tuner, { reference: 442, precision: 'fine' })
        Object.assign(plugin, { loadData: () => Promise.resolve(stored) })
        spyOn(TunerModal.prototype, 'followSettings').mockImplementation(() => {
            did.push(`${plugin.settings.tuner.reference} ${plugin.settings.tuner.precision}`)
        })
        plugin.openTuner()
        await plugin.onExternalSettingsChange()
        expect(did).toEqual(['open 1', '442 fine'])
    })

    /** The plugin over a stored file that takes a moment to be written and read. */
    function setUpStored() {
        const { plugin } = setUp()
        const disk = { data: structuredClone<PluginSettings>(plugin.settings), fails: false }
        Object.assign(plugin, {
            loadData: async () => {
                const read = structuredClone(disk.data)
                await Bun.sleep(10)
                return read
            },
            saveData: async (next: PluginSettings) => {
                await Bun.sleep(1)
                if (disk.fails) throw new Error('disk full')
                disk.data = structuredClone(next)
            }
        })
        return { plugin, disk }
    }

    test('a choice made in the same instant as a sync is kept, before or after it', async () => {
        for (const syncFirst of [true, false]) {
            const { plugin, disk } = setUpStored()
            const sync = () => plugin.onExternalSettingsChange()
            const choose = () =>
                plugin.updateSettings((draft) => {
                    draft.tuner.precision = 'fine'
                })
            await Promise.all(syncFirst ? [sync(), choose()] : [choose(), sync()])
            expect(disk.data.tuner.precision).toBe('fine')
            expect(plugin.settings.tuner.precision).toBe('fine')
        }
    })

    test('a sync still arrives after a save that failed', async () => {
        const { plugin, disk } = setUpStored()
        disk.fails = true
        const save = plugin.updateSettings((draft) => {
            draft.tuner.precision = 'fine'
        })
        disk.data.tuner.reference = 442
        const sync = plugin.onExternalSettingsChange()
        const [saved] = await Promise.allSettled([save, sync])
        expect(saved.status).toBe('rejected')
        expect(plugin.settings.tuner.reference).toBe(442)
        expect(plugin.settings.tuner.precision).toBe('normal')
    })
})

describe('what the tuner window is given (#49)', () => {
    afterEach(() => mock.restore())

    /** The window's own parts, as the plugin made them. */
    async function given(change: (draft: PluginSettings) => void): Promise<TunerDeps> {
        spyOn(TunerModal.prototype, 'open').mockImplementation(() => {})
        const plugin = Object.assign(
            new MusicPracticePlugin(fake<App>({}), fake<PluginManifest>({})),
            {
                app: { workspace: { getLeavesOfType: () => [] } },
                saveData: (): Promise<void> => Promise.resolve()
            }
        )
        plugin.openTuner()
        await plugin.updateSettings(change)
        return Reflect.get(Reflect.get(plugin, 'tuner') as object, 'deps') as TunerDeps
    }

    test('is the volume and the guitar of Settings → Playback, read when needed', async () => {
        const deps = await given((draft) => {
            draft.playback.volume = 0
            draft.playback.guitar = 'overdrive'
        })
        expect(deps.volume()).toBe(0)
        expect(deps.guitar()).toBe('overdrive')
    })

    test('is a microphone that is off until it is opened', async () => {
        const deps = await given(() => {})
        const states: string[] = []
        const microphone = deps.microphone(fake<Window>({ clearTimeout: () => {} }), {
            state: (state) => states.push(state),
            readings: () => {}
        })
        microphone.close()
        expect(states).toEqual([])
    })
})

describe("the blocks Obsidian draws before the plugin's languages (#165)", () => {
    type PostProcessor = (el: unknown, ctx: unknown) => void

    /** The plugin loaded in an Obsidian whose layout is ready or not; `ready` makes it ready. */
    async function loaded(layoutReady: boolean) {
        const waiting: (() => void)[] = []
        const postProcessors: PostProcessor[] = []
        const cleanups: (() => void)[] = []
        const nothing = () => {}
        const item = () => ({
            addClass: nothing,
            setAttr: nothing,
            setText: nothing,
            toggleClass: nothing,
            addEventListener: nothing
        })
        const files = { path: 'Song.md' }
        const plugin = Object.assign(
            new MusicPracticePlugin(fake<App>({}), fake<PluginManifest>({})),
            {
                manifest: { id: 'music-practice', name: 'Music Practice', version: '0.0.0' },
                app: {
                    workspace: {
                        layoutReady,
                        onLayoutReady: (run: () => void) =>
                            layoutReady ? run() : void waiting.push(run),
                        on: nothing,
                        getLeavesOfType: () => [],
                        detachLeavesOfType: nothing
                    },
                    vault: {
                        configDir: 'config',
                        adapter: { exists: () => Promise.resolve(false) },
                        on: nothing,
                        getMarkdownFiles: () => [],
                        getFileByPath: () => files
                    },
                    metadataCache: { on: nothing, getFileCache: () => null },
                    loadLocalStorage: () => '0.0.0',
                    saveLocalStorage: nothing
                },
                loadData: (): Promise<unknown> => Promise.resolve(null),
                register: (cleanup: () => void) => void cleanups.push(cleanup),
                registerInterval: (id: number) => void cleanups.push(() => clearInterval(id)),
                registerMarkdownPostProcessor: (p: PostProcessor) => void postProcessors.push(p),
                registerView: nothing,
                registerEvent: nothing,
                registerObsidianProtocolHandler: nothing,
                registerMarkdownCodeBlockProcessor: nothing,
                addCommand: nothing,
                addRibbonIcon: nothing,
                addStatusBarItem: item,
                addSettingTab: nothing
            }
        )
        await plugin.onload()
        return {
            postProcessors,
            ready: () => {
                for (const run of waiting.splice(0)) run()
            },
            off: () => {
                plugin.onunload()
                for (const cleanup of cleanups) cleanup()
            }
        }
    }

    const KEY = Symbol.for('music-practice.left-blocks')
    /** Runs a post-processor on a part of a note with these code blocks; the languages noted. */
    const noted = (process: PostProcessor, languages: string[]): string[] => {
        const codes = languages.map((language) => ({
            parentElement: {},
            textContent: '',
            classList: { contains: (name: string) => name === `language-${language}` }
        }))
        process({ querySelectorAll: () => codes }, { sourcePath: 'Song.md', addChild: () => {} })
        const left = Reflect.get(window, KEY) as Set<{ language: string }> | undefined
        Reflect.deleteProperty(window, KEY)
        return [...(left ?? [])].map(({ language }) => language)
    }

    test("at Obsidian's start, every language's blocks are noted until the layout is ready", async () => {
        const { postProcessors, ready, off } = await loaded(false)
        expect(postProcessors).toHaveLength(1)
        const [process] = postProcessors
        const all = ['tab', 'score', 'chord', 'chords', 'playalong']
        expect(noted(process!, [...all, 'js'])).toEqual(all)
        // The languages are registered then: Obsidian draws the blocks with them.
        ready()
        expect(noted(process!, all)).toEqual([])
        off()
    })

    test('turned on later, it goes through no part of a note', async () => {
        const { postProcessors, off } = await loaded(true)
        expect(postProcessors).toEqual([])
        off()
    })
})

describe('Export and Save BPM of a score in full screen (#165)', () => {
    /** A drawn score with the plugin's controls in its bar; `did` is what happened, in order. */
    function score(full: boolean) {
        const did: string[] = []
        let now = 0
        let timers: { at: number; run: () => void }[] = []
        let changed: (() => void) | null = null
        const doc = {
            fullscreenElement: null as unknown,
            addEventListener: (_type: string, listener: () => void) => void (changed = listener),
            removeEventListener: () => void (changed = null),
            exitFullscreen: () => {
                did.push('exit')
                return Promise.resolve()
            }
        }
        const clicks: Record<string, () => void> = {}
        const bar = {
            createEl: (_tag: string, { cls }: { cls: string }) => ({
                ownerDocument: doc,
                win: {
                    setTimeout: (run: () => void, ms: number) => timers.push({ at: now + ms, run })
                },
                addEventListener: (_type: string, listener: (event: unknown) => void) => {
                    clicks[cls] = () => listener({})
                },
                focus: () => did.push('focus'),
                getBoundingClientRect: () => ({ left: 10, bottom: 20 })
            })
        }
        const el = {
            ownerDocument: doc,
            contains: (other: unknown) => other === el,
            classList: { contains: () => false },
            querySelector: () => bar
        }
        if (full) doc.fullscreenElement = el
        const plugin = Object.assign(
            Object.create(MusicPracticePlugin.prototype) as MusicPracticePlugin,
            {
                items: { items: () => [{ path: 'Song.md' }] },
                openSaveBpm: () => did.push('dialog')
            }
        )
        const decorate = Reflect.get(plugin, 'decorateScore') as (
            result: unknown,
            sourcePath: string
        ) => void
        decorate.call(plugin, { el, api: { score: { tempo: 120 } } }, 'Song.md')
        return {
            did,
            click: (cls: string) => clicks[cls]!(),
            /** The browser has left full screen. */
            left: () => {
                doc.fullscreenElement = null
                changed?.()
            },
            wait: (ms: number) => {
                now += ms
                const due = timers.filter(({ at }) => at <= now)
                timers = timers.filter(({ at }) => at > now)
                for (const { run } of due) run()
            }
        }
    }

    /** Runs `run` with the menus opened written in `did`. */
    function withMenus(did: string[], run: () => void) {
        const was = Object.getOwnPropertyDescriptors(Menu.prototype)
        Menu.prototype.showAtMouseEvent = function () {
            did.push('menu at the mouse')
            return this
        }
        Menu.prototype.showAtPosition = function ({ x, y }) {
            did.push(`menu at ${x},${y}`)
            return this
        }
        try {
            run()
        } finally {
            Object.defineProperties(Menu.prototype, was)
        }
    }

    test('Export leaves full screen, then opens its menu at its button, once that is in place', () => {
        const s = score(true)
        withMenus(s.did, () => {
            s.click('mp-score-export')
            expect(s.did).toEqual(['exit'])
            s.left()
            expect(s.did).toEqual(['exit', 'focus'])
            // The score takes the note's width back meanwhile (measured: 40 ms).
            s.wait(50)
            expect(s.did).toEqual(['exit', 'focus'])
            s.wait(50)
            expect(s.did).toEqual(['exit', 'focus', 'menu at 10,20'])
        })
    })

    test('Save BPM leaves full screen, then opens its dialog, which gives its button the focus back', () => {
        const s = score(true)
        s.click('mp-score-save-bpm')
        expect(s.did).toEqual(['exit'])
        s.left()
        expect(s.did).toEqual(['exit', 'focus', 'dialog'])
    })

    test('out of full screen, both open at once and leave the focus alone', () => {
        const s = score(false)
        withMenus(s.did, () => {
            s.click('mp-score-export')
            s.click('mp-score-save-bpm')
        })
        expect(s.did).toEqual(['menu at the mouse', 'dialog'])
    })
})
