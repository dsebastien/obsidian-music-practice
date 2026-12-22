import { Component, MarkdownRenderChild } from 'obsidian'
import type { MarkdownPostProcessorContext, TFile, Vault } from 'obsidian'

/** What a block is drawn from. */
export interface BlockSource {
    language: string
    source: string
    /** The note's file, whose path follows a rename, also while the plugin is off. */
    note: Pick<TFile, 'path'>
}

/** Where the note of a block is found. */
export type NoteFiles = Pick<Vault, 'getFileByPath'>

/** The note at `path`, whose path follows a rename; the path alone when the vault has none. */
export const noteAt = (path: string, files?: NoteFiles): BlockSource['note'] =>
    files?.getFileByPath(path) ?? { path }

/** The holder each block was given to Obsidian in, and what the block is drawn from. */
const held = new WeakMap<MarkdownRenderChild, { holder: MarkdownRenderChild } & BlockSource>()

/** A block the turned off plugin left empty where Obsidian does not draw it again. */
type LeftBlock = { holder: WeakRef<MarkdownRenderChild> } & BlockSource

/**
 * Where those blocks wait: on the window, as the plugin that comes back is another copy of this
 * module. Plain data and weak references, nothing of the plugin that was turned off.
 */
const LEFT = Symbol.for('music-practice.left-blocks')
type LeftStore = { [LEFT]?: Set<LeftBlock> }
const store = (): LeftStore => window as LeftStore

/** What a block drawn again gets, as Obsidian gives it in a callout of live preview: no section. */
class LeftContext implements MarkdownPostProcessorContext {
    docId = ''
    frontmatter = null
    constructor(
        readonly holder: MarkdownRenderChild,
        readonly note: BlockSource['note']
    ) {}
    get sourcePath(): string {
        return this.note.path
    }
    addChild(child: MarkdownRenderChild): void {
        this.holder.addChild(child)
    }
    getSectionInfo(): null {
        return null
    }
}

/**
 * Gives a drawn block to Obsidian inside a plain holder. Obsidian keeps what it gets as a child of
 * its own component (an embed, the open editor) after the plugin is turned off, and has no public
 * call to take it back from there: a block given directly kept the whole turned off plugin in
 * memory through it (#165). The holder is Obsidian's own class and knows nothing of the plugin, so
 * the block can leave it (`removeBlock`) and only an empty holder stays behind.
 */
export function addBlock(
    ctx: Pick<MarkdownPostProcessorContext, 'addChild' | 'sourcePath'>,
    block: MarkdownRenderChild,
    language: string,
    source: string,
    files?: NoteFiles
): void {
    const again = ctx instanceof LeftContext ? ctx.holder : null
    const note = noteAt(ctx.sourcePath, files)
    const holder = again ?? new MarkdownRenderChild(block.containerEl)
    holder.addChild(block)
    held.set(block, { holder, language, source, note })
    if (!again) ctx.addChild(holder)
}

/** Unloads (frees) a block and takes it out of what Obsidian keeps. */
export function removeBlock(block: MarkdownRenderChild): void {
    const holder = held.get(block)?.holder
    if (holder) holder.removeChild(block)
    // A block with no holder (a fretboard's exercise tab) belongs to the plugin alone.
    else block.unload()
}

/**
 * Whether a block is where Obsidian keeps a drawing whatever is registered since (measured in
 * 1.16.2): a callout of live preview, or a note's text shown in another place (an embed in live
 * preview, a canvas card, a hover preview). Every other block is drawn again by Obsidian: a plain
 * block of live preview, and all of reading view, whose embeds are in new elements then (the old
 * one is out of its embed, so it does not count here when the plugin is back).
 */
const isKept = (el: HTMLElement): boolean => !!el.closest?.('.cm-callout, .markdown-embed')

/**
 * The plugin unloads: its blocks are removed, and the ones Obsidian does not draw again (`isKept`)
 * are noted for `drawLeftBlocks`.
 * A block that throws stops nothing: the others leave too, the rest of the unload runs, and the
 * console gets the error once.
 */
export function leaveBlocks(blocks: Iterable<MarkdownRenderChild>): void {
    for (const watch of [...watches.values()]) watch.stop()
    const errors: unknown[] = []
    for (const block of [...blocks]) {
        const what = held.get(block)
        try {
            removeBlock(block)
        } catch (error: unknown) {
            errors.push(error)
        }
        if (!what || !isKept(block.containerEl)) continue
        const { holder, ...source } = what
        ;(store()[LEFT] ??= new Set()).add({ holder: new WeakRef(holder), ...source })
    }
    report(errors, 'Blocks that did not unload')
}

/** The console gets the errors of several blocks once, as an error nobody caught. */
function report(errors: unknown[], message: string): void {
    if (errors.length)
        window.reportError(errors.length === 1 ? errors[0] : new AggregateError(errors, message))
}

