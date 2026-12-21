import { describe, expect, it, mock } from 'bun:test'
import type { TabSource } from '@dsebastien/music-notation/tab'

/**
 * The end of a tab block's settings comes from the library's parser (`parseTabSource().texLine`)
 * for every block it reads, so a rule the library adds (a new section label) needs nothing here.
 * The parser is wrapped: a test makes it end the settings elsewhere, or throw, as a newer library
 * or a wrong line would.
 */

const real = await import('@dsebastien/music-notation/tab')
// Taken before the mock: the module's bindings then point at the wrapper.
const parseTabSource = real.parseTabSource
/** What the parser does for a test: a `texLine` of its own, or throw; null: the real parser. */
let parser: ((source: string) => number | 'throw') | null = null
/** The blocks the parser was asked to read. */
const parsed: string[] = []
void mock.module('@dsebastien/music-notation/tab', () => ({
    ...real,
    parseTabSource: (language: 'tab' | 'score', source: string): TabSource => {
        parsed.push(source)
        const end = parser?.(source)
        if (end === 'throw') throw new Error('a wrong line')
        const read = parseTabSource(language, source)
        return end === undefined ? read : { ...read, texLine: end }
    }
}))
const { splitSettings, textTabSource } = await import('./notation.service')

const TEXT = 'e|-----0---|\nB|---1-----|\nG|-2-------|\nD|---------|\nA|---------|\nE|---------|'

const reading = (run: (source: string) => number | 'throw', test: () => void) => {
    parser = run
    parsed.length = 0
    try {
        test()
    } finally {
        parser = null
    }
}

describe("The settings of a tab block end where the library's parser ends them", () => {
    it('follows the parser, also where the plugin has no rule of its own', () => {
        // A newer library reading `mute: 2` above a text tab as a section label.
        reading(
            () => 0,
            () => {
                expect(splitSettings(`mute: 2\n${TEXT}`)).toEqual({
                    settings: [],
                    rest: `mute: 2\n${TEXT}`
                })
            }
        )
        // A newer library ending the settings after the first line.
        reading(
            () => 1,
            () => {
                expect(splitSettings('staves: tab\nnames: on\n:4 0.6').settings).toEqual([
                    'staves: tab'
                ])
            }
        )
    })

    it('keeps blank lines and comments after the last setting out of the settings, as before', () => {
        const source = 'staves: tab\n// the riff\n\n:4 0.6'
        expect(parseTabSource('tab', source).texLine).toBe(3)
        expect(splitSettings(source)).toEqual({
            settings: ['staves: tab'],
            rest: '// the riff\n\n:4 0.6'
        })
    })

    it('takes every setting line at the top when the parser throws (no label rules)', () => {
        reading(
            () => 'throw',
            () => {
                expect(splitSettings(`Solo:\n${TEXT}`).settings).toEqual(['Solo:'])
                expect(splitSettings('staves: tab\nLoop: x4\n// c\n\n:4 0.6').settings).toEqual([
                    'staves: tab',
                    'Loop: x4'
                ])
                expect(splitSettings(':4 0.6\nstaves: tab').settings).toEqual([])
            }
        )
    })

    it('parses a block once, and not at all when it has no setting line at the top', () => {
        reading(
            () => 1,
            () => {
                splitSettings(`loop: 5-8\n${TEXT}`)
                expect(parsed).toHaveLength(1)
                parsed.length = 0
                expect(textTabSource(`// a riff\n\n${TEXT}`)).not.toBeNull()
                expect(splitSettings(TEXT).settings).toEqual([])
                expect(parsed).toEqual([])
            }
        )
    })
})
