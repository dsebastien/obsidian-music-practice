import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { $ } from 'bun'
import { PLUGIN_ID, STYLES_SRC } from './build'

// Class prefixes owned by this plugin.
const OWN_PREFIXES = ['mp-', 'mn-', `${PLUGIN_ID}-`]

// Shared with the sibling plugins, so these two carry no plugin prefix.
const SHARED_CLASSES = ['.settings-stack', '.support-header-margin']

function isOwnSelector(selector: string): boolean {
    return (
        // Nested in a rule of the plugin.
        selector.startsWith('&') ||
        // A step of an animation.
        /^(from|to|[\d.]+%)$/.test(selector) ||
        SHARED_CLASSES.includes(selector) ||
        OWN_PREFIXES.some((prefix) => selector.includes(`.${prefix}`))
    )
}

// The hover rule that hides the overflow of an editor block, as Obsidian 1.16.2 writes it.
const OBSIDIAN_HOVER_RULE =
    '.markdown-source-view.mod-cm6 .cm-embed-block:not(.cm-table-widget, .cm-lang-base):hover'

/** The selectors of a list, split at the commas outside brackets. */
function selectorsOf(list: string): string[] {
    const selectors = ['']
    let depth = 0
    for (const char of list) {
        if (char === '(' || char === '[') depth++
        if (char === ')' || char === ']') depth--
        if (char === ',' && depth === 0) selectors.push('')
        else selectors[selectors.length - 1] += char
    }
    return selectors.map((selector) => selector.trim().replace(/\s+/g, ' '))
}

/** Specificity as one number: ids, then classes, attributes and states, then elements. */
function specificity(selector: string): number {
    let total = 0
    // The innermost brackets first: `:where()` counts nothing, `:is()`, `:not()` and `:has()`
    // count as their strongest argument.
    const functional = /:(where|is|not|has)\(([^()]*)\)/
    let rest = selector.replace(/\[[^\]]*\]/g, '.attribute')
    for (let match = functional.exec(rest); match; match = functional.exec(rest)) {
        if (match[1] !== 'where') {
            total += Math.max(...selectorsOf(match[2] ?? '').map(specificity))
        }
        rest = rest.replace(functional, '')
    }
    const count = (pattern: RegExp): number => {
        const found = rest.match(pattern)?.length ?? 0
        rest = rest.replace(pattern, ' ')
        return found
    }
    const ids = count(/#[\w-]+/g)
    const pseudoElements = count(/::[\w-]+/g)
    const classes = count(/[.:][\w-]+/g)
    return total + ids * 10_000 + classes * 100 + pseudoElements + count(/[a-z][\w-]*/gi)
}

/**
 * Obsidian loads a plugin's stylesheet into the whole app, so every rule in it
 * must target an element of this plugin. Tailwind's reset (Preflight) removes
 * the list markers from the PDF export of every note.
 */
describe('built stylesheet', () => {
    let outDir = ''
    let css = ''

    beforeAll(async () => {
        outDir = await mkdtemp(join(tmpdir(), `${PLUGIN_ID}-styles-`))
        const outFile = join(outDir, 'styles.css')
        await $`bunx @tailwindcss/cli -i ${STYLES_SRC} -o ${outFile}`.quiet()
        css = await Bun.file(outFile).text()
    }, 60_000)

    afterAll(async () => {
        await rm(outDir, { recursive: true, force: true })
    })

    test('does not contain the Tailwind reset', () => {
        expect(/@layer base\s*\{/.test(css)).toBe(false)
    })

    test('targets only elements of this plugin', () => {
        // Tailwind's `@layer properties` fallback only declares its own
        // `--tw-*` variables on `*`, so it styles nothing.
        const rules = css
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/@layer properties\s*\{[\s\S]*?\n\}/g, '')
        const selectors = [...rules.matchAll(/([^{};]+)\{/g)]
            .map((match) => (match[1] ?? '').trim())
            .filter((selector) => !selector.startsWith('@'))
            // Commas inside `:is(...)` do not separate selectors.
            .flatMap((selector) => selector.split(/,(?![^(]*\))/))
            .map((selector) => selector.trim())

        expect(selectors.length).toBeGreaterThan(0)
        expect(selectors.filter((selector) => !isOwnSelector(selector))).toEqual([])
    })

    // Obsidian clips a block of the editor (`contain: paint !important`, and `overflow: hidden`
    // under the mouse): the sticky bar of a long tab jumped, its panels were cut (#176).
    describe('live preview blocks', () => {
        const blockRules = () =>
            [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{([^{}]*)\}/g)]
                .map((match) => ({
                    selectors: selectorsOf(match[1] ?? ''),
                    body: match[2] ?? ''
                }))
                .filter(({ selectors }) => selectors.some((it) => /\.cm-/.test(it)))

        test('a block with a tab or score is not clipped, a stronger hover rule included', () => {
            const rule = blockRules().find(({ body }) => /contain:/.test(body))
            // A theme's hover rule can be stronger than Obsidian's.
            expect(rule?.body).toMatch(/overflow:\s*visible\s*!important/)
            expect(rule?.body).toMatch(/contain:\s*none\s*!important/)
            // What `contain` gave besides the clip: a stacking context, margins kept inside.
            expect(rule?.body).toMatch(/isolation:\s*isolate/)
            expect(rule?.body).toMatch(/display:\s*flow-root/)
        })

        test('an open panel paints over the next lines and blocks', () => {
            const rule = blockRules().find(({ body }) => /z-index:/.test(body))
            expect(Number(/z-index:\s*(-?\d+)/.exec(rule?.body ?? '')?.[1])).toBeGreaterThan(0)
            for (const selector of rule?.selectors ?? []) {
                // The panel's button, not any other thing that unfolds in the block.
                expect(selector).toMatch(
                    /:has\(\.mn-tab \[aria-haspopup\]\[aria-expanded='true'\]\)$/
                )
            }
        })

        test('each selector reaches a block with a tab or score, and no other', () => {
            const selectors = blockRules().flatMap((rule) => rule.selectors)
            expect(selectors.length).toBeGreaterThan(0)
            for (const selector of selectors) {
                expect(selector).toMatch(
                    /\.cm-embed-block\.cm-preview-code-block:has\(\.mn-tab(?: [^()]*)?\)$/
                )
            }
        })

        test("each selector outranks Obsidian's hover rule", () => {
            expect(specificity(OBSIDIAN_HOVER_RULE)).toBe(500)
            for (const selector of blockRules().flatMap((rule) => rule.selectors)) {
                expect(specificity(selector)).toBeGreaterThan(specificity(OBSIDIAN_HOVER_RULE))
            }
        })
    })
})
