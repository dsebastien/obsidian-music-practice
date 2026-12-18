/**
 * The controls of a plain-text tab drawn as tablature (#84): **Text** in the player bar shows the
 * block as written, **Show as tab** goes back, **Edit as alphaTex** converts it in its note (#60),
 * and the bar says the rhythm is guessed. Made with Obsidian's element helpers, in the block's
 * own document (popout windows).
 */
import { t } from '../i18n/i18n'
import { leaveFullScreen, refocusWhenBack } from './full-screen'

/**
 * The attribute that makes the library close its settings panel on a click of a button the app
 * put in it, before the button's own handler (music-notation 0.28.1, #201: `CLOSE_SETTINGS`,
 * not exported). It closes also on a touch tap that gives no focus and in a window without the
 * focus, where the panel's focusout close never runs.
 */
export const CLOSE_SETTINGS = 'data-mn-close-settings'

export interface TextTabViewOptions {
    /** The block's text, as written. */
    text: string
    language: string
    /** Converts the block into alphaTex in its note; null when it can't (a canvas card). */
    edit: (() => void) | null
    /** Whether the tablature was drawn: else the text shows, with no way back. */
    drawn: boolean
    /** Called when the text shows (true) or the tablature (false). */
    onShow?: (text: boolean) => void
    /**
     * Closes whichever panel of the bar is open, Settings or Tracks (music-notation 0.29.0,
     * `closePanels()`), on a click of **Text**: `CLOSE_SETTINGS` closes only the panel Text is
     * in, and a Tracks panel would stay open, hidden with the drawing.
     */
    closePanels?: () => void
}

export interface TextTabView {
    /**
     * Shows the text (true) or the tablature (false). The drawing leaves the library's full
     * screen first, when it is in it; in the browser's mode, the text waits until it has left.
     */
    show(text: boolean): void
    /** Whether the text shows. */
    readonly showingText: boolean
    /** Removes the text panel (the block is drawn again). */
    remove(): void
}

/** A button in `parent` that keeps its clicks: in live preview, a click on a block opens its source. */
function button(parent: HTMLElement, cls: string, text: string, run: () => void): HTMLElement {
    const b = parent.createEl('button', { cls, text, attr: { type: 'button' } })
    b.addEventListener('mousedown', (event) => event.stopPropagation())
    b.addEventListener('click', (event) => {
        event.preventDefault()
        event.stopPropagation()
        run()
    })
    return b
}

/**
 * Adds the text tab controls around `el`, the drawn block (the library's `.mn-tab`): the text
 * panel after it, and in its player bar **Text** (in the view control), the guessed rhythm
 * note and **Edit as alphaTex**.
 */
export function textTabView(el: HTMLElement, options: TextTabViewOptions): TextTabView {
    const panel = (el.parentElement ?? el).createDiv({ cls: 'mp-tab-text' })
    el.insertAdjacentElement('afterend', panel)
    panel
        .createEl('pre')
        .createEl('code', { cls: `language-${options.language}`, text: options.text })
    const actions = panel.createDiv({ cls: 'mp-tab-actions' })
    let showingText = false
    let showTab: HTMLElement | null = null
    let showText: HTMLElement | null = null
    const bar = options.drawn ? el.querySelector<HTMLElement>('.mn-tab-bar') : null
    /**
     * `focus`: from a click on **Text** or **Show as tab**, which hide themselves. The focus goes
     * to a control that shows before the one that had it hides: a hidden button would keep it out
     * of reach of the keys (the library closes its settings panel on a click of **Text**, but
     * chooses no new place for the focus).
     * **Text** gives it to **Show as tab**; **Show as tab** to the bar's Settings button (#165),
     * else to **Text** (a bar without Settings: drums).
     * `left`: the drawing has just left full screen; the window is resizing, and the note may lay
     * its sections out again (see `refocusWhenBack`).
     */
    const swap = (text: boolean, focus: boolean, left = false) => {
        showingText = text
        if (text) panel.toggle(true)
        else el.toggle(true)
        if (focus) {
            const target = text
                ? showTab
                : (bar?.querySelector<HTMLElement>('.mn-settings-button') ?? showText)
            target?.focus({ preventScroll: true })
            if (target && left) refocusWhenBack(target)
        }
        if (text) el.toggle(false)
        else panel.toggle(false)
        options.onShow?.(text)
    }
    /**
     * The text replaces the drawing, which may be in full screen (**Text** is in its settings
     * panel there), in either of the library's modes: full screen ends first, through the
     * library's own button. Else the hidden block would keep the window in the browser's full
     * screen, with nothing that responds, or stay in the library's covering mode, with its
     * placeholder and its Space key (see `leaveFullScreen`).
     */
    const show = (text: boolean, focus = false) => {
        if (text) leaveFullScreen(el, (left) => swap(true, focus, left))
        else swap(false, focus)
    }
    if (options.drawn)
        showTab = button(actions, 'mp-tab-show-tab', t('texttab.showAsTab'), () =>
            show(false, true)
        )
    const edit = options.edit
    if (edit) button(actions, 'mp-tab-convert', t('texttab.editAlphaTex'), edit)

    if (bar) {
        const text = button(bar, 'mp-tab-show-text', t('texttab.text'), () => {
            options.closePanels?.()
            show(true, true)
        })
        showText = text
        text.title = t('texttab.textTitle')
        // The library closes its panel first; the handler then moves the focus to Show as tab.
        text.setAttribute(CLOSE_SETTINGS, '')
        // With the views (Tab, Score, Both, Text), before Keep this view: in the settings panel
        // since music-notation 0.28.0.
        const views = bar.querySelector('.mn-tab-views')
        views?.insertBefore(text, views.querySelector('.mn-tab-keep'))
        bar.createSpan({ cls: 'mp-tab-guessed', text: t('texttab.guessed') })
        if (edit)
            button(bar, 'mp-tab-edit', t('texttab.editAlphaTex'), edit).title =
                t('texttab.editTitle')
    }
    showingText = !options.drawn
    panel.toggle(showingText)
    el.toggle(!showingText)
    return {
        show,
        get showingText() {
            return showingText
        },
        remove: () => panel.remove()
    }
}
