import { Component, MarkdownRenderChild } from 'obsidian'
import type { MarkdownPostProcessorContext } from 'obsidian'

/** What a block is drawn from. */
export interface BlockSource {
    language: string
    source: string
    sourcePath: string
}

/** The holder each block was given to Obsidian in, and what the block is drawn from. */
const held = new WeakMap<MarkdownRenderChild, { holder: MarkdownRenderChild } & BlockSource>()

/** A block the turned off plugin left empty in a callout, to draw again when it is back on. */
type LeftBlock = { holder: WeakRef<MarkdownRenderChild> } & BlockSource

/**
 * Where those blocks wait: on the window, as the plugin that comes back is another copy of this
 * module. Plain data and weak references, nothing of the plugin that was turned off.
 */
const LEFT = Symbol.for('music-practice.left-blocks')
type LeftStore = { [LEFT]?: LeftBlock[] }
const store = (): LeftStore => window as LeftStore

/** What a block drawn again gets, as Obsidian gives it in a callout of live preview: no section. */
class LeftContext implements MarkdownPostProcessorContext {
    docId = ''
    frontmatter = null
    constructor(
        readonly holder: MarkdownRenderChild,
        public sourcePath: string
    ) {}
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
    source: string
): void {
    const again = ctx instanceof LeftContext ? ctx.holder : null
    const holder = again ?? new MarkdownRenderChild(block.containerEl)
    holder.addChild(block)
    held.set(block, { holder, language, source, sourcePath: ctx.sourcePath })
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
 * Whether a block is in a callout of live preview, and not in a note embedded there (Obsidian
 * draws that one again itself).
 */
const inEditorCallout = (el: HTMLElement): boolean =>
    el.closest?.('.cm-callout, .markdown-embed')?.classList.contains('cm-callout') ?? false

/**
 * The plugin unloads: its blocks are removed, and the ones in a callout in live preview are noted
 * for `drawLeftBlocks`. Obsidian draws every other block again when the plugin comes back.
 * A block that throws stops nothing: the others leave too, the rest of the unload runs, and the
 * console gets the error once.
 */
export function leaveBlocks(blocks: Iterable<MarkdownRenderChild>): void {
    const errors: unknown[] = []
    for (const block of [...blocks]) {
        const what = held.get(block)
        try {
            removeBlock(block)
        } catch (error: unknown) {
            errors.push(error)
        }
        if (!what || !inEditorCallout(block.containerEl)) continue
        const { holder, ...source } = what
        ;(store()[LEFT] ??= []).push({ holder: new WeakRef(holder), ...source })
    }
    if (errors.length)
        window.reportError(
            errors.length === 1
                ? errors[0]
                : new AggregateError(errors, 'Blocks that did not unload')
        )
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

/**
 * The plugin is back on: draws again the blocks it left in the callouts of live preview, in the
 * element and the holder Obsidian still has. Its editor keeps a callout's drawing as long as the
 * callout's text stays the same, whatever is registered since, and no public call redraws it
 * (#165). `processorOf` gives the processor of a language, undefined when this plugin has none
 * (turned off, or another caller's): the block waits.
 */
export function drawLeftBlocks(processorOf: (language: string) => DrawBlock | undefined): void {
    const waiting = store()[LEFT] ?? []
    const later: LeftBlock[] = []
    for (const left of waiting) {
        const draw = processorOf(left.language)
        const holder = left.holder.deref()
        if (!holder || !isLoaded(holder)) continue
        if (!draw) {
            later.push(left)
            continue
        }
        void draw(left.source, holder.containerEl, new LeftContext(holder, left.sourcePath))
    }
    if (later.length) store()[LEFT] = later
    else delete store()[LEFT]
}
