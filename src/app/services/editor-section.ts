import { EditorView } from '@codemirror/view'
import type { App } from 'obsidian'
import { ownEditorOf } from './text-tab.service'
import type { Section } from './text-tab.service'

/**
 * Where a block drawn in live preview is in its note when Obsidian gives no section for it
 * (`getSectionInfo` is null for a block in a callout there): the editor of its pane tells the line
 * of the widget it is drawn in (CodeMirror's `posAtDOM`), and the block's section is the quote
 * (the callout) around that line, as reading view gives it.
 */

/** What is read of CodeMirror's editor view. */
export interface EditorViewLike {
    contentDOM: HTMLElement
    posAtDOM: (node: Node) => number
    state: { doc: { toString: () => string; lineAt: (pos: number) => { number: number } } }
}

/** A section, with the note's text it was read from. */
export type SectionText = Section & { text: string }

/** Whether a line is a quote's (a callout's): `>` after its indentation. */
const quoted = (line: string | undefined): boolean => line !== undefined && /^\s*>/.test(line)

/**
 * The lines of the quote (a callout) that holds `line` (0-based), from its first line to its last;
 * the line alone when it is no quote's.
 */
export function quoteSection(lines: string[], line: number): Section {
    let lineStart = line
    let lineEnd = line
    if (!quoted(lines[line])) return { lineStart, lineEnd }
    while (lineStart > 0 && quoted(lines[lineStart - 1])) lineStart--
    while (lineEnd < lines.length - 1 && quoted(lines[lineEnd + 1])) lineEnd++
    return { lineStart, lineEnd }
}

/**
 * The section of the block drawn in `el`, from the editor of the pane it is in, when that pane
 * shows `sourcePath` in editing view and the block is in its text (not in an embed of a note in
 * it); null otherwise, or when the editor can't tell.
 */
export function editorSection(
    app: App,
    el: HTMLElement,
    sourcePath: string,
    viewOf: (root: HTMLElement) => EditorViewLike | null = (root) => EditorView.findFromDOM(root)
): SectionText | null {
    if (!ownEditorOf(app, sourcePath, el)) return null
    // The editor's root, unless an embed comes first (its note isn't this one's text).
    const root = el.closest<HTMLElement>('.cm-editor, .markdown-embed')
    if (!root?.classList.contains('cm-editor')) return null
    const view = viewOf(root)
    if (!view?.contentDOM.contains(el)) return null
    let pos: number
    try {
        pos = view.posAtDOM(el)
    } catch {
        return null
    }
    const text = view.state.doc.toString()
    const line = view.state.doc.lineAt(pos).number - 1
    return { ...quoteSection(text.split('\n'), line), text }
}