/**
 * Obsidian starts with a note open and draws it before the plugin's languages are registered (they
 * wait for the layout, see `NotationBlocks.sync`): their blocks show as code. Notes them for
 * `drawLeftBlocks`, which draws the ones Obsidian does not draw again itself (`isKept`). `el` and
 * `ctx` are what a Markdown post-processor gets.
 */
export function noteCodeBlocks(
    el: HTMLElement,
    ctx: Pick<MarkdownPostProcessorContext, 'addChild' | 'sourcePath'>,
    languages: readonly string[],
    files?: NoteFiles
): void {
    for (const code of el.querySelectorAll('pre > code')) {
        const language = languages.find((name) => code.classList.contains(`language-${name}`))
        const pre = code.parentElement
        if (!language || !pre) continue
        const holder = new MarkdownRenderChild(pre)
        ctx.addChild(holder)
        ;(store()[LEFT] ??= new Set()).add({
            holder: new WeakRef(holder),
            language,
            source: (code.textContent ?? '').replace(/\n$/, ''),
            note: noteAt(ctx.sourcePath, files)
        })
    }
}

/** Whether Obsidian still shows what this holder is in (it unloads it with its callout). */
function isLoaded(holder: Component): boolean {
    let loaded = false
    const probe = new Component()
    probe.onload = () => void (loaded = true)
    holder.addChild(probe)
    holder.removeChild(probe)
    return loaded
}

/** Draws a block in `el`, as the code block processor of its language. */
export type DrawBlock = (
    source: string,
    el: HTMLElement,
    ctx: MarkdownPostProcessorContext
) => void | Promise<unknown>

/** The processor of a language, undefined when this plugin has none. */
export type ProcessorOf = (language: string) => DrawBlock | undefined

/**
 * Waits until a hidden block shows (its note is in reading view, its tab is behind another one,
 * its callout is folded or scrolled away): alphaTab draws nothing in a width of 0. An embed that
 * reading view replaced can stay loaded off the page: never shown, never drawn. A child of the
 * block's holder, so that the wait ends when Obsidian drops the block.
 */
class ShownWatch extends Component {
    private observer: ResizeObserver | null = null

    constructor(
        private readonly holder: MarkdownRenderChild,
        private readonly left: LeftBlock,
        private readonly shown: () => void
    ) {
        super()
    }

    override onload(): void {
        const el = this.holder.containerEl
        const win = el.ownerDocument.defaultView ?? window
        this.observer = new win.ResizeObserver(() => {
            if (!el.offsetWidth) return
            this.stop()
            this.shown()
        })
        this.observer.observe(el)
        watches.set(this.left, this)
    }

    override onunload(): void {
        this.observer?.disconnect()
        watches.delete(this.left)
    }

    stop(): void {
        this.holder.removeChild(this)
    }
}

/** The blocks waited for, by this load of the plugin (`leaveBlocks` ends them). */
const watches = new Map<LeftBlock, ShownWatch>()

/**
 * The plugin is back on: draws again the blocks it left where Obsidian does not (`isKept`), in the
 * element and the holder Obsidian still has. It keeps such a drawing as long as the text stays the
 * same, whatever is registered since, and no public call redraws it (#165). A block whose language
 * this plugin does not have (turned off, or another caller's) waits, and so does a hidden one,
 * until it shows. A block that throws stops neither the others nor the plugin's load, and the
 * console gets the error once.
 */
export function drawLeftBlocks(processorOf: ProcessorOf): void {
    const errors: unknown[] = []
    for (const left of [...(store()[LEFT] ?? [])]) {
        try {
            drawLeft(left, processorOf)
        } catch (error: unknown) {
            errors.push(error)
        }
    }
    report(errors, 'Blocks that did not draw')
}

function drawLeft(left: LeftBlock, processorOf: ProcessorOf): void {
    const holder = left.holder.deref()
    if (!holder || !isLoaded(holder) || !isKept(holder.containerEl)) {
        store()[LEFT]?.delete(left)
        return
    }
    const draw = processorOf(left.language)
    if (!draw || watches.has(left)) return
    const el = holder.containerEl
    if (el.offsetWidth === 0) {
        holder.addChild(new ShownWatch(holder, left, () => drawLeft(left, processorOf)))
        return
    }
    // Before the draw: a block that throws is tried once. Noted still, it would throw again at each
    // sync, and one that threw late, already in its holder, would be drawn there a second time.
    store()[LEFT]?.delete(left)
    // Shown as code (`noteCodeBlocks`): a block's own element takes its place, as Obsidian does.
    if (el.tagName === 'PRE') {
        holder.containerEl = createDiv({ cls: `block-language-${left.language}` })
        el.replaceWith(holder.containerEl)
    }
    // Empty, unless the block threw when it was freed.
    else el.empty()
    void draw(left.source, holder.containerEl, new LeftContext(holder, left.note))
}
