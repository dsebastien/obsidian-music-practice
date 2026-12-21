import { describe, expect, it } from 'bun:test'
import { MarkdownView, TFile } from 'obsidian'
import type { App, Editor, EditorChange, EditorTransaction } from 'obsidian'
import {
    TextTabConverter,
    applyChange,
    blockAt,
    codeBlocks,
    convertedTab,
    convertible,
    editBlock,
    editorText,
    fileText,
    findBlock,
    replaceBody,
    undoConversion
} from './text-tab.service'
import type { NoteText } from './text-tab.service'
import { parseTabSource } from '@dsebastien/music-notation/tab'
import { isTextTab, withStaves } from './notation.service'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

const TAB = 'e|-----0---|\nB|---1-----|\nG|-2-------|\nD|---------|\nA|---------|\nE|---------|'

/** A note's text in memory. */
const memory = (text: string) => {
    let lines = text.split('\n')
    const note: NoteText = {
        edit: (change) => {
            const made = change(lines)
            if (made) lines = applyChange(lines, made)
            return Promise.resolve(made !== null)
        }
    }
    return { note, text: () => lines.join('\n') }
}

describe('codeBlocks', () => {
    it('finds fenced blocks after the properties, by language', () => {
        const lines = [
            '---',
            'a: 1',
            '---',
            '```tab',
            TAB,
            '```',
            'text',
            '~~~ score x',
            ':4 C4',
            '~~~'
        ]
        const blocks = codeBlocks(lines.join('\n').split('\n'))
        expect(blocks.map((b) => [b.language, b.open, b.close])).toEqual([
            ['tab', 3, 10],
            ['score', 12, 14]
        ])
        expect(blocks[0]!.body.join('\n')).toBe(TAB)
    })

    it('reads blocks in callouts and lists without their prefix', () => {
        const lines = [
            '> [!note]',
            '> ```tab',
            '> e|---0---|',
            '> ```',
            '- item',
            '  ```tab',
            '  B|--1--|',
            '  ```'
        ]
        const [callout, list] = codeBlocks(lines)
        expect(callout).toMatchObject({ prefix: '> ', body: ['e|---0---|'] })
        expect(list).toMatchObject({ prefix: '  ', body: ['B|--1--|'] })
    })

    it("keeps a legend line's list marker: only the block's own prefix is removed", () => {
        const legend = [...TAB.split('\n'), '* PM = palm mute', '- let ring', '> 1. x']
        for (const [open, prefix] of [
            ['```tab', ''],
            ['> ```tab', '> '],
            ['- ```tab', '  ']
        ] as const) {
            const lines = [open, ...legend.map((l) => prefix + l), `${prefix}\`\`\``]
            const block = codeBlocks(lines)[0]!
            expect([open, block.body]).toEqual([open, legend])
            expect(findBlock(lines, 'tab', legend.join('\n'), null)?.open).toBe(0)
            const converted = convertedTab(block.body.join('\n'))!
            expect(converted).toContain('* PM = palm mute\n- let ring\n> 1. x')
        }
    })

    it('writes lines back inside the list item or callout the fence is in', () => {
        for (const [open, prefix] of [
            ['- ```tab', '  '],
            ['1. ```tab', '   '],
            ['> - ```tab', '>   '],
            ['\t- ```tab', '\t  ']
        ] as const) {
            const lines = [
                open,
                ...TAB.split('\n').map((l) => prefix + l),
                `${prefix}\`\`\``,
                'after'
            ]
            const block = codeBlocks(lines)[0]!
            expect([open, block.prefix, block.body.join('\n')]).toEqual([open, prefix, TAB])
            const out = applyChange(lines, replaceBody(block, convertedTab(TAB)!))
            expect(out.slice(1, -2).every((l) => l.startsWith(prefix))).toBe(true)
            expect(out.slice(-2)).toEqual([`${prefix}\`\`\``, 'after'])
            // The converted block is still one block, closed where it was.
            expect(codeBlocks(out).map((b) => [b.open, b.close])).toEqual([[0, out.length - 2]])
        }
    })

    it('reads a tab-indented list item with space-indented lines', () => {
        const lines = ['\t- ```tab', '      e|---0---|', '      ```']
        expect(codeBlocks(lines)[0]).toMatchObject({ prefix: '\t  ', body: ['e|---0---|'] })
    })

    it('reads the note in one pass, however many blocks it has', () => {
        const lines = Array.from({ length: 300 }, (_, n) => ['```tab', `e|--${n}--|`, '```']).flat()
        let reads = 0
        const counted = new Proxy(lines, {
            get: (target, key, receiver): unknown => {
                if (typeof key === 'string' && /^\d+$/.test(key)) reads++
                return Reflect.get(target, key, receiver) as unknown
            }
        })
        expect(codeBlocks(counted)).toHaveLength(300)
        expect(reads).toBeLessThanOrEqual(2 * lines.length)
    })

    it('skips a fence never closed, and tells which block holds a line', () => {
        expect(codeBlocks(['```tab', 'e|---|'])).toEqual([])
        const lines = ['x', '```tab', TAB, '```', 'y'].join('\n').split('\n')
        expect(blockAt(lines, 0)).toBeNull()
        expect(blockAt(lines, 1)?.language).toBe('tab')
        expect(blockAt(lines, 8)?.language).toBe('tab')
        expect(blockAt(lines, 9)).toBeNull()
    })
})

