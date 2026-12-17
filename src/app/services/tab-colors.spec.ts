import { describe, expect, it } from 'bun:test'
import { colorsFrom, keyOfApi, keyOfColors, recolorTab } from './tab-colors'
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
            display: { resources: {} },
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
        expect(now).toBe(keyOfColors(light))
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
        const key = keyOfColors(dark)
        expect(recolorTab(result, dark, key)).toBe(key)
        expect(calls).toEqual([])
        expect(recolorTab(fake<Pick<TabResult, 'api'>>({ api: null }), light, key)).toBe(key)
    })
})

/** An alphaTab API made with `colors`: its settings hold them as alphaTab's `Color` (0 to 255). */
function madeWith(colors: TabColors) {
    const held = (css: string) => {
        const [r, g, b, a] = css
            .slice(css.indexOf('(') + 1, -1)
            .split(',')
            .map((n) => Number.parseFloat(n))
        // alphaTab's Color.fromJson: alpha times 255, cut to an integer.
        return { r, g, b, a: Math.trunc((a ?? 1) * 255), rgba: 'not read' }
    }
    const names = Object.keys(colors) as (keyof TabColors)[]
    const resources = Object.fromEntries(names.map((name) => [name, held(colors[name])]))
    const calls: string[] = []
    const api = {
        settings: {
            display: { resources },
            fillFromJson: (json: { display: { resources: TabColors } }) => {
                calls.push('settings')
                for (const name of names) resources[name] = held(json.display.resources[name])
            }
        },
        updateSettings: () => calls.push('updateSettings'),
        render: () => calls.push('render')
    }
    return { api: fake<NonNullable<TabResult['api']>>(api), calls }
}

describe('keyOfApi: the colors a tab was really made with (#165)', () => {
    const dark = colorsFrom('rgb(218, 218, 218)', rgba)
    const light = colorsFrom('rgb(34, 34, 34)', rgba)

    it("reads alphaTab's own settings: the same key as the colors given to it", () => {
        expect(keyOfApi(madeWith(dark).api)).toBe(keyOfColors(dark))
        expect(keyOfApi(madeWith(dark).api)).not.toBe(keyOfColors(light))
    })

    it('reads a translucent text color as alphaTab rounds it (no redraw for nothing)', () => {
        // 0.87 x 255 = 221.85: alphaTab keeps 221, read back as 0.867.
        const theme = colorsFrom('rgba(10, 20, 30, 0.87)', () => null)
        expect(keyOfApi(madeWith(theme).api)).toBe(keyOfColors(theme))
        const { api, calls } = madeWith(theme)
        expect(recolorTab({ api }, theme, keyOfApi(api))).toBe(keyOfApi(api))
        expect(calls).toEqual([])
    })

    it('keeps a theme change made while the tab loaded: the key says the old colors', () => {
        // The API was made in the dark theme; the theme turned light before the tab was drawn.
        const { api, calls } = madeWith(dark)
        const drawnWith = keyOfApi(api)
        expect(drawnWith).toBe(keyOfColors(dark))
        // Once drawn, the tab compares with the colors of its element now: it draws again.
        const now = recolorTab({ api }, light, drawnWith)
        expect(calls).toEqual(['settings', 'updateSettings', 'render'])
        expect(now).toBe(keyOfColors(light))
        expect(keyOfApi(api)).toBe(keyOfColors(light))
    })

    it('has no key without the colors in the settings', () => {
        expect(keyOfApi(fake<NonNullable<TabResult['api']>>({ settings: { display: {} } }))).toBe(
            null
        )
    })
})
