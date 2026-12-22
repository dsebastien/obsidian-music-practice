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
                .map((match) => ({ selector: (match[1] ?? '').trim(), body: match[2] ?? '' }))
                .filter(({ selector }) => selector.includes('.cm-embed-block'))

        test('a block with a tab or score is not clipped', () => {
            const rule = blockRules().find(({ body }) => /contain:/.test(body))
            expect(rule?.body).toMatch(/overflow:\s*visible/)
            expect(rule?.body).toMatch(/contain:\s*none\s*!important/)
            // What `contain` gave besides the clip: a stacking context, margins kept inside.
            expect(rule?.body).toMatch(/isolation:\s*isolate/)
            expect(rule?.body).toMatch(/display:\s*flow-root/)
        })

        test('an open panel paints over the next lines and blocks', () => {
            const rule = blockRules().find(({ body }) => /z-index:/.test(body))
            expect(rule?.selector).toContain("[aria-expanded='true']")
        })

        test('no rule reaches a block without a tab or score', () => {
            const rules = blockRules()
            expect(rules.length).toBeGreaterThan(0)
            for (const { selector } of rules) {
                expect(selector).toMatch(
                    /\.cm-embed-block\.cm-preview-code-block:has\(\.mn-tab[ )]/
                )
            }
        })
    })
})
