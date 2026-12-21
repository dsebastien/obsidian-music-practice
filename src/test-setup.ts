/**
 * Test setup file that mocks the 'obsidian' module.
 * The obsidian package is types-only and has no runtime code,
 * so we need to provide mock implementations for tests.
 */
import { mock } from 'bun:test'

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
    MarkdownRenderChild: class MarkdownRenderChild {
        containerEl: HTMLElement
        registered: (() => unknown)[] = []
        constructor(containerEl: HTMLElement) {
            this.containerEl = containerEl
        }
        register(cleanup: () => unknown) {
            this.registered.push(cleanup)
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
        onload() {}
        onunload() {}
        load() {
            this.onload()
        }
        unload() {
            this.onunload()
            for (const cleanup of this.registered) cleanup()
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
