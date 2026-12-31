/** Calls from the audio clock, and sources that stop at once: what the metronome runs on (#169). */

/** A call that the audio clock makes. */
export interface Wake {
    at: number
    cancel(): void
}

/**
 * Calls `run` at `at` on the audio clock: a silent source ends then, and the audio thread says so.
 * A hidden window slows the page's timers, not this. Null where the browser has no such node.
 */
export function wakeAt(context: AudioContext, at: number, run: () => void): Wake | null {
    if (typeof context.createConstantSource !== 'function') return null
    const node = context.createConstantSource()
    // Its default is 1: full scale, to the speakers.
    node.offset.value = 0
    // A source that leads nowhere is not sure to run.
    node.connect(context.destination)
    node.onended = run
    node.start()
    node.stop(at)
    const cancel = (): void => {
        node.onended = null
        silence([node])
    }
    return { at, cancel }
}

/** Stops sources at once, also those that did not start yet: they never sound then. */
export function silence(nodes: readonly AudioScheduledSourceNode[]): void {
    for (const node of nodes) {
        try {
            node.stop(0)
        } catch {
            // Already stopped.
        }
    }
}