describe('findBlock', () => {
    const lines = ['```tab', TAB, '```', '', '```tab', TAB, '```'].join('\n').split('\n')

    it('picks the block of the section Obsidian drew it from', () => {
        expect(findBlock(lines, 'tab', TAB, { lineStart: 9, lineEnd: 16 })?.open).toBe(9)
        expect(findBlock(lines, 'tab', TAB, { lineStart: 0, lineEnd: 7 })?.open).toBe(0)
    })

    it('without a section, takes the only matching block', () => {
        expect(findBlock(lines, 'tab', TAB, null)).toBeNull()
        expect(findBlock(lines.slice(0, 8), 'tab', TAB, null)?.open).toBe(0)
        expect(findBlock(lines, 'score', TAB, null)).toBeNull()
        expect(findBlock(lines, 'tab', 'e|---|', { lineStart: 0, lineEnd: 7 })).toBeNull()
    })

    it('finds none when the section holds two blocks with that text: never a write in the wrong one', () => {
        // Two copies in one callout, and the same tab in an outer and an inner callout: one
        // section each time, and nothing tells which copy was drawn where.
        const twins = [
            '> [!note]',
            '> ```tab',
            '> :4 0.6',
            '> ```',
            '>',
            '> ```tab',
            '> :4 0.6',
            '> ```'
        ]
        const nested = [
            '> ```tab',
            '> :4 0.6',
            '> ```',
            '> > [!tip]',
            '> > ```tab',
            '> > :4 0.6',
            '> > ```'
        ]
        expect(findBlock(twins, 'tab', ':4 0.6', { lineStart: 0, lineEnd: 7 })).toBeNull()
        expect(findBlock(nested, 'tab', ':4 0.6', { lineStart: 0, lineEnd: 6 })).toBeNull()
        // One copy in the section, the other outside it: the one in the section.
        const apart = [...twins.slice(0, 4), '', ...twins.slice(5)]
        expect(findBlock(apart, 'tab', ':4 0.6', { lineStart: 0, lineEnd: 3 })?.open).toBe(1)
        expect(findBlock(apart, 'tab', ':4 0.6', { lineStart: 5, lineEnd: 7 })?.open).toBe(5)
    })
})

