import { expect, it, mock } from 'bun:test'
import type { WorkspaceLeaf } from 'obsidian'
import type { PracticePanelDeps } from './practice-panel-view'

// The metronome's own part of the panel needs a real DOM.
void mock.module('./metronome-view', () => ({ renderMetronome: () => () => {} }))
const { PracticePanelView } = await import('./practice-panel-view')

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

/** An element that keeps its buttons in `made`, by class; the rest does nothing (no DOM here). */
class El {
    readonly clicks: (() => void)[] = []
    readonly dataset: Record<string, string> = {}
    constructor(private readonly made: Map<string, El>) {}
    createEl(_tag: string, options: { cls?: string } = {}): El {
        const el = new El(this.made)
        if (options.cls) this.made.set(options.cls, el)
        return el
    }
    createDiv(options?: { cls?: string }): El {
        return this.createEl('div', options)
    }
    addEventListener(type: string, listener: () => void): void {
        if (type === 'click') this.clicks.push(listener)
    }
    addClass(): void {}
    toggleClass(): void {}
    toggle(): void {}
    setText(): void {}
    empty(): void {}
}

it('Tune opens the tuner, and hands it its button for the focus (#49)', async () => {
    const made = new Map<string, El>()
    const tuned: unknown[] = []
    const win = fake<Window>({ setInterval: () => 1 })
    const view = new PracticePanelView(
        fake<WorkspaceLeaf>({}),
        fake<PracticePanelDeps>({
            list: () => [],
            items: () => [],
            timer: () => ({ startedAt: 0, pausedAt: 0, pausedMs: 0 }),
            tune: (opener: unknown) => tuned.push(opener),
            metronomeDeps: () => ({})
        })
    )
    Object.assign(view, { contentEl: new El(made), registerInterval: () => {} })
    const was = Object.getOwnPropertyDescriptor(globalThis, 'window')
    Object.defineProperty(globalThis, 'window', { value: win, configurable: true })
    try {
        await view.onOpen()
    } finally {
        if (was) Object.defineProperty(globalThis, 'window', was)
        else Reflect.deleteProperty(globalThis, 'window')
    }
    const tune = made.get('mp-panel-tune')!
    for (const click of tune.clicks) click()
    expect(tuned).toEqual([tune])
    await view.onClose()
})
