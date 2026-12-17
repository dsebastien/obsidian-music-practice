import { describe, expect, it } from 'bun:test'
import { colorsFrom, recolorTab } from './tab-colors'
import type { TabColors, ToRgba } from './tab-colors'
import type { TabResult } from '@dsebastien/music-notation/tab'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

/** Reads `rgb(r, g, b)` only, like a canvas would give it back. */
const rgba: ToRgba = (color, alpha) => {
    const m = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color)
    return m ? `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${alpha.toFixed(3)})` : null
}

/** A drawn tab's alphaTab API that records what it was asked. */
function drawnApi() {
    const calls: string[] = []
    const api = {
        settings: {
            fillFromJson: (json: unknown) => calls.push(`settings ${JSON.stringify(json)}`)
        },
        updateSettings: () => calls.push('updateSettings'),
        render: () => calls.push('render'),
        stop: () => calls.push('stop'),
        load: () => calls.push('load')
    }
    return { result: fake<Pick<TabResult, 'api'>>({ api }), calls }
}

describe('colorsFrom (#165)', () => {
    it("gives alphaTab the block's text color, and 60 % of it for the secondary parts", () => {
        expect(colorsFrom('rgb(34, 34, 34)', rgba)).toEqual({
            mainGlyphColor: 'rgba(34, 34, 34, 1.000)',
            secondaryGlyphColor: 'rgba(34, 34, 34, 0.600)',
            scoreInfoColor: 'rgba(34, 34, 34, 1.000)',
            staffLineColor: 'rgba(34, 34, 34, 0.600)',
            barSeparatorColor: 'rgba(34, 34, 34, 1.000)',
            barNumberColor: 'rgba(34, 34, 34, 0.600)'
        })
    })

    it('falls back as the library does: the raw rgba(), else black', () => {
        expect(colorsFrom('rgba(1, 2, 3, 0.5)', () => null).mainGlyphColor).toBe(
            'rgba(1, 2, 3, 0.5)'
        )
        expect(colorsFrom('', rgba).staffLineColor).toBe('rgba(0, 0, 0, 1)')
    })
})

describe('recolorTab (#165)', () => {
    const dark = colorsFrom('rgb(218, 218, 218)', rgba)
    const light = colorsFrom('rgb(34, 34, 34)', rgba)

    it('draws the tab again in the new colors, without stopping or reloading the song', () => {
        const { result, calls } = drawnApi()
        const drawnWith = recolorTab(result, dark, null)
        const now = recolorTab(result, light, drawnWith)
        expect(now).toBe(JSON.stringify(light))
        const resources: TabColors = light
        expect(calls.slice(3)).toEqual([
            `settings ${JSON.stringify({ display: { resources } })}`,
            'updateSettings',
            'render'
        ])
        expect(calls.some((c) => c === 'stop' || c === 'load')).toBe(false)
    })

    it('does nothing when the colors are the same, or without an alphaTab API', () => {
        const { result, calls } = drawnApi()
        const key = JSON.stringify(dark)
        expect(recolorTab(result, dark, key)).toBe(key)
        expect(calls).toEqual([])
        expect(recolorTab(fake<Pick<TabResult, 'api'>>({ api: null }), light, key)).toBe(key)
    })
})
