import { MarkdownPreviewRenderer, MarkdownRenderChild, MarkdownView } from 'obsidian'
import type { MarkdownSectionInformation, Plugin, Workspace } from 'obsidian'
import { t } from '../i18n/i18n'
import { libraryLanguage } from '../i18n/library-language'
import {
    LANGUAGES,
    blockFromProperties,
    renderBlock,
    textTabToAlphaTex
} from '@dsebastien/music-notation'
import type {
    Naming,
    NotationLanguage,
    RenderOptions,
    RenderResult
} from '@dsebastien/music-notation'
import { lookupGuitarVoicing } from '@dsebastien/music-notation/voicings'
import { TAB_SETTING_LINE, parseTabSource, renderTab } from '@dsebastien/music-notation/tab'
import type { Staves, TabResult, TabSettingKey } from '@dsebastien/music-notation/tab'
import type { Engine, Hand, PlayEffects, PlayOptions } from '@dsebastien/music-notation'
import type { AlphaTabRuntime, AlphaTabWindow } from './alphatab.service'
import type { RenderDefaults } from '../domain/notation-layout'
import type { TempoUnit } from '../domain/playback'
import { textTabView } from '../ui/text-tab-view'
import { addBlock, drawLeftBlocks, leaveBlocks, noteAt } from './block-holder'
import type { DrawBlock, NoteFiles } from './block-holder'
import { dropTab } from './tab-drop'
import { TabLinks } from './tab-links'
import { colorsOf, keyOfApi, recolorTab } from './tab-colors'
import { onNextStyleChange } from './theme-watch'
import { KeepFocus, blockHolder } from './keep-focus'
import type { KeepKind } from './keep-focus'
import { keepReadingViewOnTaps, keepSourceHiddenOnClicks } from './player-taps'
import type { BlockPlace } from './keep-focus'
import type { TextTabView } from '../ui/text-tab-view'

/** Tabs and scores, drawn by alphaTab through the library's tab entry (#15). */
export const TAB_LANGUAGES = ['tab', 'score'] as const
export type TabLanguage = (typeof TAB_LANGUAGES)[number]

/** Every block language the plugin can draw. */
export type BlockLanguage = NotationLanguage | TabLanguage
export const BLOCK_LANGUAGES: readonly BlockLanguage[] = [...LANGUAGES, ...TAB_LANGUAGES]

export type NotationToggles = Record<BlockLanguage, boolean>

/** What tab blocks need: alphaTab, the files they name, and extras on the drawn score. */
export interface TabHost {
    runtime: AlphaTabRuntime
    /** The bytes of a file a block names, from the note it's in; null when not found. */
    resolveFile: (link: string, sourcePath: string) => Promise<Uint8Array | null>
    /** Adds the plugin's own controls (export) once a score is drawn. */
    decorate?: (result: TabResult, sourcePath: string) => void
    /** Converts a plain-text tab block into alphaTex in its note (#60); no button without it. */
    convert?: (request: ConvertRequest) => void
    /** Writes `staves:` in a block of a note (Keep this view, #83); no such button without it. */
    keepView?: (request: ConvertRequest, staves: Staves) => void
    /**
     * Writes `loop: <value>` in a block of a note (Keep on the loop's chip, music-notation 0.31.0);
     * no Keep without it. It writes later: the block's `onKeepLoop` returns at once.
     */
    keepLoop?: (request: ConvertRequest, value: string) => void
    /**
     * Keep's check, before the click reaches the chip: false when the block can't be written now
     * (it says why in a notice); the click then stops there, so the block neither hides Keep nor
     * says "Loop kept". Without it, every click goes on.
     */
    checkKeepLoop?: (request: ConvertRequest) => boolean
    /**
     * Where a block is in its note when Obsidian gives no section for it (a callout in live
     * preview): from the editor of its pane; null when it can't tell.
     */
    editorSection?: (
        el: HTMLElement,
        sourcePath: string
    ) => Pick<MarkdownSectionInformation, 'lineStart' | 'lineEnd' | 'text'> | null
    /**
     * Settings → Playback → Volume (0 to 1), read at each Play: the tab and score bar has no
     * volume of its own since music-notation 0.18 (#82); a change is heard at once (#85).
     */
    volume?: () => number
    /**
     * Settings → Playback, the room and the amplifier (music-notation #103), read each time a tab
     * or score starts to play. Tabs and scores get the room; the library gives them no amplifier.
     */
    effects?: () => PlayEffects
    /** Settings → Playback → Tab tempo (music-notation #114): the unit a bar shows first. */
    tempoUnit?: () => TempoUnit
    /** The reader switched the unit on a bar: saved for the next scores. */
    saveTempoUnit?: (unit: TempoUnit) => void
    /**
     * Settings → Notation → Note names (letters, solfège, German): how a tab or a score writes
     * the names of its notes when they are on (`names: on`, the bar's Note names button;
     * music-notation #112).
     */
    naming?: () => Naming
    /**
     * Settings → Playback → Sound, in the library's names (music-notation #124): the engine a
     * tab or score plays through unless its block has an `engine:` line. The library plays the
     * sound pack's files when they are on this device, else the built-in soundfont (#100).
     */
    engine?: () => Engine
    /**
     * Settings → Notation → Left-handed: the hand of the fretboard that follows a tab or a score
     * (the bar's Fretboard, music-notation 0.29.0), read at each drawing. A block's `hand:` line
     * comes first.
     */
    hand?: () => Hand
}

