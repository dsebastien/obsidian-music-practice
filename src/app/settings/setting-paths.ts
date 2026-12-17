import { t } from '../i18n/i18n'
import { DEFAULT_SETTINGS } from '../types/plugin-settings.intf'
import type { PluginSettings } from '../types/plugin-settings.intf'
import { NAMINGS, ROOT_MARKS } from '@dsebastien/music-notation'
import { ORIENTATIONS } from '../domain/notation-layout'
import { GUITAR_SOUNDS, PLAYBACK_ENGINES } from '../domain/playback'
import { parseImageFolder } from '../domain/diagram-images'
import { CLICK_SOUNDS, MAX_GAP_BARS } from '../domain/metronome'

/**
 * Settings controls are keyed by their path in the settings ("rules.review.firstInterval"). The
 * default at that path decides how a control value is read and parsed: numbers stay numbers,
 * lists are edited as comma-separated text ("15, 50, 20, 15").
 */

type Tree = Record<string, unknown>

export function getPath(tree: unknown, key: string): unknown {
    return key
        .split('.')
        .reduce<unknown>(
            (node, part) => (node && typeof node === 'object' ? (node as Tree)[part] : undefined),
            tree
        )
}

function setPath(tree: object, key: string, value: unknown): void {
    const parts = key.split('.')
    const last = parts.pop()!
    let node = tree as Tree
    for (const part of parts) node = node[part] as Tree
    node[last] = value
}

/** The control value for a key: lists as comma-separated text, everything else as stored. */
export function readSetting(settings: PluginSettings, key: string): unknown {
    const value = getPath(settings, key)
    return Array.isArray(value) ? value.join(', ') : value
}

export type Parsed = { ok: true; value: unknown } | { ok: false; error: string }

/** Numbers that must be whole, and their minimum (divisors, multipliers and counts can't be 0). */
const MINIMUMS: Record<string, { min: number; integer: boolean }> = {
    'defaultPlanMinutes': { min: 5, integer: true },
    'rules.review.firstInterval': { min: 1, integer: true },
    'rules.review.maxInterval': { min: 1, integer: true },
    'rules.review.goodMultiplier': { min: 1, integer: false },
    'rules.review.dueSoonMaxDays': { min: 0, integer: true },
    'rules.review.dueSoonDivisor': { min: 1, integer: false },
    'rules.score.priorityTbd': { min: 1, integer: true },
    'rules.score.stalenessMaxDays': { min: 1, integer: true },
    'rules.score.stalenessIntervalCap': { min: 0.1, integer: false },
    'rules.score.bpmGapDivisor': { min: 0.1, integer: false },
    'rules.score.maxUnlocks': { min: 0, integer: true },
    'rules.plan.minMinutesPerItem': { min: 1, integer: true },
    'rules.plan.maxItemsPerBlock': { min: 1, integer: true },
    'local.topPriority': { min: 0, integer: true },
    'metronome.beatsPerBar': { min: 2, integer: true },
    'metronome.subdivision': { min: 1, integer: true },
    'metronome.volume': { min: 0, integer: false },
    'metronome.trainerStep': { min: 1, integer: true },
    'metronome.trainerBars': { min: 1, integer: true },
    'metronome.countInBars': { min: 0, integer: true },
    'metronome.accentVolume': { min: 0, integer: false },
    'metronome.subVolume': { min: 0, integer: false },
    'metronome.playBars': { min: 1, integer: true },
    'metronome.muteBars': { min: 1, integer: true },
    'drillSeconds': { min: 10, integer: true },
    'drills.questions': { min: 1, integer: true },
    'drills.weakShare': { min: 0, integer: true },
    'drills.clearStreak': { min: 1, integer: true },
    'drills.fastSeconds': { min: 0.5, integer: false },
    'drills.earFastSeconds': { min: 0.5, integer: false },
    'playback.volume': { min: 0, integer: true },
    'playback.bpm': { min: 20, integer: true },
    'playback.strum': { min: 0, integer: true },
    'playback.roomLevel': { min: 0, integer: false },
    'playback.roomLength': { min: 0.2, integer: false },
    'playback.ampDrive': { min: 0, integer: true },
    'playAlong.preRoll': { min: 0, integer: false }
}

/** Upper bounds, for the settings that have one. */
const MAXIMUMS: Record<string, number> = {
    'metronome.beatsPerBar': 12,
    'metronome.subdivision': 4,
    'metronome.volume': 1,
    'metronome.trainerStep': 50,
    'metronome.trainerBars': 64,
    'metronome.countInBars': 4,
    'metronome.accentVolume': 1,
    'metronome.subVolume': 1,
    'metronome.playBars': MAX_GAP_BARS,
    'metronome.muteBars': MAX_GAP_BARS,
    'drillSeconds': 600,
    'drills.questions': 100,
    'drills.weakShare': 100,
    'drills.clearStreak': 10,
    'drills.fastSeconds': 10,
    'drills.earFastSeconds': 20,
    'playback.volume': 100,
    'playback.bpm': 240,
    'playback.strum': 200,
    'playback.roomLevel': 100,
    'playback.roomLength': 3,
    'playback.ampDrive': 100,
    'playAlong.preRoll': 2
}

