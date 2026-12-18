/**
 * Default layout of notation diagrams: orientation per kind of diagram, left-handed (#32), how
 * note names show, and how the root is marked.
 */
import type {
    LayoutDefaults,
    Naming,
    Orientation,
    RenderOptions,
    RootMark
} from '@dsebastien/music-notation'
import { t } from '../i18n/i18n'
import { libraryLanguage } from '../i18n/library-language'
import type { PlaybackSettings } from './playback'

/** How diagrams are drawn unless a block says otherwise (#32). */
export interface NotationLayout {
    /** Mirror guitar chord diagrams and fretboards. */
    leftHanded: boolean
    chord: Orientation
    fretboard: Orientation
    keyboard: Orientation
    /** How note names show (display only, music-notation #12). */
    naming: Naming
    /** The root by color only, or by color and a shape (music-notation #14). */
    rootMark: RootMark
}

/** The dropdown's labels for the root marks. */
export const ROOT_MARK_LABELS: Record<RootMark, string> = {
    get color() {
        return t('notation.rootMark.color')
    },
    get shape() {
        return t('notation.rootMark.shape')
    }
}

/** The render options the layout settings give the library. */
export type RenderDefaults = LayoutDefaults &
    Pick<RenderOptions, 'naming' | 'rootMark' | 'language'>

export const ORIENTATIONS: readonly Orientation[] = ['vertical', 'horizontal']

/**
 * The library's render defaults for the plugin's layout settings, and the language of the
 * blocks' own buttons and messages: Obsidian's (#112, music-notation #136).
 */
export function layoutDefaults(layout: NotationLayout): RenderDefaults {
    return {
        orientation: {
            chord: layout.chord,
            fretboard: layout.fretboard,
            keyboard: layout.keyboard
        },
        ...(layout.leftHanded ? { hand: 'left' as const } : {}),
        // English is the library's default: no option, so English output is unchanged.
        ...(libraryLanguage() !== 'en' ? { language: libraryLanguage() } : {}),
        // Letters are the library's default: no option, so letters output is unchanged.
        ...(layout.naming !== 'letters' ? { naming: layout.naming } : {}),
        // Color is the library's default: no option, so the output is unchanged.
        ...(layout.rootMark !== 'color' ? { rootMark: layout.rootMark } : {})
    }
}

/** What tabs and scores take from the settings when they are drawn. */
export interface TabDrawSettings {
    playback: Pick<PlaybackSettings, 'engine'>
    notationLayout: Pick<NotationLayout, 'leftHanded'>
}

/**
 * Whether the tabs and scores on screen are drawn again after a settings change (what plays
 * stops): their sound engine (#100), or Left-handed, which mirrors the fretboard that follows the
 * music (music-notation 0.29.0), as it redraws the diagrams.
 */
export const tabsRedrawn = (before: TabDrawSettings, after: TabDrawSettings): boolean =>
    before.playback.engine !== after.playback.engine ||
    before.notationLayout.leftHanded !== after.notationLayout.leftHanded