describe('convertedTab', () => {
    it('gives the alphaTex, then the text tab in a comment, and is no text tab anymore', () => {
        const converted = convertedTab(TAB)!
        // The rhythm comes from the spacing (music-notation 0.9): quarter, quarter, half.
        expect(converted.startsWith(':4 2.3 1.2 :2 0.1')).toBe(true)
        expect(converted).toContain(`/* Converted from this text tab:\n${TAB}\n*/`)
        expect(isTextTab(converted)).toBe(false)
    })

    it('uses line comments when the tab holds a block comment', () => {
        const converted = convertedTab(`/* intro */\n${TAB}`)!
        expect(converted).toContain('// /* intro */\n// e|-----0---|')
        expect(isTextTab(converted)).toBe(false)
    })

    it("keeps the block's settings lines above the alphaTex", () => {
        const source = `staves: both\n// from the book\ntracks: 1\n\n${TAB}`
        const converted = convertedTab(source)!
        expect(converted.startsWith('staves: both\n// from the book\ntracks: 1\n:4 ')).toBe(true)
        expect(converted).toContain(`/* Converted from this text tab:\n${TAB}\n*/`)
        const read = parseTabSource('tab', converted)
        expect([read.staves, read.tracks, read.tex.startsWith(':4 ')]).toEqual(['both', [1], true])
        expect(convertedTab(`file: [[Song.gp]]\n${TAB}`)!.split('\n')[0]).toBe('file: [[Song.gp]]')
    })

    it("refuses what the library can't read", () => {
        expect(convertedTab('e|--------|\nB|--------|\nG|--------|')).toBeNull()
        expect(convertible(codeBlocks(['```js', TAB, '```'])[0]!)).toBe(false)
        expect(convertible(codeBlocks(['```score', TAB, '```'])[0]!)).toBe(true)
    })

    it('keeps a callout prefix on every new line', () => {
        const lines = ['> ```tab', ...TAB.split('\n').map((l) => `> ${l}`), '> ```']
        const block = codeBlocks(lines)[0]!
        const out = applyChange(lines, replaceBody(block, convertedTab(TAB)!))
        expect(out.every((l) => l.startsWith('>'))).toBe(true)
        expect(out.at(-1)).toBe('> ```')
    })
})

describe('Undo a conversion', () => {
    it('puts the text tab back while the converted block is unchanged', async () => {
        const converted = convertedTab(TAB)!
        const { note, text } = memory(['# Song', '```tab', converted, '```'].join('\n'))
        expect(await undoConversion(note, 'tab', converted, TAB)).toBe(true)
        expect(text()).toBe(['# Song', '```tab', TAB, '```'].join('\n'))
        expect(await undoConversion(note, 'tab', converted, TAB)).toBe(false)
    })
})

describe('A note changed through its file', () => {
    /** A vault holding one note's text. */
    const vaultOf = (text: string) => {
        const state = { text }
        const app = fake<App>({
            vault: {
                process: (_file: TFile, fn: (data: string) => string) => {
                    state.text = fn(state.text)
                    return Promise.resolve(state.text)
                }
            }
        })
        return { note: fileText(app, fake<TFile>({})), state }
    }

    it('converts and undoes a text tab in a CRLF note, keeping its line endings', async () => {
        const original = ['# Song', '```tab', TAB, '```', 'end'].join('\n').replaceAll('\n', '\r\n')
        const { note, state } = vaultOf(original)
        const converted = convertedTab(TAB)!
        const made = await note.edit((lines) => {
            const block = findBlock(lines, 'tab', TAB, null)
            return block ? replaceBody(block, converted) : null
        })
        expect(made).toBe(true)
        expect(state.text.replaceAll('\r\n', '')).not.toContain('\n')
        expect(state.text).toContain(converted.replaceAll('\n', '\r\n'))
        expect(await undoConversion(note, 'tab', converted, TAB)).toBe(true)
        expect(state.text).toBe(original)
    })
})

describe('Edit this text tab as alphaTex', () => {
    /** An editor recording its transactions. */
    function fakeEditor(text: string, line: number) {
        const changes: EditorChange[] = []
        const editor = fake<Editor>({
            getValue: () => text,
            getLine: (n: number) => text.split('\n')[n] ?? '',
            getCursor: () => ({ line, ch: 0 }),
            transaction: (tx: EditorTransaction) => changes.push(...(tx.changes ?? []))
        })
        return { editor, changes }
    }

    it('replaces the block body at the cursor in one transaction (Ctrl+Z undoes it)', async () => {
        const { editor, changes } = fakeEditor(
            ['# Song', '```tab', TAB, '```', 'end'].join('\n'),
            3
        )
        const notices: string[] = []
        const converter = new TextTabConverter(fake({}), (message) => notices.push(message))
        await converter.convertAt(editor, 'Song.md')
        expect(notices).toEqual([
            'Converted the tab. The text tab stays in a comment at the end of the block.'
        ])
        expect(changes).toEqual([
            {
                from: { line: 2, ch: 0 },
                to: { line: 7, ch: 'E|---------|'.length },
                text: convertedTab(TAB)!
            }
        ])
    })

    it('leaves a block that is no text tab alone', async () => {
        const { editor, changes } = fakeEditor(['```tab', ':4 0.6', '```'].join('\n'), 1)
        const notices: string[] = []
        const converter = new TextTabConverter(fake({}), (message) => notices.push(message))
        await converter.convertAt(editor, 'Song.md')
        expect(changes).toEqual([])
        expect(notices).toEqual([])
    })

    it('edits the note in an editor through one change', async () => {
        const { editor, changes } = fakeEditor(['a', 'b', 'c'].join('\n'), 0)
        await editorText(editor).edit(() => ({ from: 1, to: 2, lines: ['x', 'y'] }))
        await editorText(editor).edit(() => ({ from: 1, to: 1, lines: ['z'] }))
        expect(changes).toEqual([
            { from: { line: 1, ch: 0 }, to: { line: 1, ch: 1 }, text: 'x\ny' },
            { from: { line: 1, ch: 0 }, text: 'z\n' }
        ])
    })
})