/** Text settings that may be left empty; every other text setting needs a value. */
const OPTIONAL_TEXT =
    /^(rubric\.|local\.(startedField|masteredField|sessionTemplate|sessionSuffix)$|diagramImages\.folder$)/

/** Values in words: "a or b", "a, b or c". */
const inWords = (values: readonly string[]): string =>
    values.length < 3
        ? t('settings.words.or2', { a: values[0] ?? '', b: values[1] ?? '' })
        : t('settings.words.orMore', {
              list: values.slice(0, -1).join(', '),
              last: values.at(-1) ?? ''
          })

/** Text settings limited to a few values (dropdowns). */
const CHOICES: Record<string, readonly string[]> = {
    'notationLayout.chord': ORIENTATIONS,
    'notationLayout.fretboard': ORIENTATIONS,
    'notationLayout.keyboard': ORIENTATIONS,
    'notationLayout.naming': NAMINGS,
    'notationLayout.rootMark': ROOT_MARKS,
    'playback.engine': PLAYBACK_ENGINES,
    'playback.guitar': GUITAR_SOUNDS,
    'metronome.sound': CLICK_SOUNDS
}

/** Parse a control value by the type of the default at its path. */
export function parseSetting(key: string, raw: unknown): Parsed {
    const def = getPath(DEFAULT_SETTINGS, key)
    if (def === undefined) return { ok: false, error: t('settings.error.unknown', { key }) }
    if (typeof def === 'boolean') {
        return typeof raw === 'boolean'
            ? { ok: true, value: raw }
            : { ok: false, error: t('settings.error.onOff') }
    }
    if (typeof def === 'number') {
        const n = typeof raw === 'number' ? raw : Number(raw)
        const bound = MINIMUMS[key] ?? { min: 0, integer: key.startsWith('rules.levels.') }
        if (!Number.isFinite(n) || n < bound.min)
            return { ok: false, error: t('settings.error.minNumber', { min: bound.min }) }
        if (bound.integer && !Number.isInteger(n))
            return { ok: false, error: t('settings.error.whole') }
        const max = MAXIMUMS[key]
        if (max !== undefined && n > max)
            return { ok: false, error: t('settings.error.atMost', { max }) }
        return { ok: true, value: n }
    }
    if (typeof def === 'string') {
        if (typeof raw !== 'string') return { ok: false, error: t('settings.error.text') }
        const text = raw.trim()
        const choices = CHOICES[key]
        if (choices && !choices.includes(text))
            return { ok: false, error: t('settings.error.choose', { values: inWords(choices) }) }
        if (!text && !OPTIONAL_TEXT.test(key))
            return { ok: false, error: t('settings.error.needsValue') }
        if (key === 'diagramImages.folder') return parseImageFolder(text)
        return { ok: true, value: text }
    }
    if (Array.isArray(def)) {
        const parts = (typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw) : '')
            .split(',')
            .map((p) => p.trim())
            .filter((p) => p.length > 0)
        if (typeof def[0] === 'number') {
            const numbers = parts.map(Number)
            if (numbers.length !== def.length || numbers.some((n) => !Number.isFinite(n) || n < 0))
                return { ok: false, error: t('settings.error.numberList', { count: def.length }) }
            return { ok: true, value: numbers }
        }
        return parts.length
            ? { ok: true, value: parts }
            : { ok: false, error: t('settings.error.atLeastOne') }
    }
    return { ok: false, error: t('settings.error.notEditable', { key }) }
}

const LEVEL_KEYS = ['want', 'learning', 'slow', 'tempo', 'rusty', 'mastered'] as const

/** Checks across fields, on the settings as they would be after the change. Undefined when valid. */
export function crossCheck(next: PluginSettings): string | undefined {
    const split = next.rules.plan.split
    if (split.reduce((a, b) => a + b, 0) !== 100) return t('settings.error.splitTotal')
    const levels = LEVEL_KEYS.map((k) => next.rules.levels[k])
    if (levels.some((n, i) => i > 0 && n <= levels[i - 1]!))
        return t('settings.error.levelsIncrease')
    if (
        next.rules.review.firstInterval < 1 ||
        next.rules.review.maxInterval < next.rules.review.firstInterval
    )
        return t('settings.error.reviewInterval')
    const names = Object.values(next.fields).map((n) => String(n).trim())
    if (names.some((n) => !n)) return t('settings.error.fieldEmpty')
    const dupe = names.find((n, i) => names.indexOf(n) !== i)
    if (dupe) return t('settings.error.fieldDuplicate', { name: dupe })
    return undefined
}

/** Validate a control value against its type and the cross-field rules; the error, or undefined. */
export function validateSetting(
    settings: PluginSettings,
    key: string,
    raw: unknown
): string | undefined {
    const parsed = parseSetting(key, raw)
    if (!parsed.ok) return parsed.error
    const next = structuredClone(settings)
    setPath(next, key, parsed.value)
    return crossCheck(next)
}

/** Write a parsed value into a settings draft (Immer). */
export function writeSetting(draft: PluginSettings, key: string, value: unknown): void {
    setPath(draft, key, value)
}
