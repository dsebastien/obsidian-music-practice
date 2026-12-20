import { describe, expect, it } from 'bun:test'
import { TAB_SETTING_KEYS, splitSettings, textTabSource, withStaves } from './notation.service'
import { convertedTab } from './text-tab.service'
import { textTabToAlphaTex } from '@dsebastien/music-notation'
import { parseTabSource } from '@dsebastien/music-notation/tab'

/**
 * Every setting line a tab block takes, passed through as a setting on each kind of block: a
 * plain-text tab, alphaTex, a `file:` block. The library exports no list of its keys, so the
 * plugin keeps one (`TAB_SETTING_KEYS`), compared here with the parser of the library installed.
 */

const TEXT = 'e|-----0---|\nB|---1-----|\nG|-2-------|\nD|---------|\nA|---------|\nE|---------|'

/** A line with a value the library takes, for each key. */
const SAMPLE: Record<(typeof TAB_SETTING_KEYS)[number], string> = {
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

/** Keys the plugin knows before the library installed reads them (`loop:` comes with 0.31.0). */
const AHEAD = ['loop']

/** The keys of the library's own `SETTING` pattern, read from its built `tab` entry. */
async function libraryKeys(): Promise<string[]> {
    const path = Bun.resolveSync('@dsebastien/music-notation/tab', import.meta.dir)
    const code = await Bun.file(path).text()
    const pattern = /\bSETTING\s*=\s*\/\^\\s\*\(([^)]+)\)/.exec(code)
    if (!pattern) throw new Error(`no SETTING pattern in ${path}: read its parseTabSource again`)
    // `tracks?` is `track` and `tracks`.
    return pattern[1]!
        .split('|')
        .flatMap((key) => (key.endsWith('s?') ? [key.slice(0, -2), key.slice(0, -1)] : [key]))
}

/** How many lines of a block are settings (blank lines after them too), as the plugin splits it. */
const settingLines = (source: string): number => {
    const { rest } = splitSettings(source)
    return source.split('\n').length - rest.split('\n').length
}

describe('The setting lines of a tab block', () => {
    it('are the keys of the library: none missing, none extra but the ones ahead of it', async () => {
        const library = await libraryKeys()
        const own: string[] = [...TAB_SETTING_KEYS]
        expect(library.filter((key) => !own.includes(key))).toEqual([])
        const extra = own.filter((key) => !library.includes(key))
        expect(extra.filter((key) => !AHEAD.includes(key))).toEqual([])
    })

    it('end where the library ends them, for each key and its sample line', async () => {
        for (const key of await libraryKeys()) {
            const line = SAMPLE[key as keyof typeof SAMPLE]
            expect(line).toBeDefined()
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

    it('keeps the value as written: a part name, a comment after it, any case', () => {
        for (const line of ['loop: Chorus (2)', 'loop: 5-8 // the hard bit', 'Loop: Verse 1']) {
            expect(textTabSource(`${line}\n${TEXT}`)).toBe(`${line}\n${textTabToAlphaTex(TEXT)!}`)
        }
    })
})
