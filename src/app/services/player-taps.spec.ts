import { describe, expect, it } from 'bun:test'
import {
    PLAYER_CONTROLS,
    isBlockButtonClick,
    isPlayerControlTap,
    keepReadingViewOnTaps,
    keepSourceHiddenOnClicks
} from './player-taps'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

/** An element whose `closest` finds `control` for the player selector, inside `block` or not. */
function setup(found: 'control' | 'none' | 'outside') {
    const control = fake<Element>({ nodeType: 1 })
    const target = fake<Element>({
        nodeType: 1,
        closest: (selector: string) =>
            selector === PLAYER_CONTROLS && found !== 'none' ? control : null
    })
    const block = fake<HTMLElement>({
        contains: (node: Node) => found === 'control' && node === fake<Node>(control)
    })
    return { target, block }
}

/** A pointerup: its pointer type and target, and whether its default action was cancelled. */
function pointerUp(pointerType: string, target: unknown) {
    const event = {
        pointerType,
        target,
        prevented: false,
        preventDefault: () => (event.prevented = true)
    }
    return event
}

describe('isPlayerControlTap', () => {
    it('is a tap of a finger on a control of a player in the block', () => {
        const { target, block } = setup('control')
        expect(isPlayerControlTap(fake(pointerUp('touch', target)), block)).toBe(true)
    })

    it('leaves the mouse and the pen alone (Obsidian counts only touches)', () => {
        const { target, block } = setup('control')
        expect(isPlayerControlTap(fake(pointerUp('mouse', target)), block)).toBe(false)
        expect(isPlayerControlTap(fake(pointerUp('pen', target)), block)).toBe(false)
    })

    it('leaves the music itself alone (no control around the target)', () => {
        const { target, block } = setup('none')
        expect(isPlayerControlTap(fake(pointerUp('touch', target)), block)).toBe(false)
    })

    it('leaves a control outside the block alone', () => {
        const { target, block } = setup('outside')
        expect(isPlayerControlTap(fake(pointerUp('touch', target)), block)).toBe(false)
    })

    it('leaves a target that is no element alone (a text node, the document)', () => {
        const { block } = setup('control')
        expect(isPlayerControlTap(fake(pointerUp('touch', null)), block)).toBe(false)
        expect(isPlayerControlTap(fake(pointerUp('touch', { nodeType: 3 })), block)).toBe(false)
    })

    it('leaves a target that is no element node alone, even with a closest (a text node)', () => {
        const { target, block } = setup('control')
        const text = fake<Node>({ nodeType: 3, closest: (s: string) => target.closest(s) })
        expect(isPlayerControlTap(fake(pointerUp('touch', text)), block)).toBe(false)
    })

    it('leaves a target without closest alone, even with an element node type', () => {
        const { block } = setup('control')
        expect(isPlayerControlTap(fake(pointerUp('touch', { nodeType: 1 })), block)).toBe(false)
    })
})

describe('PLAYER_CONTROLS', () => {
    it('names every bar and panel of a player, and the handles in the score', () => {
        const names = PLAYER_CONTROLS.split(',').map((s) => s.trim())
        for (const name of [
            // Every bar of the library: tabs and scores, diagrams, patterns, progressions, charts.
            '.mn-play',
            // A tab's area: the fretboard that follows, the position bar, the parts, the bar.
            '.mn-tab-bar-area',
            '.mn-tab-position',
            '.mn-tab-parts-list',
            '.mn-tab-neck',
            '.mn-settings-panel',
            '.mn-mixer-panel',
            // The loop range's handles, in the score.
            '.mn-tab-grip',
            // A text tab's buttons, and the play-along block's controls.
            '.mp-tab-actions',
            '.mp-playalong-main',
            '.mp-playalong-controls',
            '.mp-playalong-sections'
        ])
            expect(names).toContain(name)
        // The score itself keeps Obsidian's double tap.
        expect(names.some((n) => n.includes('surface'))).toBe(false)
    })

    it('names a playable diagram (chord, keyboard, fretboard): quick taps play it again', () => {
        const names = PLAYER_CONTROLS.split(',').map((s) => s.trim())
        expect(names).toContain('.mn-playable')
    })

    it("leaves the play-along's file name line out (no control there)", () => {
        const names = PLAYER_CONTROLS.split(',').map((s) => s.trim())
        expect(names.some((n) => n.startsWith('.mp-playalong-head'))).toBe(false)
        expect(names.some((n) => n.startsWith('.mp-playalong-name'))).toBe(false)
        expect(names).not.toContain('.mp-playalong')
    })
})

describe('keepReadingViewOnTaps', () => {
    it('cancels the pointerup of a tap on a control, which Obsidian then does not count', () => {
        const { target, block } = setup('control')
        const listeners: { el: unknown; type: string; fn: (e: PointerEvent) => void }[] = []
        keepReadingViewOnTaps(block, (el, type, fn) => listeners.push({ el, type, fn }))
        expect(listeners.map((l) => [l.el, l.type])).toEqual([[block, 'pointerup']])
        const tap = pointerUp('touch', target)
        listeners[0]!.fn(fake(tap))
        expect(tap.prevented).toBe(true)
    })

    it('lets the other pointerups through', () => {
        const listeners: ((e: PointerEvent) => void)[] = []
        const music = setup('none')
        keepReadingViewOnTaps(music.block, (_el, _type, fn) => listeners.push(fn))
        const tap = pointerUp('touch', music.target)
        listeners[0]!(fake(tap))
        expect(tap.prevented).toBe(false)
        const control = setup('control')
        keepReadingViewOnTaps(control.block, (_el, _type, fn) => listeners.push(fn))
        const click = pointerUp('mouse', control.target)
        listeners[1]!(fake(click))
        expect(click.prevented).toBe(false)
    })
})

describe('Clicks on the buttons of a tab block keep live preview on the music', () => {
    /** A click on `target`, and whether its default action was cancelled. */
    function click(target: unknown) {
        const event = { target, prevented: false, preventDefault: () => (event.prevented = true) }
        return event
    }

    /** A block holding `button`, and a target inside that button (its icon). */
    function setup(inBlock = true) {
        const button = fake<Element>({ nodeType: 1 })
        const icon = fake<Element>({
            nodeType: 1,
            closest: (selector: string) => (selector === 'button' ? button : null)
        })
        const block = fake<HTMLElement>({
            contains: (node: Node) => inBlock && node === fake<Node>(button)
        })
        return { icon, block }
    }

    it('cancels the default action of a click on a button of the block, by the user or by code', () => {
        const { icon, block } = setup()
        expect(isBlockButtonClick(fake(click(icon)), block)).toBe(true)
        const listeners: { type: string; run: (event: MouseEvent) => void; capture: boolean }[] = []
        keepSourceHiddenOnClicks(block, (_el, type, run, options) =>
            listeners.push({ type, run, capture: options.capture })
        )
        const event = click(icon)
        for (const { run } of listeners) run(fake(event))
        // On the way in: Keep draws a new block within the click, and the old one's listeners go.
        expect(listeners.map((l) => [l.type, l.capture])).toEqual([['click', true]])
        expect(event.prevented).toBe(true)
    })

    it('leaves a click outside its buttons alone (the music, the text)', () => {
        const { block } = setup()
        const text = fake<Element>({ nodeType: 1, closest: () => null })
        expect(isBlockButtonClick(fake(click(text)), block)).toBe(false)
        expect(isBlockButtonClick(fake(click(null)), block)).toBe(false)
        expect(isBlockButtonClick(fake(click(setup(false).icon)), setup(false).block)).toBe(false)
    })
})
