import { describe, expect, it } from 'bun:test'
import { splitSettings, textTabSource, withSetting, withStaves } from './notation.service'
import { convertedTab } from './text-tab.service'
import { textTabToAlphaTex } from '@dsebastien/music-notation'
import { TAB_SETTING_KEYS, parseTabSource } from '@dsebastien/music-notation/tab'
import type { TabSettingKey } from '@dsebastien/music-notation/tab'

/**
 * Every setting line a tab block takes, passed through as a setting on each kind of block: a
 * plain-text tab, alphaTex, a `file:` block. The keys are the library's own (`TAB_SETTING_KEYS`,
 * music-notation 0.31.0), so a key it adds is a setting here too; the end of the settings is
 * compared with the library's parser (`texLine`).
 */

const TEXT = 'e|-----0---|\nB|---1-----|\nG|-2-------|\nD|---------|\nA|---------|\nE|---------|'

/** A line with a value the library takes, for each key: a new key fails the typecheck here. */
const SAMPLE: Record<TabSettingKey, string> = {
    staves: 'staves: both',
    file: 'file: [[Song.gp]]',
    track: 'track: 1',
    tracks: 'tracks: 1 2',
    engine: 'engine: light',
    layout: 'layout: line',
    names: 'names: on',
    mute: 'mute: 2',
    solo: 'solo: 1 3',
    hand: 'hand: left',
    loop: 'loop: 5-8'
}

/**
 * How many lines of a block are settings (blank lines after them too), as the plugin splits it:
 * all of them when nothing follows (a `file:` block).
 */
const settingLines = (source: string): number => {
    const { rest } = splitSettings(source)
    const lines = source.split('\n').length
    return rest ? lines - rest.split('\n').length : lines
}

