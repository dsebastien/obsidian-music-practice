import { describe, expect, it } from 'bun:test'
import { createDefaultSettings } from '../types/plugin-settings.intf'
import { parseSetting, readSetting, validateSetting, writeSetting } from './setting-paths'

describe('setting paths', () => {
    const settings = createDefaultSettings()

    it('reads nested values and lists as text', () => {
        expect(readSetting(settings, 'rules.review.firstInterval')).toBe(3)
        expect(readSetting(settings, 'rules.plan.split')).toBe('15, 50, 20, 15')
        expect(readSetting(settings, 'rules.plan.warmUpKinds')).toBe('technique, exercise')
        expect(readSetting(settings, 'rubric.chord.slow')).toBe('Every string rings')
    })

    it('parses by the type of the default', () => {
        expect(parseSetting('rules.score.perUnlock', '4')).toEqual({ ok: true, value: 4 })
        expect(parseSetting('rules.plan.split', '10, 60, 20, 10')).toEqual({
            ok: true,
            value: [10, 60, 20, 10]
        })
        expect(parseSetting('rules.plan.split', '50, 50').ok).toBe(false)
        expect(parseSetting('rules.plan.warmUpKinds', 'scale, ,technique')).toEqual({
            ok: true,
            value: ['scale', 'technique']
        })
        expect(parseSetting('fields.lastPracticed', 'last_played')).toEqual({
            ok: true,
            value: 'last_played'
        })
        expect(parseSetting('nope', 1).ok).toBe(false)
    })

    it('checks the split, the level order and the review intervals', () => {
        expect(validateSetting(settings, 'rules.plan.split', '10, 60, 20, 10')).toBeUndefined()
        expect(validateSetting(settings, 'rules.plan.split', '10, 60, 20, 20')).toMatch(/100/)
        expect(validateSetting(settings, 'rules.levels.slow', 15)).toMatch(/increase/)
        expect(validateSetting(settings, 'rules.review.maxInterval', 2)).toMatch(/maximum/)
        expect(validateSetting(settings, 'rules.levels.mastered', 70)).toBeUndefined()
    })

    it('keeps the room and the amplifier in their ranges (music-notation #103)', () => {
        expect(validateSetting(settings, 'playback.roomLevel', 12.5)).toBeUndefined()
        expect(validateSetting(settings, 'playback.roomLevel', 0)).toBeUndefined()
        expect(validateSetting(settings, 'playback.roomLevel', 101)).toBeDefined()
        expect(validateSetting(settings, 'playback.roomLevel', -1)).toBeDefined()
        expect(validateSetting(settings, 'playback.roomLength', 1.2)).toBeUndefined()
        expect(validateSetting(settings, 'playback.roomLength', 0.1)).toBeDefined()
        expect(validateSetting(settings, 'playback.roomLength', 3.5)).toBeDefined()
        expect(validateSetting(settings, 'playback.ampDrive', 40)).toBeUndefined()
        expect(validateSetting(settings, 'playback.ampDrive', 12.5)).toBeDefined()
        expect(validateSetting(settings, 'playback.ampDrive', 101)).toBeDefined()
    })

    it('writes into a settings object', () => {
        const draft = createDefaultSettings()
        writeSetting(draft, 'local.levelNames.want', 'Wishlist')
        expect(draft.local.levelNames.want).toBe('Wishlist')
    })
})

describe('setting bounds', () => {
    const settings = createDefaultSettings()
    it('refuses zero divisors, fractional levels, empty and duplicate property names', () => {
        expect(parseSetting('rules.score.bpmGapDivisor', 0).ok).toBe(false)
        expect(parseSetting('rules.review.goodMultiplier', 0).ok).toBe(false)
        expect(parseSetting('rules.levels.slow', 30.5).ok).toBe(false)
        expect(parseSetting('fields.lastPracticed', '  ').ok).toBe(false)
        expect(parseSetting('rubric.chord.slow', '').ok).toBe(true)
        expect(validateSetting(settings, 'fields.bpmCurrent', 'bpm_target')).toMatch(
            /two properties/
        )
    })
})

describe('boolean settings', () => {
    it('parses switches and refuses anything else', () => {
        expect(parseSetting('notation.chord', false)).toEqual({ ok: true, value: false })
        expect(parseSetting('notation.chord', 'false').ok).toBe(false)
        expect(readSetting(createDefaultSettings(), 'notation.keyboard')).toBe(true)
    })
})