describe('Keep this view (#83)', () => {
    it('writes staves: at the top of the block, or changes the one there', () => {
        expect(withStaves(':4 0.6', 'score')).toBe('staves: score\n:4 0.6')
        expect(withStaves(TAB, 'both')).toBe(`staves: both\n${TAB}`)
        expect(withStaves('// riff\ntracks: 1\nStaves: tab\n\n:4 0.6', 'both')).toBe(
            '// riff\ntracks: 1\nstaves: both\n\n:4 0.6'
        )
        // A staves: line after the music isn't a setting.
        expect(withStaves(':4 0.6\nstaves: tab', 'score')).toBe(
            'staves: score\n:4 0.6\nstaves: tab'
        )
        // The text tab stays a text tab the library reads.
        expect(isTextTab(withStaves(TAB, 'score'))).toBe(true)
        expect(parseTabSource('tab', withStaves(':4 0.6', 'both')).staves).toBe('both')
    })

    it("changes the block through its note's editor, in one transaction", async () => {
        const text = ['# Song', '> ```score', '> :4 C4 E4', '> ```', '```tab', ':4 0.6', '```']
        const changes: EditorChange[] = []
        const editor = fake<Editor>({
            getValue: () => text.join('\n'),
            getLine: (n: number) => text[n] ?? '',
            transaction: (tx: EditorTransaction) => changes.push(...(tx.changes ?? []))
        })
        const view = Object.assign(Object.create(MarkdownView.prototype) as MarkdownView, {
            file: { path: 'Song.md' },
            getMode: () => 'source',
            containerEl: { contains: () => true },
            editor
        })
        const app = fake<App>({ workspace: { getLeavesOfType: () => [{ view }] } })
        const converter = new TextTabConverter(app, () => {})
        const request = (language: 'tab' | 'score', source: string) => ({
            el: fake<HTMLElement>({}),
            language,
            source,
            sourcePath: 'Song.md',
            section: () => null
        })
        await converter.keepView(request('score', ':4 C4 E4'), 'both')
        await converter.keepView(request('tab', ':4 0.6'), 'score')
        expect(changes).toEqual([
            {
                from: { line: 2, ch: 0 },
                to: { line: 2, ch: 10 },
                text: '> staves: both\n> :4 C4 E4'
            },
            { from: { line: 5, ch: 0 }, to: { line: 5, ch: 6 }, text: 'staves: score\n:4 0.6' }
        ])
    })
})

describe('editBlock (#75: a section written into a playalong block)', () => {
    const note = [
        '# Song',
        '```playalong',
        'file: [[a.mp3]]',
        '0:00 Intro',
        '```',
        '> ```playalong',
        '> file: [[b.mp3]]',
        '> ```'
    ]
    it('changes the body of the block drawn from that source, with its prefix', () => {
        const change = editBlock(
            'playalong',
            'file: [[b.mp3]]\n',
            null,
            (body) => `${body}\n0:12 Verse`
        )
        expect(applyChange(note, change(note)!)).toEqual([
            ...note.slice(0, 6),
            '> file: [[b.mp3]]',
            '> 0:12 Verse',
            '> ```'
        ])
    })
    it('finds nothing when the block changed meanwhile', () => {
        const change = editBlock('playalong', 'file: [[c.mp3]]', null, (body) => body)
        expect(change(note)).toBeNull()
    })
})