describe('The setting lines of a tab block', () => {
    it('end where the library ends them, for each key and its sample line', () => {
        for (const key of TAB_SETTING_KEYS) {
            const line = SAMPLE[key]
            for (const source of [
                `${line}\n:4 0.6 2.5`,
                `staves: tab\n// a comment\n${line}\n\n:4 0.6 2.5`,
                `${line}\nstaves: score\n:4 0.6 2.5`
            ]) {
                expect(settingLines(source)).toBe(parseTabSource('tab', source).texLine)
            }
        }
    })

    it("end at a text tab's section label, as in the library (Solo:)", () => {
        for (const source of [
            `Solo:\n${TEXT}`,
            `Solo: (bars 9-16)\n${TEXT}`,
            `staves: both\nmute: the intro\n${TEXT}`,
            `solo: 2\n${TEXT}`,
            `file: [[Song.gp]]\nsolo: the end\n${TEXT}`
        ]) {
            expect(settingLines(source)).toBe(parseTabSource('tab', source).texLine)
        }
        expect(splitSettings(`Solo:\n${TEXT}`).settings).toEqual([])
        expect(splitSettings(`staves: both\nSolo:\n${TEXT}`).settings).toEqual(['staves: both'])
        expect(splitSettings(`solo: 2\n${TEXT}`).settings).toEqual(['solo: 2'])
        // Not a text tab after it: a setting with a wrong value (the library says so).
        expect(splitSettings('mute: the intro\n:4 0.6').settings).toEqual(['mute: the intro'])
    })

    it("end at a text tab's Loop: label, as in the library (a name or nothing: no parts)", () => {
        const CRLF = TEXT.replace(/\n/g, '\r\n')
        const cases: [string, string[]][] = [
            [`Loop: x4\n${TEXT}`, []],
            [`Loop:\n${TEXT}`, []],
            [`Loop: (x2)\n${TEXT}`, []],
            [`staves: both\nLoop: x4\n${TEXT}`, ['staves: both']],
            [`staves: both\r\nLoop: x4\r\n${CRLF}`, ['staves: both\r']],
            // Bars are a setting; bars typed wrong too (the library says so above the music).
            [`loop: 5-8\n${TEXT}`, ['loop: 5-8']],
            [`loop: 8-5\n${TEXT}`, ['loop: 8-5']],
            // alphaTex has parts: a name there is a setting.
            ['loop: Chorus\n:4 0.6 2.5', ['loop: Chorus']]
        ]
        for (const [source, settings] of cases) {
            expect(splitSettings(source).settings).toEqual(settings)
            expect(settingLines(source)).toBe(parseTabSource('tab', source).texLine)
        }
        // A file has parts too.
        expect(splitSettings('file: [[Song.gp]]\nloop: Chorus').settings).toEqual([
            'file: [[Song.gp]]',
            'loop: Chorus'
        ])
        // The label stays in the tab: the library gets no `loop:` line, so no message.
        const drawn = parseTabSource('tab', textTabSource(`Loop: x4\n${TEXT}`)!)
        expect(drawn.loop).toBeNull()
        expect(drawn.notes).toEqual([])
    })

    it("still splits a block the library can't read (a wrong staves: line)", () => {
        const source = `staves: all\nLoop: x4\n${TEXT}`
        expect(() => parseTabSource('tab', source)).toThrow()
        expect(splitSettings(source).settings).toEqual(['staves: all', 'Loop: x4'])
    })

    for (const key of TAB_SETTING_KEYS) {
        const line = SAMPLE[key]
        describe(`\`${line}\``, () => {
            it('is passed to the library above the alphaTex of a plain-text tab', () => {
                const tex = textTabToAlphaTex(TEXT)!
                expect(textTabSource(`${line}\n${TEXT}`)).toBe(`${line}\n${tex}`)
                // Above and under another setting line, nothing of either is lost.
                expect(textTabSource(`${line}\nstaves: score\n\n${TEXT}`)).toBe(
                    `${line}\nstaves: score\n${tex}`
                )
                expect(textTabSource(`layout: page\n${line}\n${TEXT}`)).toBe(
                    `layout: page\n${line}\n${tex}`
                )
            })

            it('stays above the alphaTex when a plain-text tab is converted', () => {
                const converted = convertedTab(`${line}\nnames: off\n${TEXT}`)!
                expect(converted.split('\n').slice(0, 3)).toEqual([
                    line,
                    'names: off',
                    textTabToAlphaTex(TEXT)!.split('\n')[0]!
                ])
            })

            it('is a setting of an alphaTex block: Keep this view changes its staves: line', () => {
                expect(withStaves(`${line}\nstaves: tab\n:4 0.6 2.5`, 'score')).toBe(
                    `${line}\nstaves: score\n:4 0.6 2.5`
                )
                expect(splitSettings(`${line}\n\n:4 0.6 2.5`)).toEqual({
                    settings: [line],
                    rest: ':4 0.6 2.5'
                })
            })

            it('is a setting of a file: block: Keep this view changes its staves: line', () => {
                const file = key === 'file' ? 'tracks: 2' : 'file: [[Song.gp]]'
                expect(withStaves(`${line}\nstaves: tab\n${file}`, 'score')).toBe(
                    `${line}\nstaves: score\n${file}`
                )
                expect(splitSettings(`${file}\n${line}`)).toEqual({
                    settings: [file, line],
                    rest: ''
                })
            })
        })
    }

    it('Keep this view changes the last staves: line, the one the library reads', () => {
        const source = 'staves: both\nmute: 2\nstaves: tab\n:4 0.6 2.5'
        expect(parseTabSource('tab', source).staves).toBe('tab')
        expect(withStaves(source, 'score')).toBe('staves: both\nmute: 2\nstaves: score\n:4 0.6 2.5')
        expect(parseTabSource('tab', withStaves(source, 'score')).staves).toBe('score')
    })

    it('keeps the value as written: bars, a comment after it, any case', () => {
        for (const line of ['loop: 5-8 // the hard bit', 'Loop: 5 - 8', 'LOOP: 7']) {
            expect(textTabSource(`${line}\n${TEXT}`)).toBe(`${line}\n${textTabToAlphaTex(TEXT)!}`)
        }
    })

    describe('with Windows line ends (CRLF), which the library reads as line ends', () => {
        const CRLF = TEXT.replace(/\n/g, '\r\n')

        it('are still settings, where the library ends them', () => {
            for (const source of [
                `staves: both\r\nsolo: 2\r\n${CRLF}`,
                `staves: both\r\n\r\nmute: the intro\r\n${CRLF}`,
                `file: [[Song.gp]]\r\nsolo: the end\r\n${CRLF}`,
                `layout: line\r\n// a comment\r\n\r\nnames: on\r\n\r\n:4 0.6 2.5`
            ]) {
                expect(settingLines(source)).toBe(parseTabSource('tab', source).texLine)
            }
            expect(splitSettings(`staves: both\r\nsolo: 2\r\n${CRLF}`).settings).toHaveLength(2)
            expect(splitSettings(`staves: both\r\n\r\n${CRLF}`).rest).toBe(CRLF)
        })

        it('draw a plain-text tab with its settings', () => {
            const drawn = textTabSource(`staves: both\r\nsolo: 2\r\n${CRLF}`)!
            expect(parseTabSource('tab', drawn).staves).toBe('both')
            expect(parseTabSource('tab', drawn).solo).toEqual([2])
        })

        it('Keep this view changes the staves: line, no second one, the line end kept', () => {
            expect(withStaves('staves: tab\r\nmute: 2\r\n:4 0.6 2.5', 'score')).toBe(
                'staves: score\r\nmute: 2\r\n:4 0.6 2.5'
            )
            expect(withStaves('mute: 2\r\n:4 0.6 2.5', 'score')).toBe(
                'staves: score\r\nmute: 2\r\n:4 0.6 2.5'
            )
        })
    })

    // Each case below is read as the library's `parseTabSource` reads it.
    const AS_THE_LIBRARY: [string, string, string[]][] = [
        ['a space before the colon', `staves : both\n${TEXT}`, ['staves : both']],
        ['an indented key', `  staves: both\n${TEXT}`, ['  staves: both']],
        ['mute: 0 (no track 0): a section label', `mute: 0\n${TEXT}`, []],
        ['solo: 1.5 (no track 1.5): a section label', `solo: 1.5\n${TEXT}`, []],
        ['solo:2,3 (no space, a comma): tracks 2 and 3', `solo:2,3\n${TEXT}`, ['solo:2,3']],
        [
            'file: [[|x]] names no file: solo: after it is a label',
            `file: [[|x]]\nsolo: the end\n${TEXT}`,
            ['file: [[|x]]']
        ],
        [
            'an empty file: line names no file: Solo: after it is a label',
            `file: [[a.gp]]\nfile:\nSolo:\n${TEXT}`,
            ['file: [[a.gp]]', 'file:']
        ]
    ]
    for (const [what, source, settings] of AS_THE_LIBRARY) {
        it(`end as in the library: ${what}`, () => {
            expect(settingLines(source)).toBe(parseTabSource('tab', source).texLine)
            expect(splitSettings(source).settings).toEqual(settings)
        })
    }

    it('end where the library ends them, over the blocks of the Keep review', () => {
        const CRLF = TEXT.replace(/\n/g, '\r\n')
        // Labels and settings above a text tab, alphaTex and file: blocks, CRLF.
        const blocks = [
            `Loop: x4\n${TEXT}`,
            `Loop:\n${TEXT}`,
            `Loop: (x2)\n${TEXT}`,
            `Loop: ×4\n${TEXT}`,
            `Loop: // note\n${TEXT}`,
            `staves: both\nLoop: x4\n${TEXT}`,
            `staves: both\r\nLoop: x4\r\n${CRLF}`,
            `loop: 5-8\n${TEXT}`,
            `loop: 8-5\n${TEXT}`,
            `loop: Chorus\n${TEXT}`,
            'loop: Chorus\n:4 0.6 2.5',
            `loop: 5-8\r\n${CRLF}`,
            'loop: 1-2\nstaves: tab\n// the riff\nLoop : 3\n\n:4 0.6 2.5',
            `hand: up\nSolo:\n${TEXT}`,
            `Solo:\n${TEXT}`,
            `Solo: (bars 9-16)\n${TEXT}`,
            `Mute: x2\n${TEXT}`,
            `staves: both\nmute: the intro\n${TEXT}`,
            `solo: 2\n${TEXT}`,
            `mute: 0\n${TEXT}`,
            `solo:2,3\n${TEXT}`,
            'mute: the intro\n:4 0.6',
            `file: [[Song.gp]]\nsolo: the end\n${TEXT}`,
            'file: [[Song.gp]]\nloop: Chorus',
            `file: [[|x]]\nsolo: the end\n${TEXT}`,
            `file: [[a.gp]]\nfile:\nSolo:\n${TEXT}`,
            `staves : both\n${TEXT}`,
            `  staves: both\n${TEXT}`,
            'layout: line\r\n// a comment\r\n\r\nnames: on\r\n\r\n:4 0.6 2.5'
        ]
        expect(blocks).toHaveLength(29)
        for (const source of blocks) {
            expect([source, settingLines(source)]).toEqual([
                source,
                parseTabSource('tab', source).texLine
            ])
        }
    })
})