describe('layout settings', () => {
    it('accepts only the two orientations', () => {
        expect(parseSetting('notationLayout.chord', 'horizontal')).toEqual({
            ok: true,
            value: 'horizontal'
        })
        expect(parseSetting('notationLayout.keyboard', 'diagonal')).toEqual({
            ok: false,
            error: 'Choose vertical or horizontal.'
        })
        expect(parseSetting('notationLayout.leftHanded', true)).toEqual({ ok: true, value: true })
    })

    it('accepts only the three note namings', () => {
        expect(parseSetting('notationLayout.naming', 'solfege')).toEqual({
            ok: true,
            value: 'solfege'
        })
        expect(parseSetting('notationLayout.naming', 'french')).toEqual({
            ok: false,
            error: 'Choose letters, solfege or german.'
        })
    })
})

describe('play-along settings (#75)', () => {
    it('takes a pre-roll from 0 to 2 seconds, tenths allowed', () => {
        expect(parseSetting('playAlong.preRoll', '0.5')).toEqual({ ok: true, value: 0.5 })
        expect(parseSetting('playAlong.preRoll', 0)).toEqual({ ok: true, value: 0 })
        expect(parseSetting('playAlong.preRoll', 2.5).ok).toBe(false)
        expect(parseSetting('playAlong.preRoll', -0.1).ok).toBe(false)
        expect(parseSetting('playAlong.enabled', false)).toEqual({ ok: true, value: false })
    })
})

describe('note drill settings (#73)', () => {
    it('takes questions 1-100, a weak share 0-100 %, a streak 1-10 and a fast time 0.5-10 s', () => {
        expect(parseSetting('drills.questions', '30')).toEqual({ ok: true, value: 30 })
        expect(parseSetting('drills.questions', '0').ok).toBe(false)
        expect(parseSetting('drills.questions', '101').ok).toBe(false)
        expect(parseSetting('drills.weakShare', '0')).toEqual({ ok: true, value: 0 })
        expect(parseSetting('drills.weakShare', '101').ok).toBe(false)
        expect(parseSetting('drills.clearStreak', '1.5').ok).toBe(false)
        expect(parseSetting('drills.clearStreak', '11').ok).toBe(false)
        expect(parseSetting('drills.fastSeconds', '1.5')).toEqual({ ok: true, value: 1.5 })
        expect(parseSetting('drills.fastSeconds', '0.4').ok).toBe(false)
        expect(parseSetting('fields.drillStats', 'weak_spots')).toEqual({
            ok: true,
            value: 'weak_spots'
        })
    })
})

describe('diagram image settings (#51)', () => {
    it('takes an empty folder (the attachment location) and a vault folder in normal form', () => {
        expect(parseSetting('diagramImages.folder', '')).toEqual({ ok: true, value: '' })
        expect(parseSetting('diagramImages.folder', ' /Music/Images/ ')).toEqual({
            ok: true,
            value: 'Music/Images'
        })
    })

    it('refuses a folder outside the vault', () => {
        expect(parseSetting('diagramImages.folder', '../Images').ok).toBe(false)
    })

    it('reads the embed switch as on or off', () => {
        expect(parseSetting('diagramImages.embed', true)).toEqual({ ok: true, value: true })
        expect(parseSetting('diagramImages.embed', 'yes').ok).toBe(false)
    })
})

describe('metronome sound settings (#161)', () => {
    it('takes one of the sounds only', () => {
        expect(parseSetting('metronome.sound', 'cowbell')).toEqual({ ok: true, value: 'cowbell' })
        expect(parseSetting('metronome.sound', 'gong').ok).toBe(false)
    })

    it('takes the accent and subdivision shares from 0 to 1', () => {
        expect(parseSetting('metronome.accentVolume', '0.85')).toEqual({ ok: true, value: 0.85 })
        expect(parseSetting('metronome.subVolume', '1.2').ok).toBe(false)
        expect(parseSetting('metronome.subVolume', '-0.1').ok).toBe(false)
    })

    it('takes whole numbers of bars from 1 to 16 for the silent bars', () => {
        expect(parseSetting('metronome.playBars', '4')).toEqual({ ok: true, value: 4 })
        expect(parseSetting('metronome.muteBars', '0').ok).toBe(false)
        expect(parseSetting('metronome.muteBars', '17').ok).toBe(false)
        expect(parseSetting('metronome.playBars', '1.5').ok).toBe(false)
    })
})
