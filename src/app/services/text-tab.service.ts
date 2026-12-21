import { t } from '../i18n/i18n'
import { MarkdownView, Notice, TFile } from 'obsidian'
import type { App, Editor, MarkdownSectionInformation } from 'obsidian'
import { openingFence } from '../domain/block-placement'
import {
    TAB_LANGUAGES,
    splitSettings,
    textTabOf,
    withSetting,
    withStaves
} from './notation.service'
import type { ConvertRequest, TabLanguage } from './notation.service'
import type { Staves } from '@dsebastien/music-notation/tab'

/**
 * Converting a plain-text tab block into a playable one (#60): the block's text becomes the
 * library's alphaTex, with the text tab kept in a comment at its end, so nothing is lost.
 */

/** A fenced code block of a note, by line (0-based, fences included). */
export interface CodeBlock {
    /** The info string's first word, lowercased (`tab`, `score`). */
    language: string
    open: number
    close: number
    /**
     * What each body line starts with: the opening line's text before the fence, list markers
     * turned into spaces (callout markers, list indentation, tabs).
     */
    prefix: string
    /** The lines between the fences, without their prefix. */
    body: string[]
}

/** Lines `from` to `to` (excluded) replaced by `lines`. */
export interface LineChange {
    from: number
    to: number
    lines: string[]
}

/** Where a block was drawn from (Obsidian's section), when it can tell. */
export type Section = Pick<MarkdownSectionInformation, 'lineStart' | 'lineEnd'>

/** Columns a tab moves to the next multiple of (CommonMark's tab stop). */
const TAB_STOP = 4

const nextColumn = (column: number, c: string): number =>
    c === '\t' ? column + TAB_STOP - (column % TAB_STOP) : column + 1

/**
 * What a block's inner lines start with, from its opening line's text before the fence: quote and
 * callout markers kept, list markers (`- `, `1. `) turned into spaces of the same width, tabs kept,
 * so new lines stay in the list item or callout.
 */
export const continuationPrefix = (leading: string): string => leading.replace(/[^\s>]/g, ' ')

/**
 * An inner line without the block's prefix: its `>` markers, and its indentation up to the
 * prefix's column (a tab counts to the next tab stop). Nothing else (a `* ` or `- ` at the start
 * of the text is the block's own text). A line that has less stops where it differs.
 */
export function withoutPrefix(line: string, prefix: string): string {
    let at = 0
    let column = 0
    let target = 0
    const indent = () => {
        while (at < line.length && (line[at] === ' ' || line[at] === '\t') && column < target)
            column = nextColumn(column, line[at++]!)
    }
    for (const c of prefix) {
        if (c === '>') {
            indent()
            if (line[at] !== '>') break
            at++
            column++
            target = column
        } else {
            target = nextColumn(target, c)
            indent()
        }
    }
    return line.slice(at)
}

