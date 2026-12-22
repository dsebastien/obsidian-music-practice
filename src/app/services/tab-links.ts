/**
 * What the plugin gives the library for one tab drawing (its volume, its files, Keep), in a form
 * that can be taken back. Chromium keeps an AudioContext that played through an AudioWorklet until
 * its page goes, closed or not, and with it the library's tab and every function the tab was
 * given: each tab that had played kept the whole turned off plugin in memory (#165).
 */
export class TabLinks {
    private readonly cuts: (() => void)[] = []

    /** `run` for the library to call; once cut, it holds nothing and gives `after`. */
    give<A extends unknown[], R>(run: (...args: A) => R, after: R): (...args: A) => R {
        const link = linkTo(run, after)
        this.cuts.push(link.cut)
        return link.call
    }

    /** The drawing is dropped: nothing it was given leads to the plugin any more. */
    cut(): void {
        for (const cut of this.cuts.splice(0)) cut()
    }
}

/** On its own, so that the function given out closes over nothing but the link. */
function linkTo<A extends unknown[], R>(run: (...args: A) => R, after: R) {
    let to: ((...args: A) => R) | null = run
    return {
        call: (...args: A): R => (to ? to(...args) : after),
        cut: () => void (to = null)
    }
}
