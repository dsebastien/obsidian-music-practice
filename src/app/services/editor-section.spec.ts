import { describe, expect, it } from 'bun:test'
import { MarkdownView } from 'obsidian'
import type { App } from 'obsidian'
import { editorSection, quoteSection } from './editor-section'
import type { EditorViewLike } from './editor-section'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

const NOTE = [
    '# Song',
    '',
    '> [!note] A riff',
    '> ```tab',
    '> :4 0.6',
    '> ```',
    '>',
    '> More text.',
    '',
    '> A quote',
    'Text.'
]

describe('quoteSection', () => {
    it('is the quote (callout) around the line: from its first line to its last', () => {
        expect(quoteSection(NOTE, 2)).toEqual({ lineStart: 2, lineEnd: 7 })
        // From its last line too (a widget can give its end).
        expect(quoteSection(NOTE, 7)).toEqual({ lineStart: 2, lineEnd: 7 })
        expect(quoteSection(NOTE, 9)).toEqual({ lineStart: 9, lineEnd: 9 })
    })

    it('a callout in a list item (indented) is one too', () => {
        const lines = [
            '- Item',
            '    > [!tip]',
            '    > ```tab',
            '    > :4 0.6',
            '    > ```',
            '- Next'
        ]
        expect(quoteSection(lines, 1)).toEqual({ lineStart: 1, lineEnd: 4 })
    })

    it('a callout on the first lines of the note, and one on its last lines', () => {
        const lines = ['> [!note]', '> ```tab', '> :4 0.6', '> ```']
        expect(quoteSection(lines, 2)).toEqual({ lineStart: 0, lineEnd: 3 })
        expect(quoteSection(lines, 1)).toEqual({ lineStart: 0, lineEnd: 3 })
        expect(quoteSection(['Text.', ...lines], 2)).toEqual({ lineStart: 1, lineEnd: 4 })
    })

    it('is the line alone when it is no quote', () => {
        expect(quoteSection(NOTE, 0)).toEqual({ lineStart: 0, lineEnd: 0 })
        expect(quoteSection(NOTE, 10)).toEqual({ lineStart: 10, lineEnd: 10 })
    })
})

describe('editorSection: where a block drawn in live preview is, from the editor', () => {
    /** An editor showing NOTE, whose widget at `line` holds the block. */
    function setup({
        mode = 'source',
        path = 'Song.md',
        inEmbed = false,
        inContent = true,
        line = 2,
        throws = false
    }: {
        mode?: 'source' | 'preview'
        path?: string
        inEmbed?: boolean
        inContent?: boolean
        line?: number
        throws?: boolean
    } = {}) {
        const root = { classList: { contains: (c: string) => c === 'cm-editor' } }
        const embed = { classList: { contains: (c: string) => c === 'markdown-embed' } }
        // The first of the selectors that holds the block (an embed in the editor comes first).
        const el = fake<HTMLElement>({
            closest: (selectors: string) =>
                inEmbed && selectors.split(',').some((s) => s.trim() === '.markdown-embed')
                    ? embed
                    : root
        })
        const view = Object.assign(Object.create(MarkdownView.prototype) as MarkdownView, {
            file: { path },
            getMode: () => mode,
            containerEl: { contains: (n: unknown) => n === el },
            editor: {}
        })
        const app = fake<App>({
            workspace: { getLeavesOfType: () => [{ view }] }
        })
        const text = NOTE.join('\n')
        const starts = NOTE.map((_, n) => NOTE.slice(0, n).join('\n').length + (n ? 1 : 0))
        const cm: EditorViewLike = {
            contentDOM: fake<HTMLElement>({ contains: (n: unknown) => inContent && n === el }),
            posAtDOM: () => {
                if (throws) throw new RangeError('not in the editor')
                return starts[line]! + 3
            },
            state: fake<EditorViewLike['state']>({
                doc: {
                    toString: () => text,
                    lineAt: (pos: number) => ({
                        number: starts.findLastIndex((start) => start <= pos) + 1
                    })
                }
            })
        }
        const asked: unknown[] = []
        const viewOf = (r: HTMLElement) => {
            asked.push(r)
            return r === fake<HTMLElement>(root) ? cm : null
        }
        return { app, el, viewOf, text, asked }
    }

    it('gives the lines of the callout the block is in, with the note text', () => {
        const { app, el, viewOf, text } = setup()
        expect(editorSection(app, el, 'Song.md', viewOf)).toEqual({
            lineStart: 2,
            lineEnd: 7,
            text
        })
    })

    it('the line of the widget the block is drawn in (CodeMirror counts lines from 1)', () => {
        // A plain quote, two lines below the callout: its own line, not the next one.
        const { app, el, viewOf, text } = setup({ line: 9 })
        expect(editorSection(app, el, 'Song.md', viewOf)).toEqual({
            lineStart: 9,
            lineEnd: 9,
            text
        })
    })

    it('nothing in reading view, for another note, or in an embed', () => {
        for (const options of [
            { mode: 'preview' as const },
            { path: 'Other.md' },
            { inEmbed: true }
        ]) {
            const { app, el, viewOf } = setup(options)
            expect(editorSection(app, el, 'Song.md', viewOf)).toBeNull()
        }
    })

    it("nothing when the editor can't tell (not in its text, or no position)", () => {
        for (const options of [{ inContent: false }, { throws: true }]) {
            const { app, el, viewOf } = setup(options)
            expect(editorSection(app, el, 'Song.md', viewOf)).toBeNull()
        }
    })
})