describe('Keep writes the loop: line into the block (music-notation 0.31.0)', () => {
    const NOTE = [
        '# Song',
        '```tab',
        ':4 0.6',
        '```',
        '> ```score',
        '> loop: 1 // slow',
        '> :4 C4',
        '> ```'
    ]

    /** A pane on Song.md: its mode, the block elements it holds, its editor's transactions. */
    function paneOf(mode: 'source' | 'preview', holds: unknown[]) {
        const changes: EditorChange[] = []
        const editor = fake<Editor>({
            getValue: () => NOTE.join('\n'),
            getLine: (n: number) => NOTE[n] ?? '',
            transaction: (tx: EditorTransaction) => changes.push(...(tx.changes ?? []))
        })
        const view = Object.assign(Object.create(MarkdownView.prototype) as MarkdownView, {
            file: { path: 'Song.md' },
            getMode: () => mode,
            containerEl: { contains: (n: unknown) => holds.includes(n) },
            editor
        })
        return { view, changes }
    }

    /** An app with these panes, and Song.md in the vault. */
    function appOf(...panes: { view: MarkdownView }[]) {
        const state = { text: NOTE.join('\n') }
        const file: unknown = Object.create(TFile.prototype)
        const app = fake<App>({
            workspace: { getLeavesOfType: () => panes.map(({ view }) => ({ view })) },
            vault: {
                getAbstractFileByPath: (path: string) => (path === 'Song.md' ? file : null),
                process: (_file: TFile, fn: (data: string) => string) => {
                    state.text = fn(state.text)
                    return Promise.resolve(state.text)
                }
            }
        })
        return { app, state }
    }

    const request = (el: unknown, language: 'tab' | 'score', source: string) => ({
        el: fake<HTMLElement>(el),
        language,
        source,
        sourcePath: 'Song.md',
        section: () => null
    })

    it('in editing view, through the editor of the pane the block is in (Ctrl+Z undoes it)', async () => {
        const el = {}
        const other = paneOf('source', [])
        const own = paneOf('source', [el])
        const { app, state } = appOf(other, own)
        const notices: string[] = []
        const converter = new TextTabConverter(app, (message) => notices.push(message))
        await converter.keepLoop(request(el, 'tab', ':4 0.6'), '5-8')
        expect(own.changes).toEqual([
            { from: { line: 2, ch: 0 }, to: { line: 2, ch: 6 }, text: 'loop: 5-8\n:4 0.6' }
        ])
        expect(other.changes).toEqual([])
        expect(state.text).toBe(NOTE.join('\n'))
        expect(notices).toEqual([])
    })

    it('changes the loop: line there, its comment and the callout kept', async () => {
        const el = {}
        const own = paneOf('source', [el])
        const converter = new TextTabConverter(appOf(own).app, () => {})
        await converter.keepLoop(request(el, 'score', 'loop: 1 // slow\n:4 C4'), 'Chorus (2)')
        expect(own.changes).toEqual([
            {
                from: { line: 5, ch: 0 },
                to: { line: 6, ch: 7 },
                text: '> loop: Chorus (2) // slow\n> :4 C4'
            }
        ])
    })

    it('in reading view, through the file, with Undo in the notice', async () => {
        const el = {}
        // The note is open in editing view in another pane: the block's own pane decides.
        const editing = paneOf('source', [])
        const reading = paneOf('preview', [el])
        const { app, state } = appOf(editing, reading)
        const undos: (() => Promise<void>)[] = []
        const notices: string[] = []
        const converter = new TextTabConverter(app, (message, undo) => {
            notices.push(message)
            undos.push(undo)
        })
        await converter.keepLoop(request(el, 'tab', ':4 0.6'), '5-8')
        expect(state.text).toBe(
            ['# Song', '```tab', 'loop: 5-8', ':4 0.6', '```', ...NOTE.slice(4)].join('\n')
        )
        expect([editing.changes, reading.changes]).toEqual([[], []])
        expect(notices).toEqual(['Loop kept in the note: loop: 5-8'])
    })

    it('Undo puts the block back as it was, while it still has the loop written', async () => {
        const el = {}
        const { app, state } = appOf(paneOf('preview', [el]))
        const undos: (() => Promise<void>)[] = []
        const converter = new TextTabConverter(app, (_message, undo) => undos.push(undo))
        await converter.keepLoop(request(el, 'score', 'loop: 1 // slow\n:4 C4'), '5-8')
        expect(state.text).toContain('> loop: 5-8 // slow\n> :4 C4')
        await undos[0]!()
        expect(state.text).toBe(NOTE.join('\n'))
        // Not once the block changed after the write: the change stays.
        await converter.keepLoop(request(el, 'score', 'loop: 1 // slow\n:4 C4'), '7')
        state.text = state.text.replace('loop: 7', 'loop: 8')
        await undos[1]!()
        expect(state.text).toContain('> loop: 8 // slow')
    })

    it('in an embed (no pane on its note), through the file', async () => {
        const { app, state } = appOf()
        const converter = new TextTabConverter(app, () => {})
        await converter.keepLoop(request({}, 'score', 'loop: 1 // slow\n:4 C4'), '3')
        expect(state.text).toContain('> loop: 3 // slow\n> :4 C4')
    })

    it('leaves the note alone when the block is gone (no Undo offered), and says so', async () => {
        const { app, state } = appOf()
        const notices: string[] = []
        const said: string[] = []
        const converter = new TextTabConverter(
            app,
            (message) => notices.push(message),
            (message) => said.push(message)
        )
        await converter.keepLoop(request({}, 'tab', ':4 9.9'), '5')
        expect(state.text).toBe(NOTE.join('\n'))
        expect(notices).toEqual([])
        expect(said).toEqual([
            "Couldn't find this block in the note: it may have changed. Try again."
        ])
    })

    it("says it can't write when the note isn't in the vault (renamed, deleted)", async () => {
        const { app, state } = appOf()
        const notices: string[] = []
        const said: string[] = []
        const converter = new TextTabConverter(
            app,
            (message) => notices.push(message),
            (message) => said.push(message)
        )
        await converter.keepLoop({ ...request({}, 'tab', ':4 0.6'), sourcePath: 'Gone.md' }, '5-8')
        expect(state.text).toBe(NOTE.join('\n'))
        expect(notices).toEqual([])
        expect(said).toEqual(["Couldn't keep the loop: the note isn't in the vault anymore."])
    })

    describe('The check before the click reaches the chip: is the block there to write in?', () => {
        it('in editing view: yes when the editor of its pane has it', () => {
            const el = {}
            const said: string[] = []
            const converter = new TextTabConverter(
                appOf(paneOf('source', [el])).app,
                () => {},
                (message) => said.push(message)
            )
            expect(converter.checkKeepLoop(request(el, 'tab', ':4 0.6'))).toBe(true)
            // In a callout, the section from the editor picks it among blocks with its text.
            expect(
                converter.checkKeepLoop({
                    ...request(el, 'score', 'loop: 1 // slow\n:4 C4'),
                    section: () => ({ lineStart: 4, lineEnd: 7 })
                })
            ).toBe(true)
            expect(said).toEqual([])
        })

        it("in editing view: no, and a notice says so, when the editor hasn't it", () => {
            const el = {}
            const own = paneOf('source', [el])
            const said: string[] = []
            const converter = new TextTabConverter(
                appOf(own).app,
                () => {},
                (message) => said.push(message)
            )
            expect(converter.checkKeepLoop(request(el, 'tab', ':4 9.9'))).toBe(false)
            expect(own.changes).toEqual([])
            expect(said).toEqual([
                "Couldn't find this block in the note: it may have changed. Try again."
            ])
        })

        it('in reading view: the text Obsidian drew its section from', () => {
            const el = {}
            const said: string[] = []
            const converter = new TextTabConverter(
                appOf(paneOf('preview', [el])).app,
                () => {},
                (message) => said.push(message)
            )
            const drawnFrom = (text: string) => ({
                ...request(el, 'tab', ':4 0.6'),
                section: () => ({ lineStart: 1, lineEnd: 3, text })
            })
            expect(converter.checkKeepLoop(drawnFrom(NOTE.join('\n')))).toBe(true)
            expect(converter.checkKeepLoop(drawnFrom('# Song\n```tab\n:4 9.9\n```'))).toBe(false)
            // No section text to read: the write finds out.
            expect(converter.checkKeepLoop(request(el, 'tab', ':4 9.9'))).toBe(true)
            expect(said).toHaveLength(1)
        })

        it('in reading view: a note with CRLF line ends', () => {
            const el = {}
            const said: string[] = []
            const converter = new TextTabConverter(
                appOf(paneOf('preview', [el])).app,
                () => {},
                (message) => said.push(message)
            )
            expect(
                converter.checkKeepLoop({
                    ...request(el, 'tab', ':4 0.6'),
                    section: () => ({ lineStart: 1, lineEnd: 3, text: NOTE.join('\r\n') })
                })
            ).toBe(true)
            expect(said).toEqual([])
        })

        it("in editing view: the editor's text decides, the file isn't asked", () => {
            const el = {}
            const own = paneOf('source', [el])
            const app = fake<App>({
                workspace: { getLeavesOfType: () => [{ view: own.view }] },
                vault: { getAbstractFileByPath: () => null }
            })
            const said: string[] = []
            const converter = new TextTabConverter(
                app,
                () => {},
                (message) => said.push(message)
            )
            expect(converter.checkKeepLoop(request(el, 'tab', ':4 0.6'))).toBe(true)
            expect(said).toEqual([])
        })

        it('yes for a copy of a riff in its own section, another copy elsewhere in the note', () => {
            const el = {}
            const said: string[] = []
            const converter = new TextTabConverter(
                appOf(paneOf('preview', [el])).app,
                () => {},
                (message) => said.push(message)
            )
            const text = ['> ```tab', '> :4 0.6', '> ```', '', '> ```tab', '> :4 0.6', '> ```']
            expect(
                converter.checkKeepLoop({
                    ...request(el, 'tab', ':4 0.6'),
                    section: () => ({ lineStart: 4, lineEnd: 6, text: text.join('\n') })
                })
            ).toBe(true)
            expect(said).toEqual([])
        })

        it("no, and a notice says so, when the note isn't in the vault", () => {
            const said: string[] = []
            const converter = new TextTabConverter(
                appOf().app,
                () => {},
                (message) => said.push(message)
            )
            expect(
                converter.checkKeepLoop({ ...request({}, 'tab', ':4 0.6'), sourcePath: 'Gone.md' })
            ).toBe(false)
            expect(said).toEqual(["Couldn't keep the loop: the note isn't in the vault anymore."])
        })
    })

    describe('Undo finds the kept block at its place, checked against its text', () => {
        /** A note with two copies of a riff, the first one with its loop already kept. */
        const TWIN = ['# Song', '```tab', 'loop: 5-8', ':4 0.6', '```', '```tab', ':4 0.6', '```']
        /** The same note once Keep wrote `loop: 5-8` in the second copy. */
        const KEPT = [...TWIN.slice(0, 6), 'loop: 5-8', ':4 0.6', '```']

        async function keptInTwin() {
            const { app, state } = appOf()
            state.text = TWIN.join('\n')
            const undos: (() => Promise<void>)[] = []
            const said: string[] = []
            const converter = new TextTabConverter(
                app,
                (_message, undo) => undos.push(undo),
                (message) => said.push(message)
            )
            await converter.keepLoop(
                { ...request({}, 'tab', ':4 0.6'), section: () => ({ lineStart: 5, lineEnd: 7 }) },
                '5-8'
            )
            expect(state.text).toBe(KEPT.join('\n'))
            return { state, undos, said }
        }

        it('puts back the block that was kept, not another one with the same text', async () => {
            const { state, undos, said } = await keptInTwin()
            await undos[0]!()
            expect(state.text).toBe(TWIN.join('\n'))
            expect(said).toEqual(['The block is back as it was.'])
        })

        it('changes nothing when the kept block changed, even if another one has its text', async () => {
            const { state, undos, said } = await keptInTwin()
            const changed = KEPT.map((line, n) => (n === 6 ? 'loop: 7' : line)).join('\n')
            state.text = changed
            await undos[0]!()
            expect(state.text).toBe(changed)
            expect(said).toEqual([
                "Couldn't undo: the block changed, moved or isn't in the note anymore."
            ])
        })

        it('changes nothing when the kept block is now a block of another language', async () => {
            const { state, undos, said } = await keptInTwin()
            const score = KEPT.map((line, n) => (n === 5 ? '```score' : line)).join('\n')
            state.text = score
            await undos[0]!()
            expect(state.text).toBe(score)
            expect(said).toHaveLength(1)
        })

        it('changes nothing when the kept block moved (lines added above it)', async () => {
            const { state, undos, said } = await keptInTwin()
            const moved = ['# Song', 'A new line', ...KEPT.slice(1)].join('\n')
            state.text = moved
            await undos[0]!()
            expect(state.text).toBe(moved)
            expect(said).toEqual([
                "Couldn't undo: the block changed, moved or isn't in the note anymore."
            ])
        })
    })
})

