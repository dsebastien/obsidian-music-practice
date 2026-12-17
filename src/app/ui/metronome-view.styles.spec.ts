import { describe, expect, it } from 'bun:test'

const STYLES = `${import.meta.dir}/../../styles.src.css`

/** The declarations of the first rule for `selector` inside `css` (no nesting in these rules). */
function rule(css: string, selector: string): string {
    const at = css.indexOf(`${selector} {`)
    if (at < 0) return ''
    const open = css.indexOf('{', at)
    return css.slice(open + 1, css.indexOf('}', open))
}

/** The body of the first `@media <query>` block that holds `selector`. */
function media(css: string, query: string, selector: string): string {
    let from = 0
    for (;;) {
        const at = css.indexOf(`@media ${query} {`, from)
        if (at < 0) return ''
        let depth = 0
        let end = at
        for (let i = css.indexOf('{', at); i < css.length; i++) {
            if (css[i] === '{') depth++
            if (css[i] === '}' && --depth === 0) {
                end = i
                break
            }
        }
        const body = css.slice(css.indexOf('{', at) + 1, end)
        if (body.includes(selector)) return body
        from = end
    }
}

describe('metronome beat buttons on a touch screen (#161)', () => {
    it('are 44 px with a coarse pointer, and never shrink: the row wraps', async () => {
        const css = await Bun.file(STYLES).text()
        const dot = '.mp-metronome-dot.mp-metronome-dot'
        const touch = media(css, '(pointer: coarse)', dot)
        expect(rule(touch, dot)).toContain('width: 44px')
        expect(rule(touch, dot)).toContain('height: 44px')
        expect(rule(css, dot)).toMatch(/shrink-0/)
        expect(rule(css, '.mp-metronome-beats')).toMatch(/flex-wrap/)
    })

    it('hides the spoken mark change from sight, not from screen readers', async () => {
        const css = await Bun.file(STYLES).text()
        expect(rule(css, '.mp-sr-only')).toMatch(/sr-only/)
    })
})
