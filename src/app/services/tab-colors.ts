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

/**
 * Gives a drawn tab the colors of its element now (#165: the theme changed; alphaTab keeps the
 * colors it was made with). Its settings take them and the score is laid out again; the song and
 * the player stay, so what plays goes on. `drawnWith` is the key of the colors it has; returns the
 * key of the ones it has now (nothing is drawn again when they are the same).
 */
export function recolorTab(
    result: Pick<TabResult, 'api'>,
    colors: TabColors,
    drawnWith: string | null
): string | null {
    const api = result.api
    if (!api) return drawnWith
    const key = JSON.stringify(colors)
    if (key === drawnWith) return drawnWith
    api.settings.fillFromJson({ display: { resources: { ...colors } } })
    api.updateSettings()
    api.render()
    return key
}