describe('Two blocks with the same text in one section: no write in a block that is not surely the one', () => {
    const quoted = (prefix: string, text: string) => text.split('\n').map((l) => `${prefix}${l}`)
    /** One callout with two copies of a riff (Obsidian gives one section: the callout). */
    const twinsOf = (source: string) => [
        '# Song',
        '> [!note] Riffs',
        '> ```tab',
        ...quoted('> ', source),
        '> ```',
        '>',
        '> ```tab',
        ...quoted('> ', source),
        '> ```'
    ]
    /** The same riff in an outer callout and in a callout inside it. */
    const nestedOf = (source: string) => [
        '# Song',
        '> [!note] Riffs',
        '> ```tab',
        ...quoted('> ', source),
        '> ```',
        '> > [!tip] Again',
        '> > ```tab',
        ...quoted('> > ', source),
        '> > ```'
    ]

    /** The note in a pane in `mode`, through its editor (live preview) or its file (reading view). */
    function setup(lines: string[], mode: 'source' | 'preview') {
        const el = {}
        const changes: EditorChange[] = []
        const editor = fake<Editor>({
            getValue: () => lines.join('\n'),
            getLine: (n: number) => lines[n] ?? '',
            transaction: (tx: EditorTransaction) => changes.push(...(tx.changes ?? []))
        })
        const view = Object.assign(Object.create(MarkdownView.prototype) as MarkdownView, {
            file: { path: 'Song.md' },
            getMode: () => mode,
            containerEl: { contains: (n: unknown) => n === el },
            editor
        })
        const state = { text: lines.join('\n') }
        const file: unknown = Object.create(TFile.prototype)
        const app = fake<App>({
            workspace: { getLeavesOfType: () => [{ view }] },
            vault: {
                getAbstractFileByPath: (path: string) => (path === 'Song.md' ? file : null),
                process: (_file: TFile, fn: (data: string) => string) => {
                    state.text = fn(state.text)
                    return Promise.resolve(state.text)
                }
            }
        })
        const notices: string[] = []
        const said: string[] = []
        const converter = new TextTabConverter(
            app,
            (message) => notices.push(message),
            (message) => said.push(message)
        )
        // The section of the callout, as reading view and the editor (live preview) give it.
        const request = (source: string) => ({
            el: fake<HTMLElement>(el),
            language: 'tab' as const,
            source,
            sourcePath: 'Song.md',
            section: () => ({ lineStart: 1, lineEnd: lines.length - 1, text: lines.join('\n') })
        })
        /** Nothing written: no editor change, the file as it was, no Undo offered. */
        const untouched = () => {
            expect(changes).toEqual([])
            expect(state.text).toBe(lines.join('\n'))
            expect(notices).toEqual([])
        }
        return { converter, request, said, untouched }
    }

    for (const [shape, of] of [
        ['two copies in one callout', twinsOf],
        ['an outer and an inner callout', nestedOf]
    ] as const) {
        for (const mode of ['source', 'preview'] as const) {
            const where = `${shape}, ${mode === 'source' ? 'live preview' : 'reading view'}`

            it(`Keep: the check stops the click, with the notice (${where})`, () => {
                const { converter, request, said, untouched } = setup(of(':4 0.6'), mode)
                expect(converter.checkKeepLoop(request(':4 0.6'))).toBe(false)
                untouched()
                expect(said).toEqual([
                    "Couldn't find this block in the note: it may have changed. Try again."
                ])
            })

            it(`Keep: writes nothing, says so (${where})`, async () => {
                const { converter, request, said, untouched } = setup(of(':4 0.6'), mode)
                await converter.keepLoop(request(':4 0.6'), '5-8')
                untouched()
                expect(said).toEqual([
                    "Couldn't find this block in the note: it may have changed. Try again."
                ])
            })

            it(`Keep this view: writes nothing, says so (${where})`, async () => {
                const { converter, request, said, untouched } = setup(of(':4 0.6'), mode)
                await converter.keepView(request(':4 0.6'), 'score')
                untouched()
                expect(said).toEqual([
                    "Couldn't find this block in the note: it may have changed. Try again."
                ])
            })

            it(`Edit as alphaTex: converts nothing, says so (${where})`, async () => {
                const { converter, request, said, untouched } = setup(of(TAB), mode)
                await converter.convertBlock(request(TAB))
                untouched()
                expect(said).toEqual([
                    "Couldn't find this text tab in the note: it may have changed. Try again."
                ])
            })
        }
    }
})