/** What a block's actions (Edit as alphaTex, Keep this view) know about it. */
export interface ConvertRequest {
    el: HTMLElement
    language: TabLanguage
    source: string
    sourcePath: string
    /**
     * Where Obsidian drew the block from, read when the button is selected, with the note's text
     * when it gives it; from the editor when Obsidian gives none (`TabHost.editorSection`).
     */
    section: () =>
        | (Pick<MarkdownSectionInformation, 'lineStart' | 'lineEnd'> &
              Partial<Pick<MarkdownSectionInformation, 'text'>>)
        | null
}

/**
 * alphaTex comments: a tab written in one (for reference) doesn't make the block a text tab.
 * `//` only at a line start or after a space (text tabs use `5//7` for slides).
 */
const COMMENTS = /\/\*[\s\S]*?\*\/|(^|\s)\/\/[^\n]*/gm

/** A text tab line: a string name or number, or a drum's name, a bar line, then mostly dashes. */
const isStaffLine = (line: string): boolean => {
    if (!/^\s*[A-Za-z0-9#-]{0,8}\s*[|:]/.test(line)) return false
    const dashes = line.match(/-/g)?.length ?? 0
    return dashes >= 4 && dashes * 3 >= line.replace(/\s/g, '').length
}

/**
 * Whether a tab or score block holds a plain-text tab (`e|---0---|` lines) rather than alphaTex:
 * notes written before the plugin drew tabs used ```tab for monospace text. A tab the library
 * converts, or two staff lines or more (blank staves, drum tabs, a few strings, text after them).
 */
export const isTextTab = (source: string): boolean => {
    if (textTabOf(source) !== null) return true
    return source.replace(COMMENTS, '').split('\n').filter(isStaffLine).length >= 2
}

/** Staff lines with no note on them: a blank stave, a template to fill in by hand. */
const isBlankStaff = (source: string): boolean => {
    const staves = source.split('\n').filter(isStaffLine)
    return (
        staves.length > 0 &&
        staves.every((line) => !/[^\s|:-]/.test(line.replace(/^\s*[A-Za-z0-9#-]{0,8}\s*[|:]/, '')))
    )
}

/**
 * The alphaTex of a block holding a plain-text tab the library reads (comments left out); else
 * null. Blank staves stay text: the library reads them as empty bars, but they are templates.
 */
export const textTabOf = (source: string): string | null => {
    const text = source.replace(COMMENTS, '')
    return isBlankStaff(text) ? null : textTabToAlphaTex(text)
}

/** A block shown as Obsidian shows code (a language turned off, a plain-text tab). */
const asCode = (el: HTMLElement, language: string, source: string) =>
    el.createEl('pre').createEl('code', { cls: `language-${language}`, text: source })

/**
 * Where the library's parser ends a tab block's settings (`texLine`: settings, blank lines and
 * comments come before it); null when it can't read the block (a wrong `staves:` line, a block
 * with settings only).
 */
const settingsEnd = (source: string): number | null => {
    try {
        return parseTabSource('tab', source).texLine
    } catch {
        return null
    }
}

/** A blank line, or a `//` comment, among a block's settings. */
const isBlankOrComment = (line: string): boolean => !line.trim() || /^\s*\/\//.test(line)

/**
 * A tab block's settings and the text after them; no settings when it has none. The settings end
 * where the library's parser ends them (`parseTabSource().texLine`), for every block it reads:
 * its rules decide what a `Solo:`, `Mute: x2` or `Loop: x4` above a text tab is (a section
 * label: the text starts there), and a rule it adds needs nothing here. When the parser can't read
 * the block, the settings are the lines with a key of `TAB_SETTING_KEYS` at the top (no label
 * rule: the block fails to draw all the same). Blank lines and comments after the last setting go
 * with the text; a block whose first line (blank lines and comments aside) is no setting line has
 * none, unparsed. A line may end in `\r` (CRLF), as the library splits lines on `\r?\n`: the
 * lines keep it, so the block's text stays as written.
 */
export function splitSettings(source: string): { settings: string[]; rest: string } {
    const lines = source.split('\n')
    const first = lines.findIndex((line) => !isBlankOrComment(line))
    if (first < 0 || !TAB_SETTING_LINE.test(lines[first]!)) return { settings: [], rest: source }
    const end = settingsEnd(source)
    let last = -1
    for (let i = first; i < (end ?? lines.length); i++) {
        const line = lines[i]!
        if (isBlankOrComment(line)) continue
        if (end === null && !TAB_SETTING_LINE.test(line)) break
        last = i
    }
    if (last < 0) return { settings: [], rest: source }
    return {
        settings: lines.slice(0, last + 1),
        rest: lines
            .slice(last + 1)
            .join('\n')
            .replace(/^(?:[ \t]*\r?\n)+/, '')
    }
}

/**
 * What a plain-text tab block draws (#84): its settings lines, then the library's alphaTex of the
 * rest, made in memory at each draw (the note doesn't change); null when the library can't read
 * it or it's a blank stave (it shows as code then).
 */
export function textTabSource(source: string): string | null {
    const { settings, rest } = splitSettings(source)
    const tex = textTabOf(rest)
    return tex === null ? null : [...settings, tex].join('\n')
}

/**
 * A tab block's text with `<key>: <value>` (Keep this view writes `staves:`, #83; Keep writes
 * `loop:`, music-notation 0.31.0): the last line of that key among its settings, the one the
 * library reads when there are two, changed in place (a `// comment` at its end kept), else a new
 * first line. The rest stays as written, line ends too (CRLF).
 */
export function withSetting(source: string, key: TabSettingKey, value: string): string {
    const { settings } = splitSettings(source)
    // The block's line end (CRLF or LF), kept on the line written.
    const end = /^[^\n]*\r\n/.test(source) ? '\r' : ''
    const at = settings.findLastIndex(
        (line) => TAB_SETTING_LINE.exec(line)?.[1]?.toLowerCase() === key
    )
    if (at < 0) return `${key}: ${value}${end}\n${source}`
    const lines = source.split('\n')
    const [, comment = '', cr = ''] =
        /^.*?(\s*\/\/.*?)?(\r?)$/.exec(lines[at]!.replace(/^[^:]*:/, '')) ?? []
    lines[at] = `${key}: ${value}${comment}${cr}`
    return lines.join('\n')
}

/** A tab block's text with `staves: <view>` (Keep this view, #83): see `withSetting`. */
export const withStaves = (source: string, staves: Staves): string =>
    withSetting(source, 'staves', staves)

/** A plain-text tab drawn as tablature: its text, and the conversion in its note (#84). */
export interface TextTabBlock {
    text: string
    /** Edit as alphaTex; null when the block isn't in a note (a canvas card). */
    edit: (() => void) | null
}

/**
 * Under a tab or score error: the block's text, folded, with the line the error points at marked
 * (#61; from 1, null without one). Without it, the text stays hidden until the note is edited.
 * The line is the library's own (`ready` gives it since music-notation 0.23.0): the message is
 * translated, so it is no longer read out of it.
 */
export function showSource(el: HTMLElement, source: string, line: number | null): HTMLElement {
    const details = el.createEl('details', { cls: 'mp-tab-source' })
    details.createEl('summary', { text: t('notation.blockText') })
    const code = details.createEl('pre').createEl('code')
    const marked = line
    source.split('\n').forEach((line, i) => {
        code.createSpan({
            cls: i + 1 === marked ? 'mp-tab-source-line mp-tab-source-error' : 'mp-tab-source-line',
            // A space keeps an empty line's height.
            text: line.length ? line : ' '
        })
    })
    return details
}

/**
 * The new block after a Keep takes the focus: its Settings button after Keep this view; after
 * Keep, the clear button of its loop's chip (its Settings button when it has none), then it says
 * "Loop kept". False when it can't take it (a hidden copy).
 */
function keptFocus(result: TabResult, kind: KeepKind): boolean {
    if (!focusAgain(result, kind)) return false
    if (kind === 'loop') result.sayLoopKept()
    return true
}

/** The focus back on the new block's control after a Keep (`keptFocus`), nothing said. */
const focusAgain = (result: TabResult, kind: KeepKind): boolean =>
    kind === 'view' ? result.focusSettings() : result.focusLoopClear() || result.focusSettings()

/** Whether a click is on the Keep of a loop's chip (the library's `mn-tab-keep-loop` button). */
const isKeepLoop = (target: EventTarget | null): boolean =>
    !!(target as Partial<Element> | null)?.closest?.('.mn-tab-keep-loop')

/**
 * A tab or score block: alphaTab is loaded on the first one, then the score draws and plays.
 * It draws once the block is on the page, in the window it shows in: alphaTab, its font and its
 * player belong to that window (popouts), and the note may be moved to another window later.
 */
class TabChild extends MarkdownRenderChild {
    private result: TabResult | null = null
    /** What `result` was given of the plugin, taken back when it is dropped (#165). */
    private links = new TabLinks()
    /** Whether `result` is drawn (its alphaTab worker has loaded). */
    private drawn = false
    /** The colors `result` is drawn with (`keyOfApi`), to draw it again when the theme changes. */
    private colors: string | null = null
    private loading: HTMLElement | null = null
    private gone = false
    /** Bumped at each draw, so a draw that finishes late after a newer one does nothing. */
    private generation = 0

    /** A text tab's controls, and whether it shows as text (kept across redraws). */
    private textView: TextTabView | null = null
    private asText = false

    constructor(
        el: HTMLElement,
        private readonly language: TabLanguage,
        /** What it draws: the block's text, or a text tab's alphaTex (#84). */
        readonly source: string,
        private readonly host: TabHost,
        private readonly sourcePath: string,
        private readonly live: Set<TabChild>,
        /** A plain-text tab drawn as tablature (#84); null for alphaTex and files. */
        readonly textTab: TextTabBlock | null = null,
        /** Keep this view: writes `staves:` in the block (#83); null when it can't. */
        readonly keepView: ((staves: Staves) => void) | null = null,
        /** Called each time it is drawn (alphaTab drew it): Keep's focus (#165). */
        private readonly onDrawn: ((result: TabResult) => void) | null = null,
        /**
         * Keep on the loop's chip: writes `loop:` in the block and returns at once, true when the
         * new block says "Loop kept" (false: this one says it); null when it can't.
         */
        readonly keepLoop: ((value: string) => boolean) | null = null
    ) {
        super(el)
    }

    /** A text tab's text, with its buttons, in place of the drawing (`el`, hidden). */
    private showText(el: HTMLElement, drawn: boolean, result: TabResult | null): void {
        const textTab = this.textTab
        if (!textTab) return
        const api = result?.api ?? null
        this.textView = textTabView(el, {
            text: textTab.text,
            language: this.language,
            edit: textTab.edit,
            drawn,
            ...(result ? { closePanels: () => result.closePanels() } : {}),
            onShow: (text) => {
                this.asText = text
                // The music stops while its text shows.
                if (text) api?.pause()
            }
        })
        if (drawn && this.asText) this.textView.show(true)
    }

    override onload(): void {
        this.live.add(this)
        const el = this.containerEl
        // Taps on its player never switch the note to editing (#175).
        keepReadingViewOnTaps(el, (target, type, listener) =>
            this.registerDomEvent(target, type, listener)
        )
        // Clicks on its buttons never turn a callout around it into text in live preview.
        keepSourceHiddenOnClicks(el, (target, type, listener, options) =>
            this.registerDomEvent(target, type, listener, options)
        )
        if (el.isConnected) this.draw()
        else this.register(el.onNodeInserted(() => this.draw(), true))
        // Moved to another window (a tab dragged to a popout): drawn again there.
        this.register(el.onWindowMigrated(() => this.draw()))
    }

    /** Drawn again with the sounds there are now (the sound pack came or went, #100). */
    redraw(): void {
        if (this.containerEl.isConnected) this.draw()
    }

    private draw(): void {
        if (this.gone) return
        const generation = ++this.generation
        this.dropResult()
        this.loading?.remove()
        this.clearText()
        const win = (this.containerEl.ownerDocument.defaultView ?? window) as AlphaTabWindow
        const loading = this.containerEl.createDiv({
            cls: 'mn-tab-loading',
            text: t('notation.loading')
        })
        this.loading = loading
        this.host.runtime
            .module(win)
            .then((alphaTab) => {
                if (this.gone || generation !== this.generation) return
                loading.remove()
                const keep = this.keepView
                const keepLoop = this.keepLoop
                const { host, links } = this
                const { volume, effects, saveTempoUnit } = host
                const assets = host.runtime.assets(win)
                const { instruments } = assets
                this.result = renderTab(this.language, this.source, this.containerEl, {
                    alphaTab,
                    // The bar's buttons and the messages in Obsidian's language (#112).
                    language: libraryLanguage(),
                    // Note names on the notes follow the Note names setting (music-notation #112).
                    ...(this.host.naming ? { naming: this.host.naming() } : {}),
                    assets:
                        typeof instruments === 'function'
                            ? {
                                  ...assets,
                                  instruments: links.give(instruments, Promise.resolve(null))
                              }
                            : assets,
                    ...(this.host.engine ? { engine: this.host.engine() } : {}),
                    ...(this.host.hand ? { hand: this.host.hand() } : {}),
                    resolveFile: links.give(
                        (link: string) => host.resolveFile(link, this.sourcePath),
                        Promise.resolve(null)
                    ),
                    ...(volume ? { volume: links.give(volume, 0) } : {}),
                    ...(effects ? { effects: links.give(effects, {}) } : {}),
                    ...(this.host.tempoUnit ? { tempoUnit: this.host.tempoUnit() } : {}),
                    ...(saveTempoUnit ? { onTempoUnit: links.give(saveTempoUnit, undefined) } : {}),
                    // Text tabs show tablature unless a staves: line says otherwise (#84).
                    ...(this.textTab ? { defaultStaves: 'tab' as const } : {}),
                    ...(keep ? { onKeepView: links.give(keep, undefined) } : {}),
                    ...(keepLoop ? { onKeepLoop: links.give(keepLoop, false) } : {})
                })
                const result = this.result
                void result.ready.then(({ ok, line }) => {
                    if (this.gone || result !== this.result) return
                    this.drawn = ok
                    if (ok) {
                        // The colors alphaTab was made with, not the ones of now: a theme change
                        // while it loaded found it not drawn yet; it takes the new ones here.
                        this.colors = result.api ? keyOfApi(result.api) : null
                        this.recolor()
                        this.host.decorate?.(result, this.sourcePath)
                    }
                    // A text tab alphaTab can't draw shows as code, as before (#84).
                    if (this.textTab) this.showText(result.el, ok, result)
                    else if (!ok) showSource(result.el, this.source, line ?? null)
                    if (ok) this.onDrawn?.(result)
                })
            })
            .catch((error: unknown) => {
                if (this.gone || generation !== this.generation) return
                if (this.textTab) {
                    this.showText(loading, false, null)
                    return
                }
                loading.setText(
                    `${this.language}: ${error instanceof Error ? error.message : String(error)}`
                )
                loading.addClass('mn-error-message')
                showSource(loading, this.source, null)
            })
    }

    override onunload(): void {
        this.live.delete(this)
        this.free()
    }

    /** Removes a text tab's text panel (the drawing goes with its result). */
    private clearText(): void {
        this.textView?.remove()
        this.textView = null
    }

    /** Stops and frees the score (the plugin unloads, or Obsidian dropped the block). */
    free(): void {
        this.gone = true
        this.dropResult()
        this.loading?.remove()
        this.loading = null
        this.clearText()
    }

    /** Frees the drawing, without stopping a worker that still loads alphaTab (#165). */
    private dropResult(): void {
        const { result, links, drawn } = this
        this.links = new TabLinks()
        this.result = null
        this.drawn = false
        this.colors = null
        try {
            if (!result) return
            // The controls the plugin put in its bar lead back to the plugin too.
            for (const own of result.el.querySelectorAll?.('[class^="mp-"]') ?? []) own.remove()
            dropTab(result, drawn)
        } finally {
            links.cut()
        }
    }

    /** The document the block is in (a popout's, for a note in a popout window). */
    get document(): Document {
        return this.containerEl.ownerDocument
    }

    /** The theme changed: the drawing takes its colors, and what plays goes on (#165). */
    recolor(): void {
        const result = this.result
        if (!result || !this.drawn || this.gone || !result.el.isConnected) return
        this.colors = recolorTab(result, colorsOf(result.el), this.colors)
    }
}

/** What the notation blocks need from the plugin. */
export type NotationHost = Pick<Plugin, 'registerMarkdownCodeBlockProcessor'> & {
    app: {
        /** `containerEl`: in the main window (`recolorTabs`); absent in some tests. */
        workspace: Pick<Workspace, 'getLeavesOfType'> & Partial<Pick<Workspace, 'containerEl'>>
        /** Finds a block's note, whose path a rename changes; absent in some tests. */
        vault?: NoteFiles
    }
}

/** A right-click on a drawn block (#51): the block, its language, its note, where it is in it. */
export interface BlockMenuRequest {
    el: HTMLElement
    language: BlockLanguage
    sourcePath: string
    /** The block's lines in the note, read when asked; null when Obsidian can't tell. */
    section: () => MarkdownSectionInformation | null
}

/** Called on `contextmenu` of each block the library draws. */
export type BlockMenu = (event: MouseEvent, block: BlockMenuRequest) => void

/** What an empty block in a note draws from: the note's properties, their names, its instrument. */
export type NoteContext = Pick<RenderOptions, 'properties' | 'propertyNames' | 'instrument'>

/** Where each block language stands: rendered by us, turned off, or handled by another plugin. */
export type NotationStatus = 'on' | 'off' | 'taken'

/**
 * A rendered block, removed when Obsidian re-renders or closes the note. Known while loaded, so a
 * layout change redraws it in place wherever it shows (reading view, live preview, embeds, canvas).
 */
class NotationChild extends MarkdownRenderChild {
    private result: RenderResult | null = null
    /** What it drew from the note's properties last time, to skip redraws that change nothing. */
    private drawnFrom: string | null = null
    /** The window it was drawn in: a block moved before it was loaded is drawn again there. */
    private drawnIn: Window | null = null

    constructor(
        readonly el: HTMLElement,
        private readonly draw: (sourcePath: string) => RenderResult,
        private readonly live: Set<NotationChild>,
        /** The note it's in (follows renames), and whether it draws from the note's properties. */
        public sourcePath: string,
        readonly fromProperties: boolean,
        /** The block those properties make, for the current note; null without one. */
        private readonly propertiesKey: (sourcePath: string) => string | null
    ) {
        super(el)
        this.redraw()
    }

    override onload(): void {
        this.live.add(this)
        // Taps on its bar never switch the note to editing (#175).
        keepReadingViewOnTaps(this.el, (target, type, listener) =>
            this.registerDomEvent(target, type, listener)
        )
        // Moved to another window: Obsidian draws a note's blocks before it moves them into a
        // popout. Drawn again there, so its playback goes through that window's player.
        this.register(this.el.onWindowMigrated(() => this.redraw()))
        // Obsidian can draw a block, move it to a popout and only then load it: no migration
        // event fires for that move, so compare windows here.
        if ((this.el.ownerDocument?.defaultView ?? null) !== this.drawnIn) this.redraw()
    }

    override onunload(): void {
        this.live.delete(this)
        this.free()
    }

    /** Stops its playback and removes the drawing. */
    free(): void {
        this.result?.destroy()
        this.result = null
    }

    redraw(): void {
        this.result?.destroy()
        this.drawnFrom = this.fromProperties ? this.propertiesKey(this.sourcePath) : null
        this.result = this.draw(this.sourcePath)
        this.drawnIn = this.el.ownerDocument?.defaultView ?? null
    }

    /** Redraw after the note changed, only when its properties make a different block. */
    refresh(): void {
        if (this.propertiesKey(this.sourcePath) !== this.drawnFrom) this.redraw()
    }
}

/**
 * Whether a code block language already has a processor, from Obsidian's registry (not part of
 * the public API: null when it can't be read).
 */
export function processorExists(language: string): boolean | null {
    const registry: unknown = Reflect.get(MarkdownPreviewRenderer, 'codeBlockPostProcessors')
    if (typeof registry !== 'object' || registry === null) return null
    return Object.prototype.hasOwnProperty.call(registry, language)
}

/**
 * Registers the notation code block processors (chord, chords, keyboard, fretboard), drawn by the
 * music notation library.
 *
 * A language another plugin already handles is left alone, checked before registering: Obsidian
 * adds a generic post-processor before it refuses a duplicate, and that one is never removed, so a
 * refused registration must happen at most once (and never when the registry can be read).
 * A language turned off after registration renders as plain code until the plugin reloads
 * (Obsidian can't unregister a processor), which frees it for another plugin.
 */
export class NotationBlocks {
    private readonly registered = new Map<BlockLanguage, DrawBlock>()
    private readonly taken = new Set<BlockLanguage>()
    private readonly live = new Set<NotationChild>()
    private readonly liveTabs = new Set<TabChild>()
    /** The block that wrote its view (Keep this view): the new block there takes the focus. */
    private readonly keepFocus = new KeepFocus()
    /**
     * The popout windows waiting for a theme change to reach them (`recolorTabs`), each with the
     * function that stops its wait. A window leaves it when the wait ends.
     */
    private readonly themeWatch = new Map<Document, () => void>()

    constructor(
        private readonly plugin: NotationHost,
        private readonly toggles: () => NotationToggles,
        private readonly layout: () => RenderDefaults = () => ({}),
        private readonly exists: (language: string) => boolean | null = processorExists,
        private readonly render: typeof renderBlock = renderBlock,
        private readonly note: (sourcePath: string) => NoteContext | null = () => null,
        /** Playback on diagrams (#31): its options, or false when it's off. */
        private readonly play: (sourcePath?: string) => PlayOptions | false = () => false,
        /** Tabs and scores; null leaves those languages alone. */
        private readonly tabs: TabHost | null = null,
        /**
         * The source of an empty block that Music Practice makes from the note's properties (an
         * arpeggio, #56; a strumming pattern, #58); null leaves the block to the library's properties.
         */
        private readonly own: (sourcePath: string, language: string) => string | null = () => null,
        /**
         * The library's `play.timedBar` hook for a note's blocks (#88: Save BPM in the play bars of
         * a learning note); null for notes that get none.
         */
        private readonly timedBar: (sourcePath: string) => PlayOptions['timedBar'] | null = () =>
            null,
        /** The menu of a right-click on a drawn block (#51: save as image); null for none. */
        private readonly menu: BlockMenu | null = null
    ) {}

    /** Register every language turned on, not registered yet and not taken. */
    sync(): void {
        for (const language of BLOCK_LANGUAGES) {
            if (!this.toggles()[language]) continue
            if (language === 'tab' || language === 'score') {
                this.syncTab(language)
                continue
            }
            if (this.registered.has(language) || this.taken.has(language)) continue
            if (this.exists(language) === true) {
                this.taken.add(language)
                continue
            }
            try {
                const process: DrawBlock = (source, el, ctx) => {
                    if (!this.toggles()[language]) {
                        asCode(el, language, source)
                        return
                    }
                    // An empty block draws from the note's properties, read at each draw.
                    const empty = !source.trim()
                    const draw = (path: string) => {
                        const own = empty ? this.own(path, language) : null
                        return this.render(language, own ?? source, el, {
                            ...this.layout(),
                            ...(empty && own === null ? this.note(path) : null),
                            voicings: lookupGuitarVoicing,
                            ...playOf(this.play(path), this.timedBar(path)),
                            ...this.exerciseTabs(path)
                        })
                    }
                    const key = (path: string) => {
                        const own = this.own(path, language)
                        if (own !== null) return own
                        const note = this.note(path)
                        const properties = note?.properties
                        if (!properties || typeof properties !== 'object') return null
                        return blockFromProperties(language, properties, {
                            ...(note.propertyNames ? { names: note.propertyNames } : {}),
                            ...(note.instrument ? { instrument: note.instrument } : {})
                        })
                    }
                    const child = new NotationChild(el, draw, this.live, ctx.sourcePath, empty, key)
                    const menu = this.menu
                    if (menu) {
                        child.registerDomEvent(el, 'contextmenu', (event) =>
                            menu(event, {
                                el,
                                language,
                                sourcePath: child.sourcePath,
                                section: () => ctx.getSectionInfo(el)
                            })
                        )
                    }
                    addBlock(ctx, child, language, source, this.plugin.app.vault)
                }
                this.plugin.registerMarkdownCodeBlockProcessor(language, process)
                this.registered.set(language, process)
            } catch {
                // Registry unreadable and another plugin was first: never try this one again.
                this.taken.add(language)
            }
        }
        // The blocks that Obsidian does not draw again itself (#165).
        drawLeftBlocks((language) => this.registered.get(language as BlockLanguage))
    }

    /**
     * The `tab` render option (#70): a fretboard's `exercise:` tab drawn by alphaTab under the
     * diagram, as a tab block is (in the holder's window, once it's on the page), freed with the
     * diagram or when the plugin unloads. None without a tab host: the alphaTex shows as text.
     */
    exerciseTabs(sourcePath: string): Pick<RenderOptions, 'tab'> {
        const tabs = this.tabs
        if (!tabs) return {}
        return {
            tab: (source, holder) => {
                const child = new TabChild(holder, 'tab', source, tabs, sourcePath, this.liveTabs)
                child.load()
                return () => child.unload()
            }
        }
    }

    /** Registers a tab language (alphaTab draws it), unless another plugin has it. */
    private syncTab(language: TabLanguage): void {
        const tabs = this.tabs
        if (!tabs || this.registered.has(language) || this.taken.has(language)) return
        if (this.exists(language) === true) {
            this.taken.add(language)
            return
        }
        try {
            const process: DrawBlock = (source, el, ctx) => {
                if (!this.toggles()[language]) {
                    asCode(el, language, source)
                    return
                }
                // Its path is read when asked: a rename changes it, and the block stays drawn.
                const note = noteAt(ctx.sourcePath, this.plugin.app.vault)
                // Where the block is in its note: Obsidian's section, else the editor's (a block
                // in a callout in live preview has no section).
                const section = () =>
                    ctx.getSectionInfo(el) ?? tabs.editorSection?.(el, note.path) ?? null
                const request: ConvertRequest = {
                    el,
                    language,
                    source,
                    get sourcePath() {
                        return note.path
                    },
                    section
                }
                // Actions that change the note, only in a note (a canvas card's text isn't one).
                const inNote = /\.md$/i.test(ctx.sourcePath)
                const { convert, keepView, keepLoop, checkKeepLoop } = tabs
                // The block's place, read when asked (Keep this view's focus): its note, its
                // section's line, its pane or embed, its text.
                const place = (): BlockPlace | null => {
                    const at = section()
                    return at
                        ? {
                              sourcePath: note.path,
                              line: at.lineStart,
                              source,
                              holder: blockHolder(el)
                          }
                        : null
                }
                const keep =
                    keepView && inNote
                        ? (staves: Staves) => {
                              this.keepFocus.ask(place(), withStaves(source, staves), el)
                              keepView(request, staves)
                          }
                        : null
                // Keep on the loop's chip: the note is written later, and true tells the block
                // that the new one says "Loop kept" (never a promise: the old block would say it).
                // Without the block's section no new block can be told apart: false, the block
                // that asked says it.
                const loop =
                    keepLoop && inNote
                        ? (value: string): boolean => {
                              const at = place()
                              this.keepFocus.ask(at, withSetting(source, 'loop', value), el, 'loop')
                              keepLoop(request, value)
                              return at !== null
                          }
                        : null
                // The note redraws the block after the write: the new one gets the focus back,
                // and holds it a moment (Obsidian can still move it, or its editor take it).
                const drawn = inNote
                    ? (result: TabResult) =>
                          void this.keepFocus.settle(
                              place(),
                              el.ownerDocument,
                              (kind) => keptFocus(result, kind),
                              (kind) => kind !== 'loop' || result.sayLoopKept(),
                              { block: el, again: (kind) => focusAgain(result, kind) }
                          )
                    : null
                // A plain-text tab draws as tablature, converted in memory at each draw (#84);
                // one the library can't read, or a blank stave (a template), stays text.
                let child: TabChild
                if (isTextTab(source)) {
                    const tex = textTabSource(source)
                    if (tex === null) {
                        asCode(el, language, source)
                        return
                    }
                    const edit = convert && inNote ? () => convert(request) : null
                    child = new TabChild(
                        el,
                        language,
                        tex,
                        tabs,
                        ctx.sourcePath,
                        this.liveTabs,
                        {
                            text: source,
                            edit
                        },
                        keep,
                        drawn,
                        loop
                    )
                } else {
                    child = new TabChild(
                        el,
                        language,
                        source,
                        tabs,
                        ctx.sourcePath,
                        this.liveTabs,
                        null,
                        keep,
                        drawn,
                        loop
                    )
                }
                // Keep's check, before the click reaches the chip: when the block can't be
                // written, the click stops here (a notice says why), so Keep stays and the
                // block says nothing.
                if (loop && checkKeepLoop) {
                    child.registerDomEvent(
                        el,
                        'click',
                        (event) => {
                            if (!isKeepLoop(event.target) || checkKeepLoop(request)) return
                            event.stopPropagation()
                            event.preventDefault()
                        },
                        { capture: true }
                    )
                }
                addBlock(ctx, child, language, source, this.plugin.app.vault)
            }
            this.plugin.registerMarkdownCodeBlockProcessor(language, process)
            this.registered.set(language, process)
        } catch {
            this.taken.add(language)
        }
    }

    status(language: BlockLanguage): NotationStatus {
        if (this.taken.has(language)) return 'taken'
        return this.toggles()[language] && this.registered.has(language) ? 'on' : 'off'
    }

    /** Redraw the blocks that draw from a note's properties, after the note changed. */
    redrawNote(path: string): void {
        for (const child of this.current()) {
            if (child.fromProperties && child.sourcePath === path) child.refresh()
        }
    }

    /** A note was renamed or moved: its blocks follow it. */
    renamed(oldPath: string, newPath: string): void {
        for (const child of this.live) if (child.sourcePath === oldPath) child.sourcePath = newPath
    }

    /** The blocks still on screen; those Obsidian dropped without unloading are forgotten. */
    private current(): NotationChild[] {
        for (const child of [...this.live])
            if (child.el.isConnected === false) this.live.delete(child)
        return [...this.live]
    }

    /** Redraw every block on screen with the current layout settings, wherever it shows. */
    redrawLayout(): void {
        for (const child of this.current()) child.redraw()
    }

    /**
     * Draw every tab and score on screen again: their sounds changed (the sound pack came or
     * went, or Settings → Playback → Sound changed, #100). What plays stops.
     */
    redrawTabs(): void {
        for (const child of [...this.liveTabs]) child.redraw()
    }

    /**
     * The theme or a CSS snippet changed (`css-change`): every tab on screen takes the new text
     * color (alphaTab keeps the colors it drew with, #165), without stopping what plays.
     */
    recolorTabs(): void {
        const tabs = [...this.liveTabs]
        for (const child of tabs) child.recolor()
        // A popout window takes the theme after the event (see `onNextStyleChange`): its tabs
        // are read again once its styles change. The main window has it at the event: its tabs
        // are right, and a wait there would only end at some later, unrelated change. A wait
        // ends when its popout closes, so that window's document is not kept.
        this.stopThemeWatch()
        const main = this.plugin.app.workspace.containerEl?.ownerDocument
        for (const doc of new Set(tabs.map((child) => child.document))) {
            if (doc === main) continue
            const stop = onNextStyleChange(
                doc,
                () => {
                    for (const child of [...this.liveTabs])
                        if (child.document === doc) child.recolor()
                },
                () => this.themeWatch.delete(doc)
            )
            this.themeWatch.set(doc, stop)
        }
    }

    /** Stops waiting for the theme to reach the windows. */
    private stopThemeWatch(): void {
        for (const stop of [...this.themeWatch.values()]) stop()
        this.themeWatch.clear()
    }

    /**
     * The plugin unloads: stop and free every drawing still on screen (Obsidian keeps blocks
     * rendered by a disabled plugin, with their players and loops), and take it out of what
     * Obsidian keeps: a block left there kept this whole plugin in memory (#165).
     */
    unload(): void {
        this.stopThemeWatch()
        leaveBlocks([...this.liveTabs, ...this.live])
        this.liveTabs.clear()
        this.live.clear()
        this.keepFocus.clear()
    }

    /** Redraw open notes in reading view, after a block was turned on or off. */
    refreshOpenNotes(): void {
        for (const leaf of this.plugin.app.workspace.getLeavesOfType('markdown')) {
            if (leaf.view instanceof MarkdownView) leaf.view.previewMode.rerender(true)
        }
    }
}

/** The `play` render option, when playback is on, with the note's timed-bar hook when it has one. */
const playOf = (
    play: PlayOptions | false,
    timedBar: PlayOptions['timedBar'] | null = null
): { play?: PlayOptions } => (play ? { play: timedBar ? { ...play, timedBar } : play } : {})
