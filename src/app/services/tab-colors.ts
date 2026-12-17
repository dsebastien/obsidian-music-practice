import type { TabResult } from '@dsebastien/music-notation/tab'

/** The colors alphaTab draws a tab with (its `display.resources`), as CSS `rgba()` strings. */
export interface TabColors {
    mainGlyphColor: string
    secondaryGlyphColor: string
    scoreInfoColor: string
    staffLineColor: string
    barSeparatorColor: string
    barNumberColor: string
}

/** A CSS color as `rgba(r, g, b, a)` with `alpha` applied to its own; null when it can't be read. */
export type ToRgba = (color: string, alpha: number) => string | null

/** Reads any CSS color through a 1x1 canvas of `doc` (how music-notation reads it). */
export const canvasRgba =
    (doc: Document): ToRgba =>
    (color, alpha) => {
        const canvas = doc.createElement('canvas')
        canvas.width = 1
        canvas.height = 1
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) return null
        ctx.fillStyle = '#000'
        ctx.fillStyle = color
        ctx.fillRect(0, 0, 1, 1)
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
        if (a === undefined) return null
        return `rgba(${r}, ${g}, ${b}, ${((a / 255) * alpha).toFixed(3)})`
    }

/**
 * The colors music-notation's `renderTab` gives alphaTab, from the block's text color: that
 * color, and 60 % of it for staff lines, bar numbers and the second voice. The same rule as the
 * library's own, which it doesn't export.
 */
export function colorsFrom(raw: string, toRgba: ToRgba): TabColors {
    const fg = (raw && toRgba(raw, 1)) || (/^rgba?\(/.test(raw) ? raw : 'rgba(0, 0, 0, 1)')
    const muted = (raw && toRgba(raw, 0.6)) || fg
    return {
        mainGlyphColor: fg,
        secondaryGlyphColor: muted,
        scoreInfoColor: fg,
        staffLineColor: muted,
        barSeparatorColor: fg,
        barNumberColor: muted
    }
}

/** The colors of a drawn tab's element now (the theme's text color). */
export function colorsOf(el: HTMLElement): TabColors {
    const doc = el.ownerDocument
    const raw = doc.defaultView?.getComputedStyle(el).color ?? ''
    return colorsFrom(raw, canvasRgba(doc))
}

/** The six colors' names, in a fixed order (for the keys). */
const NAMES: readonly (keyof TabColors)[] = [
    'mainGlyphColor',
    'secondaryGlyphColor',
    'scoreInfoColor',
    'staffLineColor',
    'barSeparatorColor',
    'barNumberColor'
]

/** A color as alphaTab holds it (its `Color`): red, green, blue and alpha, from 0 to 255. */
interface HeldColor {
    r: number
    g: number
    b: number
    a: number
}

/**
 * A CSS `rgb()` or `rgba()` color as alphaTab's `Color.fromJson` reads it (alpha times 255, cut
 * to an integer); null for any other form.
 */
function held(css: string): HeldColor | null {
    const match = /^rgba?\(([^)]*)\)$/.exec(css.trim())
    const parts = match?.[1]?.split(',') ?? []
    if (parts.length !== 3 && parts.length !== 4) return null
    const [r, g, b] = parts.map((part) => Number.parseInt(part, 10))
    const alpha = parts[3] === undefined ? 1 : Number.parseFloat(parts[3])
    if (r === undefined || g === undefined || b === undefined) return null
    if ([r, g, b, alpha].some((n) => Number.isNaN(n))) return null
    return { r, g, b, a: Math.min(255, Math.max(0, Math.trunc(alpha * 255))) }
}

const keyOf = (colors: (HeldColor | string)[]): string =>
    JSON.stringify(colors.map((c) => (typeof c === 'string' ? c : [c.r, c.g, c.b, c.a])))

/** The key of the colors given to alphaTab: two keys are equal when alphaTab draws alike. */
export const keyOfColors = (colors: TabColors): string =>
    keyOf(NAMES.map((name) => held(colors[name]) ?? colors[name]))

/**
 * The key of the colors a tab's alphaTab API holds in its settings: the ones it was made with
 * (music-notation reads the block's color as it makes the API), or set since. Null when they
 * can't be read.
 */
export function keyOfApi(api: NonNullable<TabResult['api']>): string | null {
    const resources: Partial<Record<keyof TabColors, HeldColor>> | undefined =
        api.settings.display.resources
    if (!resources) return null
    const colors: HeldColor[] = []
    for (const name of NAMES) {
        const color = resources[name]
        if (!color) return null
        colors.push(color)
    }
    return keyOf(colors)
}

/**
 * Gives a drawn tab the colors of its element now (#165: the theme changed; alphaTab keeps the
 * colors it was made with). Its settings take them and the score is laid out again; the song and
 * the player stay, so what plays goes on. `drawnWith` is the key of the colors it has
 * (`keyOfApi`); returns the key of the ones it has now (nothing is drawn again when they are the
 * same).
 */
export function recolorTab(
    result: Pick<TabResult, 'api'>,
    colors: TabColors,
    drawnWith: string | null
): string | null {
    const api = result.api
    if (!api) return drawnWith
    const key = keyOfColors(colors)
    if (key === drawnWith) return drawnWith
    api.settings.fillFromJson({ display: { resources: { ...colors } } })
    api.updateSettings()
    api.render()
    return keyOfApi(api) ?? key
}