describe('withSetting: Keep writes its loop: line in the block', () => {
    it('adds a first line when the block has none', () => {
        expect(withSetting(':4 0.6 2.5', 'loop', '5-8')).toBe('loop: 5-8\n:4 0.6 2.5')
        expect(withSetting('staves: tab\n:4 0.6', 'loop', 'Chorus (2)')).toBe(
            'loop: Chorus (2)\nstaves: tab\n:4 0.6'
        )
        expect(parseTabSource('tab', withSetting(':4 0.6 2.5', 'loop', '5-8')).loop).toEqual({
            value: '5-8',
            bars: [5, 8]
        })
    })

    it('changes the last loop: line among the settings in place, the one the library reads', () => {
        const source = 'loop: 1-2\nstaves: tab\n// the riff\nLoop : 3\n\n:4 0.6 2.5'
        expect(withSetting(source, 'loop', '5-8')).toBe(
            'loop: 1-2\nstaves: tab\n// the riff\nloop: 5-8\n\n:4 0.6 2.5'
        )
        expect(parseTabSource('tab', withSetting(source, 'loop', '5-8')).loop?.value).toBe('5-8')
        // A wrong value is changed too.
        expect(withSetting('loop: 8-5\n:4 0.6', 'loop', '5')).toBe('loop: 5\n:4 0.6')
    })

    it('keeps a comment at the end of the line it changes', () => {
        expect(withSetting('loop: 3 // the hard bit\n:4 0.6', 'loop', '5-8')).toBe(
            'loop: 5-8 // the hard bit\n:4 0.6'
        )
        expect(withSetting('loop: Verse//slow\r\n:4 0.6', 'loop', 'Chorus')).toBe(
            'loop: Chorus//slow\r\n:4 0.6'
        )
    })

    it('keeps the line ends of a CRLF block', () => {
        expect(withSetting('loop: 3\r\nstaves: tab\r\n:4 0.6', 'loop', '5-8')).toBe(
            'loop: 5-8\r\nstaves: tab\r\n:4 0.6'
        )
        expect(withSetting('staves: tab\r\n:4 0.6', 'loop', '5-8')).toBe(
            'loop: 5-8\r\nstaves: tab\r\n:4 0.6'
        )
    })

    it('leaves a loop: line that is no setting: after the music, or a text tab label', () => {
        expect(withSetting(':4 0.6\nloop: 3', 'loop', '5-8')).toBe('loop: 5-8\n:4 0.6\nloop: 3')
        const tab = withSetting(`Loop: x4\n${TEXT}`, 'loop', '5-8')
        expect(tab).toBe(`loop: 5-8\nLoop: x4\n${TEXT}`)
        // The library reads the new line, and the label stays in the tab.
        const read = parseTabSource('tab', tab)
        expect([read.loop?.value, read.texLine, read.fromText]).toEqual(['5-8', 1, true])
    })

    it('writes any setting: Keep this view is withSetting on staves:', () => {
        for (const source of [':4 0.6', 'staves: tab\nloop: 5\n:4 0.6', `mute: 2\n${TEXT}`]) {
            expect(withStaves(source, 'both')).toBe(withSetting(source, 'staves', 'both'))
        }
    })
})