/** Whether a line (its prefix removed) closes a block opened with `fence`. */
const closesFence = (line: string, fence: string): boolean => {
    const m = /^\s*([`~]{3,})\s*$/.exec(line)
    return !!m && m[1]!.length >= fence.length && [...m[1]!].every((c) => c === fence[0])
}

/**
 * The note's fenced code blocks, in one pass over its lines (the convert command checks the
 * note on every keystroke); a fence never closed isn't a block. Properties are skipped.
 */
export function codeBlocks(lines: string[]): CodeBlock[] {
    let i = 0
    if (lines[0]?.trim() === '---') {
        const close = lines.findIndex((l, n) => n > 0 && /^(---|\.\.\.)\s*$/.test(l))
        if (close > 0) i = close + 1
    }
    const blocks: CodeBlock[] = []
    let open: (Omit<CodeBlock, 'close'> & { fence: string }) | null = null
    for (; i < lines.length; i++) {
        const line = lines[i]!
        if (open) {
            const inner = withoutPrefix(line, open.prefix)
            if (!closesFence(inner, open.fence)) {
                open.body.push(inner)
                continue
            }
            const { fence: _fence, ...block } = open
            blocks.push({ ...block, close: i })
            open = null
            continue
        }
        const fence = openingFence(line)
        if (!fence) continue
        const at = line.indexOf(fence)
        const info = line.slice(at + fence.length).trim()
        open = {
            language: (info.split(/\s/)[0] ?? '').toLowerCase(),
            open: i,
            prefix: continuationPrefix(line.slice(0, at)),
            body: [],
            fence
        }
    }
    return blocks
}

/** The code block whose fences or body hold `line`; null when it's in none. */
export const blockAt = (lines: string[], line: number): CodeBlock | null =>
    codeBlocks(lines).find((b) => line >= b.open && line <= b.close) ?? null

/** Lines compared without the spaces around them, and without blank lines at the end. */
const comparable = (lines: string[]): string =>
    lines
        .join('\n')
        .trimEnd()
        .split('\n')
        .map((l) => l.trim())
        .join('\n')

/**
 * The `language` block of a note whose text is `source`: the one in `section` (where Obsidian
 * drew it), else the only one in the note; null when there's none, several and no section, or
 * several in the section (two copies in one callout, or in a callout and one inside it: nothing
 * tells which one was drawn, so none is written).
 */
export function findBlock(
    lines: string[],
    language: string,
    source: string,
    section: Section | null
): CodeBlock | null {
    const wanted = comparable(source.split('\n'))
    const same = codeBlocks(lines).filter(
        (b) => b.language === language && comparable(b.body) === wanted
    )
    const inSection = section
        ? same.filter((b) => b.close >= section.lineStart && b.open <= section.lineEnd)
        : []
    if (inSection.length > 1) return null
    return inSection[0] ?? (same.length === 1 ? same[0]! : null)
}

/** A block's new text, each line with the block's prefix (callouts, lists). */
export const replaceBody = (block: CodeBlock, text: string): LineChange => ({
    from: block.open + 1,
    to: block.close,
    lines: text.split('\n').map((l) => block.prefix + l)
})

/**
 * A change of the `language` block drawn from `source` (found as `findBlock` finds it): its body
 * becomes `change(body)`, each line with the block's prefix; null when the block isn't there.
 */
export const editBlock =
    (language: string, source: string, section: Section | null, change: (body: string) => string) =>
    (lines: string[]): LineChange | null => {
        const block = findBlock(lines, language, source, section)
        return block ? replaceBody(block, change(block.body.join('\n'))) : null
    }

/**
 * The editor of the pane `el` is in, when that pane shows the note in editing view; null in
 * reading view, or for a block in an embed of the note in another note (or none).
 */
export function ownEditorOf(app: App, sourcePath: string, el: HTMLElement): Editor | null {
    const view = app.workspace
        .getLeavesOfType('markdown')
        .map((leaf) => leaf.view)
        .find(
            (view): view is MarkdownView =>
                view instanceof MarkdownView &&
                view.file?.path === sourcePath &&
                view.containerEl.contains(el)
        )
    return view && view.getMode() === 'source' ? view.editor : null
}

/**
 * A note's text: the editor showing it in editing view (the one `el` is in first), so Ctrl+Z
 * (Cmd+Z) undoes the change, else its file; null when it isn't a note.
 */
export function noteTextOf(app: App, sourcePath: string, el?: HTMLElement): NoteText | null {
    const views = app.workspace
        .getLeavesOfType('markdown')
        .map((leaf) => leaf.view)
        .filter((view): view is MarkdownView => view instanceof MarkdownView)
        .filter((view) => view.file?.path === sourcePath && view.getMode() === 'source')
    const view = views.find((v) => el && v.containerEl.contains(el)) ?? views[0]
    if (view) return editorText(view.editor)
    const file = app.vault.getAbstractFileByPath(sourcePath)
    return file instanceof TFile ? fileText(app, file) : null
}

export function applyChange(lines: string[], change: LineChange): string[] {
    return [...lines.slice(0, change.from), ...change.lines, ...lines.slice(change.to)]
}

/**
 * A text tab block's new text: its settings lines, the library's alphaTex, then the text tab in a
 * comment (a block comment, or line comments when the tab holds one); null when the library can't
 * read the tab.
 */
export function convertedTab(source: string): string | null {
    const { settings, rest } = splitSettings(source)
    const tex = textTabOf(rest)
    if (tex === null) return null
    const original = rest.trimEnd()
    const comment =
        original.includes('*/') || original.includes('/*')
            ? `// Converted from this text tab:\n${original
                  .split('\n')
                  .map((l) => `// ${l}`)
                  .join('\n')}`
            : `/* Converted from this text tab:\n${original}\n*/`
    return [...settings, `${tex}\n\n${comment}`].join('\n')
}

export const isTabLanguage = (language: string): language is TabLanguage =>
    (TAB_LANGUAGES as readonly string[]).includes(language)

/** A text tab block the library reads, in a tab or score block. */
export const convertible = (block: CodeBlock): block is CodeBlock & { language: TabLanguage } =>
    isTabLanguage(block.language) && convertedTab(block.body.join('\n')) !== null

/** A note's text to change: `edit` gets its lines and returns the change, or null to leave it. */
export interface NoteText {
    edit(change: (lines: string[]) => LineChange | null): Promise<boolean>
}

/** The note in an editor: one transaction, so Ctrl+Z (Cmd+Z) undoes it. */
export const editorText = (editor: Editor): NoteText => ({
    edit: (change) => {
        const made = change(editor.getValue().split('\n'))
        if (!made) return Promise.resolve(false)
        const last = made.to - 1
        editor.transaction({
            changes: [
                made.from <= last
                    ? {
                          from: { line: made.from, ch: 0 },
                          to: { line: last, ch: editor.getLine(last).length },
                          text: made.lines.join('\n')
                      }
                    : { from: { line: made.from, ch: 0 }, text: `${made.lines.join('\n')}\n` }
            ]
        })
        return Promise.resolve(true)
    }
})

/**
 * The note's file, when no editor shows it (reading view, embeds): read and written at once,
 * with the note's own line endings (CRLF too).
 */
export const fileText = (app: App, file: TFile): NoteText => ({
    edit: async (change) => {
        let made = false
        await app.vault.process(file, (data) => {
            const eol = data.includes('\r\n') ? '\r\n' : '\n'
            const lines = data.split(/\r?\n/)
            const result = change(lines)
            if (!result) return data
            made = true
            return applyChange(lines, result).join(eol)
        })
        return made
    }
})

/**
 * Converts a text tab block in its note and offers Undo in the notice. The editor showing the
 * note does the change when it's in editing view (so Ctrl+Z undoes it too), else the file.
 */
export class TextTabConverter {
    constructor(
        private readonly app: App,
        /** A notice with an Undo button (replaced in tests). */
        private readonly noticeWithUndo: (
            message: string,
            undo: () => Promise<void>
        ) => void = undoNotice,
        /** A plain notice (replaced in tests). */
        private readonly notify: (message: string) => void = (message) => void new Notice(message)
    ) {}

    /** The note's text: its editor in editing view (the one the block is in first), else its file. */
    private textOf(sourcePath: string, el?: HTMLElement): NoteText | null {
        return noteTextOf(this.app, sourcePath, el)
    }

    /** The Convert button under a text tab block. */
    async convertBlock(request: ConvertRequest): Promise<void> {
        const text = this.textOf(request.sourcePath, request.el)
        if (!text) return
        const section = request.section()
        await this.run(text, request.sourcePath, (lines) =>
            findBlock(lines, request.language, request.source, section)
        )
    }

    /**
     * Keep this view (#83): writes `staves:` at the top of the block, through its editor in
     * editing view (one transaction: Ctrl+Z undoes it), else its file.
     */
    async keepView(request: ConvertRequest, staves: Staves): Promise<void> {
        const text = this.textOf(request.sourcePath, request.el)
        if (!text) return
        const section = request.section()
        try {
            const changed = await text.edit((lines) => {
                const block = findBlock(lines, request.language, request.source, section)
                return block ? replaceBody(block, withStaves(block.body.join('\n'), staves)) : null
            })
            if (!changed) this.notify(t('texttab.error.blockNotFound'))
        } catch (error: unknown) {
            this.notify(
                t('texttab.error.keepView', {
                    message: error instanceof Error ? error.message : String(error)
                })
            )
        }
    }

    /**
     * Keep's check, before the click reaches the loop's chip: whether the block is there to write
     * in, in the text the write reads: the editor of its pane in editing view, else the note's text
     * Obsidian drew its section from (none: true, the write finds out). False, with the notice
     * that says why, when it isn't there, or when the note isn't in the vault.
     */
    checkKeepLoop(request: ConvertRequest): boolean {
        const editor = ownEditorOf(this.app, request.sourcePath, request.el)
        if (
            !editor &&
            !(this.app.vault.getAbstractFileByPath(request.sourcePath) instanceof TFile)
        ) {
            this.notify(t('texttab.error.keepLoopNoNote'))
            return false
        }
        const section = request.section()
        const text = editor ? editor.getValue() : section?.text
        if (text === undefined) return true
        if (findBlock(text.split(/\r?\n/), request.language, request.source, section)) return true
        this.notify(t('texttab.error.blockNotFound'))
        return false
    }

    /**
     * Keep on the loop's chip (music-notation 0.31.0): writes `loop: <value>` in the block
     * (`withSetting`), through the editor of the pane it is in when that pane is in editing view
     * (one transaction: Ctrl+Z undoes it), else through its file, with Undo in the notice. Undo
     * finds the block at the line it opens on, with the text written: when the note changed so
     * that it isn't there, it says so and changes nothing. A note not in the vault (renamed or
     * deleted since the draw), or a block not found, is said in a notice.
     */
    async keepLoop(request: ConvertRequest, value: string): Promise<void> {
        const editor = ownEditorOf(this.app, request.sourcePath, request.el)
        const file = this.app.vault.getAbstractFileByPath(request.sourcePath)
        const text = editor
            ? editorText(editor)
            : file instanceof TFile
              ? fileText(this.app, file)
              : null
        if (!text) {
            this.notify(t('texttab.error.keepLoopNoNote'))
            return
        }
        const section = request.section()
        const made: { before?: string; after?: string; open?: number } = {}
        try {
            const changed = await text.edit((lines) => {
                const block = findBlock(lines, request.language, request.source, section)
                if (!block) return null
                made.open = block.open
                made.before = block.body.join('\n')
                made.after = withSetting(made.before, 'loop', value)
                return replaceBody(block, made.after)
            })
            if (!changed) {
                this.notify(t('texttab.error.blockNotFound'))
                return
            }
        } catch (error: unknown) {
            this.notify(
                t('texttab.error.keepLoop', {
                    message: error instanceof Error ? error.message : String(error)
                })
            )
            return
        }
        if (editor) return
        const { before, after, open } = made
        if (before === undefined || after === undefined || open === undefined) return
        this.noticeWithUndo(t('texttab.notice.loopKept', { value }), async () => {
            const text = this.textOf(request.sourcePath)
            const undone = text
                ? await undoConversion(text, request.language, after, before, open).catch(
                      () => false
                  )
                : false
            this.notify(undone ? t('texttab.notice.blockBack') : t('texttab.error.undoBlock'))
        })
    }

    /** Edit this text tab as alphaTex: the block at the cursor. */
    async convertAt(editor: Editor, sourcePath: string): Promise<void> {
        const line = editor.getCursor().line
        await this.run(editorText(editor), sourcePath, (lines) => blockAt(lines, line))
    }

    private async run(
        text: NoteText,
        sourcePath: string,
        find: (lines: string[]) => CodeBlock | null
    ): Promise<void> {
        // Set by the edit, once the block is found and converted.
        const found: { done?: { language: string; source: string; converted: string } } = {}
        try {
            const changed = await text.edit((lines) => {
                const block = find(lines)
                if (!block || !isTabLanguage(block.language)) return null
                const source = block.body.join('\n')
                const converted = convertedTab(source)
                if (converted === null) return null
                found.done = { language: block.language, source, converted }
                return replaceBody(block, converted)
            })
            if (!changed || !found.done) {
                this.notify(t('texttab.error.tabNotFound'))
                return
            }
        } catch (error: unknown) {
            this.notify(
                t('texttab.error.convert', {
                    message: error instanceof Error ? error.message : String(error)
                })
            )
            return
        }
        const { language, source, converted } = found.done
        this.noticeWithUndo(t('texttab.notice.converted'), () =>
            this.undo(sourcePath, language, converted, source)
        )
    }

    /** Puts the text tab back, when the converted block is still as it was written. */
    private async undo(
        sourcePath: string,
        language: string,
        converted: string,
        source: string
    ): Promise<void> {
        const text = this.textOf(sourcePath)
        const undone = text
            ? await undoConversion(text, language, converted, source).catch(() => false)
            : false
        this.notify(undone ? t('texttab.notice.undone') : t('texttab.error.undo'))
    }
}

/** A notice with an Undo button, for ten seconds. */
function undoNotice(message: string, undo: () => Promise<void>): void {
    const fragment = createFragment((f) => {
        f.createSpan({ text: `${message} ` })
        const button = f.createEl('button', { text: t('texttab.undo'), cls: 'mp-notice-undo' })
        button.addEventListener('click', () => {
            notice.hide()
            void undo()
        })
    })
    const notice = new Notice(fragment, 10_000)
}

/**
 * Gives a block the text it had (a converted block its text tab, a kept loop the line it had);
 * false when the block changed or is gone. With `open`, the block is the one that opens on that
 * line, with the text `converted`, and no other (Keep: two copies of a riff can have that text);
 * without it, the only block of the note with that text.
 */
export const undoConversion = (
    text: NoteText,
    language: string,
    converted: string,
    source: string,
    open?: number
): Promise<boolean> =>
    text.edit((lines) => {
        const block =
            open === undefined
                ? findBlock(lines, language, converted, null)
                : blockOpenAt(lines, language, converted, open)
        return block ? replaceBody(block, source) : null
    })

/** The `language` block that opens on line `open` with the text `source`; null when there's none. */
export const blockOpenAt = (
    lines: string[],
    language: string,
    source: string,
    open: number
): CodeBlock | null => {
    const block = codeBlocks(lines).find((b) => b.open === open)
    return block?.language === language && comparable(block.body) === comparable(source.split('\n'))
        ? block
        : null
}
