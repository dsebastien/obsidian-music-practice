/**
 * Test setup file that mocks the 'obsidian' module.
 * The obsidian package is types-only and has no runtime code,
 * so we need to provide mock implementations for tests.
 */
import { mock } from 'bun:test'

// The blocks left in callouts wait on the window (`block-holder.ts`).
;(globalThis as { window?: unknown }).window ??= globalThis

/** As Obsidian's component: loads and unloads its children with it, each once. */
class FakeComponent {
    registered: (() => unknown)[] = []
    register(cleanup: () => unknown) {
        this.registered.push(cleanup)
    }
    onload() {}
    onunload() {}
    loaded = false
    children: { load: () => void; unload: () => void }[] = []
    load() {
        if (this.loaded) return
        this.loaded = true
        this.onload()
        for (const child of [...this.children]) child.load()
    }
    unload() {
        if (!this.loaded) return
        this.loaded = false
        while (this.children.length) this.children.pop()!.unload()
        while (this.registered.length) this.registered.pop()!()
        this.onunload()
    }
    addChild<T extends { load: () => void; unload: () => void }>(child: T): T {
        this.children.push(child)
        if (this.loaded) child.load()
        return child
    }
    removeChild<T extends { load: () => void; unload: () => void }>(child: T): T {
        const at = this.children.indexOf(child)
        if (at >= 0) {
            this.children.splice(at, 1)
            child.unload()
        }
        return child
    }
}

// Mock the obsidian module (fire-and-forget, no need to await)
void mock.module('obsidian', () => ({
    Notice: class Notice {
        constructor(_message: string, _timeout?: number) {
            // No-op for tests
        }
    },
    // These are only used as types, but we provide empty implementations
    // in case they're ever accessed at runtime
    App: class App {},
    TFile: class TFile {},
    Plugin: class Plugin {},
    // The What's new view (reached from plugin.ts) extends ItemView and
    // renders with MarkdownRenderer.
    MarkdownRenderer: { render: async () => {} },
    // Notation blocks (plugin.ts → notation.service.ts) wrap renders in a render child.
    Component: FakeComponent,
    MarkdownRenderChild: class MarkdownRenderChild extends FakeComponent {
        containerEl: HTMLElement
        constructor(containerEl: HTMLElement) {
            super()
            this.containerEl = containerEl
        }
        /** The DOM listeners it registered (#175), recorded: the fakes of specs have no DOM. */
        domEvents: {
            el: unknown
            type: string
            callback: (event: unknown) => unknown
            options?: unknown
        }[] = []
        registerDomEvent(
            el: unknown,
            type: string,
            callback: (event: unknown) => unknown,
            options?: unknown
        ) {
            this.domEvents.push({ el, type, callback, options })
        }
    },
    // Identify this chord asks which reading with a suggest modal.
    SuggestModal: class SuggestModal {},
    // The practice panel.
    ItemView: class ItemView {},
    getFrontMatterInfo: () => ({ exists: false, frontmatter: '' }),
    parseYaml: () => ({}),
    Platform: { isMobile: false },
    // The plugin's language: English in tests.
    getLanguage: () => 'en',
    MarkdownPreviewRenderer: class MarkdownPreviewRenderer {},
    PluginSettingTab: class PluginSettingTab {},
    Setting: class Setting {},
    MarkdownView: class MarkdownView {},
    TAbstractFile: class TAbstractFile {},
    TFolder: class TFolder {},
    AbstractInputSuggest: class AbstractInputSuggest {},
    SearchComponent: class SearchComponent {},
    // Modal primitives — needed for ConfirmModal-style replacements
    // for the forbidden window.confirm(). See AGENTS.md.
    Modal: class Modal {
        contentEl: HTMLElement = {} as HTMLElement
        titleEl: HTMLElement = {} as HTMLElement
        setTitle(_title: string) {
            return this
        }
        open() {}
        close() {}
        onOpen() {}
        onClose() {}
    },
    FuzzySuggestModal: class FuzzySuggestModal {
        setPlaceholder(_placeholder: string) {}
        getItems(): unknown[] {
            return []
        }
        getItemText(_item: unknown): string {
            return ''
        }
        onChooseItem(_item: unknown) {}
        open() {}
        close() {}
    },
    // UI components commonly reached for in settings tabs
    ButtonComponent: class ButtonComponent {
        setButtonText(_text: string) {
            return this
        }
        setIcon(_icon: string) {
            return this
        }
        setTooltip(_tooltip: string) {
            return this
        }
        setCta() {
            return this
        }
        setWarning() {
            return this
        }
        setDestructive() {
            return this
        }
        onClick(_cb: () => unknown) {
            return this
        }
    },
    Menu: class Menu {
        addItem(_cb: (item: unknown) => unknown) {
            return this
        }
        showAtMouseEvent(_e: MouseEvent) {}
        showAtPosition(_p: { x: number; y: number }) {}
    },
    // Network — the obsidian-fetch adapter wraps this
    requestUrl: (_params: unknown) =>
        Promise.resolve({
            status: 200,
            headers: {},
            text: '',
            json: {},
            arrayBuffer: new ArrayBuffer(0)
        }),
    debounce: (fn: (...args: unknown[]) => unknown) => fn,
    normalizePath: (path: string) =>
        path
            .replace(/\\/g, '/')
            .replace(/\/+/g, '/')
            .replace(/^\/|\/$/g, ''),
    setIcon: () => {}
}))

// alphaTab's embedded files are virtual modules made by the build (scripts/build.ts).
void mock.module('virtual:alphatab-script', () => ({ default: '' }))
void mock.module('virtual:alphatab-font', () => ({ default: 'data:font/woff2;base64,' }))
void mock.module('virtual:alphatab-soundfont', () => ({ default: '' }))
void mock.module('virtual:microphone-worker', () => ({ default: '' }))
void mock.module('virtual:microphone-worklet', () => ({ default: '' }))
