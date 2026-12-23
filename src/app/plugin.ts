import {
    MarkdownView,
    Menu,
    Notice,
    Platform,
    Plugin,
    debounce,
    normalizePath,
    requestUrl,
    setIcon
} from 'obsidian'
import { initLanguage } from './i18n/init'
import { t, tn } from './i18n/i18n'
import type { Editor, TFile } from 'obsidian'
import { createDefaultSettings, settingsFrom } from './types/plugin-settings.intf'
import type { PluginSettings } from './types/plugin-settings.intf'
import { MusicPracticeSettingTab } from './settings/settings-tab'
import { crossCheck } from './settings/setting-paths'
import { log } from '../utils/log'
import { registerProtocolHandler } from './protocol-handler'
import { claimInstance, releaseInstance } from './single-instance'
import { registerWhatsNewView } from './whats-new'
import { produce } from 'immer'
import type { Draft } from 'immer'
import { NoteModelService } from './services/note-model.service'
import type { NoteModelSource } from './services/note-model.service'
import { ItemRepository } from './services/item-repository'
import {
    onStarterKitNoteTypesChanged,
    resolveNoteTypeAffixes
} from './services/starter-kit.service'
import { PracticeNextModal } from './ui/practice-next-modal'
import { PracticePlanModal } from './ui/practice-plan-modal'
import { PracticeLogService } from './services/practice-log.service'
import { withKapFieldNames } from './services/kanban-action-planner.service'
import { LogPracticeModal } from './ui/log-practice-modal'
import type { LogPracticePreset } from './ui/log-practice-modal'
import { MasteryModal } from './ui/mastery-modal'
import { AddNoteModal } from './ui/add-note-modal'
import { NoteCreatorService } from './services/note-creator.service'
import { createApi } from './api'
import type { MusicPracticeApi } from './api'
import { BpmModal } from './ui/bpm-modal'
import { isoDate } from './domain/dates'
import type { LearningType, NoteModel } from './domain/note-model'
import type { FieldNames } from './domain/fields'
import type { PracticeRules } from './domain/rules'
import type { LocalModelSettings } from './domain/local-model'
import {
    clockTime,
    discardTimerMessage,
    formatDuration,
    formatElapsed,
    LONG_TIMER_MS,
    staleTimerLabel,
    timerAge,
    timerElapsed,
    timerMinutes,
    timerRunningMessage
} from './domain/timer'
import type { TimerState } from './domain/timer'
import { BLOCK_LANGUAGES, NotationBlocks, processorExists } from './services/notation.service'
import { noteCodeBlocks } from './services/block-holder'
import { DiagramImages } from './services/diagram-images.service'
import { editorSection } from './services/editor-section'
import { PlayAlongBlocks } from './services/playalong.service'
import type { PlayAlongDeps } from './services/playalong.service'
import { mountPlayAlong, showPlayAlongMessage } from './ui/playalong-view'
import { leaveFullScreen } from './ui/full-screen'
import { askSectionName } from './ui/section-name-modal'
import { PLAYALONG_LANGUAGE } from './domain/playalong'
import type { BlockLanguage } from './services/notation.service'
import { AlphaTabRuntime } from './services/alphatab.service'
import { SoundPackService } from './services/sound-pack.service'
import { hexOf } from './domain/sound-pack'
import { ImportService, TAB_STARTER, fenced, insertBlock } from './services/import.service'
import type { PreparedScore } from './services/import.service'
import {
    TextTabConverter,
    blockAt,
    convertible,
    editBlock,
    noteTextOf
} from './services/text-tab.service'
import { PasteImportModal, ScoreImportModeModal } from './ui/import-modals'
import { chordSheetToChordPro, textTabToAlphaTex } from '@dsebastien/music-notation/tab'
import {
    DEFAULT_STRUM,
    drawnPlaybackChanged,
    guitarOf,
    guitarPlayer,
    playEffects,
    libraryEngine,
    noteGuitar,
    playOptions,
    strumOption,
    volumeChange,
    volumeOf
} from './domain/playback'
import type { GuitarSound } from './domain/playback'
import type { NotePlayer, PlayOptions, RenderOptions } from '@dsebastien/music-notation'
import { printTab } from '@dsebastien/music-notation/tab'
import type { TabResult } from '@dsebastien/music-notation/tab'
import type { NoteContext } from './services/notation.service'
import type { UndoResult } from './services/practice-log.service'
import { mergeChanges } from './domain/undo'
import type { UndoRecord } from './domain/undo'
import type { LowerDecision } from './domain/activity-time'
import { Metronome } from './services/metronome.service'
import { libraryClick } from './services/library-click'
import { BackingTrack } from './services/backing.service'
import { BackingModal } from './ui/backing-modal'
import { saveBpmOnBars } from './ui/save-bpm-bar'
import type { LinkedPattern } from './ui/backing-modal'
import {
    chartBacking,
    chordsBacking,
    progressionBacking,
    progressionFences,
    type BackingSource
} from './domain/backing'
import type { ItemMeter, MetronomeItem } from './services/metronome.service'
import { drillCountIn, meterLabel, meterOf } from './domain/metronome'
import { parseUriRequest, URI_HANDLER } from './domain/uri'
import { MetronomeModal } from './ui/metronome-view'
import type { MetronomeViewDeps } from './ui/metronome-view'
import { PRACTICE_PANEL_VIEW, PracticePanelView } from './ui/practice-panel-view'
import { confirm } from './ui/confirm-modal'
import { DrillModal } from './ui/drill-modal'
import { DrillService } from './services/drill.service'
import { NoteDrillService } from './services/note-drill.service'
import { NoteDrillModal } from './ui/note-drill-modal'
import { pianoKeys, type DrillKind, type DrillSetting } from './domain/note-drill'
import { VoicingNotesService } from './services/voicing-notes.service'
import { VoicingsModal } from './ui/voicings-modal'
import { TriadsModal } from './ui/triads-modal'
import { ProgressionModal, TransitionModal } from './ui/transitions-modal'
import type { HeldChord } from './ui/transitions-modal'
import { progressionOf } from './domain/progression'
import { practiceBlockSource, strumSource } from './domain/practice-blocks'
import {
    defaultPosition,
    exerciseBlock,
    exercisePositions,
    exerciseSubject,
    exerciseTempo,
    playedBpm,
    tabSpeed
} from './domain/exercise'
import type { ExerciseSubject } from './domain/exercise'
import { ExerciseModal } from './ui/exercise-modal'
import { pieceChords, pieceKey } from './domain/piece-key'
import { PieceKeyModal } from './ui/piece-key-modal'
import { chordChanges, easiestFrets, rankChanges } from './domain/chart-changes'
import { ChartChangesModal } from './ui/chart-changes-modal'
import type { TriadPick } from './ui/triads-modal'
import { triadTitle } from './domain/triads'
import type { StringSet } from './domain/triads'
import { fretsOfProperty } from './domain/voicings'
import type { DrillPair } from './domain/drill'
import {
    blockFromProperties,
    chooseEngine,
    lightPlayer,
    renderBlock,
    sequenceOf
} from '@dsebastien/music-notation'
import { lookupGuitarVoicing } from '@dsebastien/music-notation/voicings'
import type { PracticePanelDeps } from './ui/practice-panel-view'
import { toLog, withPaths } from './domain/panel'
import type { PanelItem } from './domain/panel'
import { learningTypeOf } from './domain/item-reader'
import { safeTitle } from './domain/chord'
import { propertyNamesOf, chordFromNotes, formatFrets, withAlias } from './domain/notation-note'
import { ChooseChordModal } from './ui/choose-chord-modal'
import {
    parseChord,
    parseFingers,
    parseFrets,
    pianoVoicing,
    readChord
} from '@dsebastien/music-notation'
import type { GeneratedVoicing } from '@dsebastien/music-notation'
import { namingOf, volumeChanged } from '@dsebastien/music-notation'
import { layoutDefaults, tabsRedrawn } from './domain/notation-layout'
import { namedNoteChanges, valueOfText, type ClickValue } from './domain/click-input'
import {
    insertChartAfter,
    noteCharts,
    replaceChart,
    simplerChart,
    simplerCopy,
    withOptionsOn
} from './domain/simpler-chart'
import { TunerModal } from './ui/tuner-modal'
import { TunerTone } from './services/tuner-tone'
import { Microphone } from './services/microphone'
import microphoneWorker from 'virtual:microphone-worker'
import microphoneWorklet from 'virtual:microphone-worklet'
import { SimplifyChartModal, type SimplifyChartEntry } from './ui/simplify-chart-modal'
import { readChordName, titleOfName } from './domain/chord-name'
import type { ClickLayout } from './ui/click-input'
import { IdentifyChordModal } from './ui/identify-chord-modal'
import type { NotationStatus } from './services/notation.service'

/** The message of a caught error, or the error as text. */
const errorText = (error: unknown): string =>
    error instanceof Error ? error.message : String(error)

/** A timer running longer than this is probably forgotten: the log asks to check the minutes. */

export class MusicPracticePlugin extends Plugin {
    /**
     * The plugin settings are immutable
     */
    // `override` required: `Plugin.settings?: unknown` exists in the 1.13+
    // typings this template now targets (minAppVersion 1.13.0).
    override settings: PluginSettings = produce(createDefaultSettings(), () => {})

    private noteModel!: NoteModelService
    private items!: ItemRepository
    private practiceLog!: PracticeLogService
    private noteCreator!: NoteCreatorService
    private notation!: NotationBlocks
    /** The play-along players (#75). */
    private playAlong!: PlayAlongBlocks
    /** Set by onunload: an onload still running stops at its next step (#90). */
    private unloaded = false
    private alphaTab!: AlphaTabRuntime
    /** The sound pack on this device (#100): Settings → Playback downloads and removes it. */
    soundPack!: SoundPackService
    /** Said once per session: the pack is the chosen sound and isn't on this device. */
    private packMissingSaid = false
    /**
     * The metronome's sound for the clicks and count-ins the library plays (#161): the backing
     * loop and the bars of the notation blocks, on every engine. Read at each click.
     */
    private readonly clickSound = libraryClick(() => this.settings.metronome)
    private imports!: ImportService
    private textTabs!: TextTabConverter
    private timerEl: HTMLElement | null = null
    private metronomeEl: HTMLElement | null = null
    private drills!: DrillService
    private noteDrills!: NoteDrillService
    private voicingNotes!: VoicingNotesService
    /** One metronome for the panel, the modal and the commands. */
    metronome!: Metronome
    /** One backing loop (#69): a progression in time; it and the metronome never play together. */
    backing!: BackingTrack
    /** The backing loop's click in the metronome's sound (#161). */
    /** The window the backing loop plays in, stopped when that window closes. */
    private backingWindow: Window | null = null
    private logModal: LogPracticeModal | null = null
    /** The tuner's window while it is open (#49). */
    private tuner: TunerModal | null = null
    /** Settings found invalid on load and replaced by the defaults, to report once the UI is up. */
    private loadProblem: string | null = null

    /** Public API for scripts and AI skills (see docs/api.md). */
    api!: MusicPracticeApi

    /** The rules and field names in effect (the Kanban Action Planner's time and review names win). */
    effective(): { rules: PracticeRules; fields: FieldNames; local: LocalModelSettings } {
        return {
            rules: this.settings.rules,
            fields: withKapFieldNames(this.app, this.settings.fields),
            local: this.settings.local
        }
    }

    /**
     * Name a chord note from its frets (guitar) or pitches (piano): fills the chord symbol, root,
     * quality and alias. Asks which reading when several fit; leaves a named chord alone. A note
     * without frets or pitches is named from its own name, with its shape (#119).
     */
    private identifyChord(
        file: TFile,
        type: LearningType,
        frontmatter: Record<string, unknown>
    ): void {
        const fields = this.effective().fields
        // As the blocks read them: lists joined, frets stored as numbers given their zeros back.
        const text = (name: string, digits = 0) => {
            const value = frontmatter[name]
            const plain = Array.isArray(value)
                ? value.map(String).join(' ')
                : typeof value === 'string' || typeof value === 'number'
                  ? String(value)
                  : ''
            return typeof value === 'number' && digits ? plain.padStart(digits, '0') : plain.trim()
        }
        const named = text(fields.chordSymbol)
        if (named) {
            new Notice(t('plugin.identify.alreadyNamed', { named, field: fields.chordSymbol }))
            return
        }
        if (!type.fields.has(fields.chordSymbol)) {
            new Notice(t('plugin.identify.noProperty', { field: fields.chordSymbol }))
            return
        }
        const fretsText = text(fields.frets, 6)
        const pitchesText = text(fields.pitches)
        const detected = chordFromNotes(fretsText, pitchesText, type.subject)
        /**
         * Writes the chord; with `notes`, also the frets (with their fingers and position) or keys
         * clicked, when they changed (#76). Throws when it can't: the click modal stays open.
         */
        const write = async (
            symbol: string,
            /** `notes`: the clicks. `shape` and `fromName`: what the note's name gave (#119). */
            more: { notes?: ClickValue; shape?: string | null; fromName?: boolean } = {}
        ): Promise<void> => {
            const { notes, shape } = more
            const chord = parseChord(symbol)
            if (!chord) throw new Error(t('plugin.identify.notAChord', { symbol }))
            await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
                const changes = namedNoteChanges({
                    fields,
                    has: (name) => type.fields.has(name),
                    fm,
                    symbol: chord.symbol,
                    ...(notes ? { notes } : {}),
                    ...(shape ? { shape } : {}),
                    frets: fretsText,
                    pitches: pitchesText
                })
                Object.assign(fm, changes.set)
                for (const name of changes.remove) delete fm[name]
                fm['aliases'] = withAlias(fm['aliases'], chord.symbol)
            })
            new Notice(
                t(more.fromName ? 'plugin.identify.namedFromName' : 'plugin.identify.named', {
                    name: chord.name,
                    symbol: chord.symbol
                })
            )
        }
        const apply = async (symbol: string): Promise<void> => {
            try {
                await write(symbol)
            } catch (error: unknown) {
                new Notice(t('plugin.identify.failed', { error: errorText(error) }))
            }
        }
        // No notes, or notes that make no chord: click them on a fretboard or keyboard (#76),
        // for guitar and piano chords; other instruments keep the message.
        if (!detected) {
            // Nothing to read the chord from: the note's name may say it, with its shape (#119).
            const reading =
                !fretsText && !pitchesText
                    ? readChordName(
                          titleOfName(file.basename, resolveNoteTypeAffixes(this.app, type.id)),
                          type.fields.has(fields.shape)
                              ? (type.allowedValues[fields.shape] ?? [])
                              : null
                      )
                    : null
            const fromName = (): Promise<void> =>
                reading
                    ? write(reading.chord.symbol, { shape: reading.shape, fromName: true })
                    : Promise.resolve()
            const instrument =
                type.subject === 'piano' ? 'piano' : type.subject === 'guitar' ? 'guitar' : null
            if (!instrument) {
                // No click drawing for this instrument: the name applies at once.
                if (reading)
                    void fromName().catch(
                        (error: unknown) =>
                            new Notice(t('plugin.identify.failed', { error: errorText(error) }))
                    )
                else new Notice(t('plugin.identify.noneFound', { field: fields.frets }))
                return
            }
            // Guitar and piano: the clicks, and the name's chord one click away. Clicks that make
            // the name's chord keep its shape.
            new IdentifyChordModal(this.app, {
                instrument,
                value: valueOfText(instrument === 'piano' ? pitchesText : fretsText, instrument),
                layout: () => this.clickLayout(),
                play: () => this.playOptions(),
                name: (symbol, value) =>
                    write(symbol, {
                        notes: value,
                        ...(reading && parseChord(symbol)?.symbol === reading.chord.symbol
                            ? { shape: reading.shape }
                            : {})
                    }),
                ...(reading
                    ? {
                          fromName: {
                              name: reading.chord.name,
                              symbol: reading.chord.symbol,
                              shape: reading.shape,
                              apply: fromName
                          }
                      }
                    : {})
            }).open()
            return
        }
        if (detected.readings.length === 1) void apply(detected.symbol)
        else new ChooseChordModal(this.app, detected.readings, (s) => void apply(s)).open()
    }

    /** The layout's hand and orientations, for the click-to-enter drawings (#76). */
    private clickLayout(): ClickLayout {
        const layout = layoutDefaults(this.settings.notationLayout)
        return {
            hand: layout.hand ?? 'right',
            fretboard: layout.orientation?.fretboard ?? 'horizontal',
            keyboard: layout.orientation?.keyboard ?? 'horizontal',
            naming: namingOf(this.settings.notationLayout.naming) ?? 'letters',
            rootMark: this.settings.notationLayout.rootMark
        }
    }

    /**
     * What an empty notation block in a note draws from: a chord or scale note's properties (with
     * the configured names) and its instrument. Null for other notes.
     */
    private noteContext(path: string): NoteContext | null {
        const file = this.app.vault.getFileByPath(path)
        const frontmatter = file ? this.app.metadataCache.getFileCache(file)?.frontmatter : null
        if (!frontmatter) return null
        const type = learningTypeOf(this.noteModel.get().learningTypes, frontmatter)
        if (!type || (type.kind !== 'chord' && type.kind !== 'scale')) return null
        const instrument =
            type.subject === 'piano' || type.subject === 'guitar' ? type.subject : null
        return {
            properties: frontmatter,
            propertyNames: propertyNamesOf(this.effective().fields),
            ...(instrument ? { instrument } : {})
        }
    }

    /**
     * The source of an empty block that Music Practice makes from a learning note's properties:
     * a strumming pattern (#58) or an arpeggio (#56). Null for other notes and blocks (the library
     * draws chords and scales).
     */
    private practiceBlock(path: string, language: string): string | null {
        const file = this.app.vault.getFileByPath(path)
        const frontmatter = file ? this.app.metadataCache.getFileCache(file)?.frontmatter : null
        if (!frontmatter) return null
        const type = learningTypeOf(this.noteModel.get().learningTypes, frontmatter)
        if (!type) return null
        const instrument =
            type.subject === 'piano' || type.subject === 'guitar' ? type.subject : null
        return practiceBlockSource(
            language,
            frontmatter,
            this.effective().fields,
            type.kind,
            instrument
        )
    }

    /** Whether Music Practice draws ```playalong blocks (for the settings tab). */
    playAlongStatus(): 'on' | 'off' | 'taken' {
        return this.playAlong.status()
    }

    /** What the play-along players need from the plugin (#75). */
    private playAlongDeps(): PlayAlongDeps {
        return {
            enabled: () => this.settings.playAlong.enabled,
            exists: processorExists,
            resolve: (link, sourcePath) => {
                const file = this.app.metadataCache.getFirstLinkpathDest(link, sourcePath)
                return file ? { path: file.path, url: this.app.vault.getResourcePath(file) } : null
            },
            note: (path) => this.playAlongNote(path),
            settings: () => ({
                preRoll: this.settings.playAlong.preRoll,
                countInBars: this.settings.metronome.countInBars
            }),
            countIn: (request) => this.metronome.countIn(request),
            isLearningNote: (path) => this.items.items().some((i) => i.path === path),
            addToPanel: (path) => {
                if (this.settings.panelItems.some((i) => i.path === path)) return
                void this.setPanelItems((items) => withPaths(items, [path]))
            },
            stopOthers: () => {
                if (this.metronome.state.running) this.metronome.stop()
                this.backing.stop()
            },
            saveBpm: (path, bpm) => this.openSaveBpm(path, bpm),
            writeBlock: (request, change) => {
                const text = noteTextOf(this.app, request.sourcePath, request.el)
                if (!text) return Promise.resolve(false)
                return text.edit(
                    editBlock(PLAYALONG_LANGUAGE, request.source, request.section(), change)
                )
            },
            askName: (proposed) => askSectionName(this.app, proposed),
            notice: (message) => new Notice(message),
            showMessage: showPlayAlongMessage,
            mount: mountPlayAlong,
            openNotes: () =>
                new Set(
                    this.app.workspace
                        .getLeavesOfType('markdown')
                        .map((leaf) =>
                            leaf.view instanceof MarkdownView ? leaf.view.file?.path : null
                        )
                        .filter((path): path is string => !!path)
                ),
            hostOf: (el) => {
                const leaf = this.app.workspace
                    .getLeavesOfType('markdown')
                    .find((l) => l.view.containerEl.contains(el))
                return leaf?.view instanceof MarkdownView ? (leaf.view.file?.path ?? null) : null
            },
            now: () => Date.now(),
            timer: {
                set: (fn, ms) => window.setTimeout(fn, ms),
                clear: (id) => window.clearTimeout(id)
            }
        }
    }

    /**
     * A note's target BPM and beats per bar, for its play-along players (#75). Not its current BPM:
     * that is the tempo the learner plays at, not the recording's.
     */
    private playAlongNote(path: string): { bpmTarget: number | null; beatsPerBar: number } {
        const file = this.app.vault.getFileByPath(path)
        const frontmatter = file
            ? this.app.metadataCache.getFileCache(file)?.frontmatter
            : undefined
        const fields = this.effective().fields
        const bpm = (value: unknown): number | null => {
            const n =
                typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
            return Number.isFinite(n) && n > 0 ? n : null
        }
        return {
            bpmTarget: bpm(frontmatter?.[fields.bpmTarget]),
            beatsPerBar: (file ? this.meterOfNote(file)?.beatsPerBar : null) ?? 4
        }
    }

    /** Whether Music Practice draws a notation block language (for the settings tab). */
    notationStatus(language: BlockLanguage): NotationStatus {
        return this.notation.status(language)
    }

    /** Where the note types come from and what was found (for the settings tab). */
    describeModel(): { source: NoteModelSource; model: NoteModel } {
        const model = this.noteModel.refresh()
        return { source: this.noteModel.source, model }
    }

    /**
     * Executed as soon as the plugin loads
     */
    override async onload() {
        log('Initializing', 'debug')
        // The plugin follows Obsidian's language (#112); read before anything shows a text.
        initLanguage()
        // Before anything is registered: an earlier instance Obsidian still runs holds the view
        // type, the protocol handler and the code block processors (#90).
        if (claimInstance(this, this.app))
            log('Replaced an earlier instance that was still loaded', 'warn')
        // Must run before anything can call saveData (fresh-install detection)
        registerWhatsNewView(this)
        await this.loadSettings()
        // Obsidian can unload a plugin whose onload is still waiting here (an overlapping reload,
        // #90). What the rest of onload would register then is never removed: the protocol
        // handler stays taken, every later load fails, and this orphaned instance keeps drawing
        // the code blocks with its code. Stop instead.
        if (this.unloaded) {
            log('Unloaded while loading its settings: not loading the rest', 'debug')
            return
        }

        this.noteModel = new NoteModelService(this.app, () => this.effective())
        this.items = new ItemRepository(
            this.app,
            () => this.noteModel.get(),
            () => this.effective()
        )
        this.practiceLog = new PracticeLogService(
            this.app,
            () => this.noteModel.get(),
            this.items,
            () => ({
                ...this.effective(),
                notesHeading: this.settings.notesHeading,
                activityName: this.settings.activityName
            }),
            (record) =>
                this.updateSettings((draft) => {
                    draft.lastLog = record
                })
        )
        this.noteCreator = new NoteCreatorService(this.app, this.items, () => this.effective())
        this.voicingNotes = new VoicingNotesService(
            this.app,
            this.noteCreator,
            () => this.effective().fields,
            (type) =>
                this.items
                    .inputs()
                    .filter((i) => i.typeId === type.id)
                    .map((i) => i.path)
        )
        this.drills = new DrillService(
            this.app,
            () => this.ensureModel(),
            this.items,
            () => this.effective().fields,
            () => this.settings.rules,
            (type, spec) => this.noteCreator.create(type, spec)
        )
        this.noteDrills = new NoteDrillService(this.app, {
            model: () => this.ensureModel(),
            items: () => this.items.items(),
            fields: () => this.effective().fields,
            rules: () => this.settings.rules,
            drillRules: () => ({
                ...this.settings.drills,
                weakShare: this.settings.drills.weakShare / 100
            }),
            create: (type, spec) => this.noteCreator.create(type, spec),
            today: () => isoDate(),
            affixes: (type) => {
                const a = resolveNoteTypeAffixes(this.app, type.id)
                return { prefix: a?.prefix ?? '', suffix: a?.suffix ?? '' }
            },
            pathFor: (type, title) => this.noteCreator.pathFor(type, title),
            blocksOn: (language) => this.notation?.status(language) === 'on'
        })
        this.api = createApi({
            model: () => this.noteModel.refresh(),
            rules: () => this.settings.rules,
            items: this.items,
            log: this.practiceLog,
            timer: {
                get: () => this.settings.timerStartedAt || null,
                minutes: () =>
                    this.settings.timerStartedAt
                        ? Math.floor(timerElapsed(this.timerState(), Date.now()) / 60_000)
                        : 0,
                start: () => this.startTimer(),
                clear: () => this.clearTimer()
            },
            undoLastLog: () => this.undoLastLog()
        })

        // The item index follows the vault: it is rebuilt after metadata changes, renames and deletions.
        const invalidate = () => {
            this.items.invalidate()
            this.noteModel.invalidate()
            this.refreshPanels()
        }
        this.registerEvent(this.app.metadataCache.on('changed', invalidate))
        this.registerEvent(this.app.vault.on('delete', invalidate))
        this.registerEvent(this.app.vault.on('rename', invalidate))

        // Other plugins (the Obsidian Starter Kit) load after us: build the model once the
        // layout is ready, and again whenever the Starter Kit's note types change.
        this.app.workspace.onLayoutReady(() => {
            this.noteModel.refresh()
            if (this.loadProblem) new Notice(t('plugin.loadProblem', { problem: this.loadProblem }))
        })
        this.registerEvent(
            onStarterKitNoteTypesChanged(this.app.workspace, () => this.noteModel.refresh())
        )

        this.registerCommands()
        // obsidian://music-practice?do=… for shortcuts outside Obsidian (#47).
        registerProtocolHandler(
            this,
            URI_HANDLER,
            (params) => {
                this.app.workspace.onLayoutReady(() => void this.runUri(params))
            },
            (message) => log(message, 'warn')
        )

        // Notation code blocks (chord, chords, keyboard, fretboard), drawn by the notation library.
        // Registered once the layout is ready: plugins enabled at startup register theirs first, so
        // a block language another plugin uses stays theirs (Obsidian refuses a second processor).
        this.alphaTab = new AlphaTabRuntime()
        // The sound pack (#100) lives in the plugin's own folder. Its state is read from that
        // folder, then tabs and diagrams play its files; nothing is downloaded here.
        this.soundPack = new SoundPackService({
            store: this.app.vault.adapter,
            folder: normalizePath(
                `${this.manifest.dir ?? `${this.app.vault.configDir}/plugins/${this.manifest.id}`}/sounds/generaluser`
            ),
            fetch: async (url) => (await requestUrl({ url })).arrayBuffer,
            hash: async (bytes) => hexOf(await activeWindow.crypto.subtle.digest('SHA-256', bytes))
        })
        this.register(this.soundPack.onChange(() => this.soundPackChanged()))
        void this.soundPack.refresh()
        this.imports = new ImportService(this.app, this.alphaTab, () => this.effective().fields)
        this.textTabs = new TextTabConverter(this.app)
        this.notation = new NotationBlocks(
            this,
            () => this.settings.notation,
            () => layoutDefaults(this.settings.notationLayout),
            undefined,
            undefined,
            (path) => this.noteContext(path),
            (path) => this.playOptions(path),
            {
                runtime: this.alphaTab,
                resolveFile: (link, sourcePath) => this.readLinkedFile(link, sourcePath),
                decorate: (result, sourcePath) => this.decorateScore(result, sourcePath),
                convert: (request) => void this.textTabs.convertBlock(request),
                keepView: (request, staves) => void this.textTabs.keepView(request, staves),
                keepLoop: (request, value) => void this.textTabs.keepLoop(request, value),
                checkKeepLoop: (request) => this.textTabs.checkKeepLoop(request),
                editorSection: (el, sourcePath) => editorSection(this.app, el, sourcePath),
                volume: () => volumeOf(this.settings.playback),
                effects: () => playEffects(this.settings.playback),
                tempoUnit: () => this.settings.playback.tempoUnit,
                naming: () => namingOf(this.settings.notationLayout.naming) ?? 'letters',
                engine: () => libraryEngine(this.settings.playback.engine),
                hand: () => (this.settings.notationLayout.leftHanded ? 'left' : 'right'),
                saveTempoUnit: (unit) => {
                    if (this.settings.playback.tempoUnit === unit) return
                    void this.updateSettings((draft) => {
                        draft.playback.tempoUnit = unit
                    })
                }
            },
            (path, language) => this.practiceBlock(path, language),
            (path) => this.saveBpmBars(path),
            // A right-click on a drawn block saves the diagram or the block as an image (#51).
            new DiagramImages({ app: this.app, settings: () => this.settings.diagramImages }).menu
        )
        // Empty blocks in chord and scale notes draw from the note's properties: redraw them when
        // the properties change.
        this.registerEvent(
            this.app.metadataCache.on('changed', (file) => {
                this.notation?.redrawNote(file.path)
                this.playAlong?.noteChanged(file.path)
            })
        )
        this.registerEvent(
            this.app.vault.on('rename', (file, oldPath) => {
                this.notation?.renamed(oldPath, file.path)
                this.playAlong?.renamed(oldPath, file.path)
                this.panelPathChanged(oldPath, file.path)
            })
        )
        this.registerEvent(
            this.app.vault.on('delete', (file) => this.panelPathChanged(file.path, null))
        )
        this.app.workspace.onLayoutReady(() => this.notation.sync())
        this.playAlong = new PlayAlongBlocks(this, this.playAlongDeps())
        this.app.workspace.onLayoutReady(() => this.playAlong.sync())
        // At Obsidian's start: the blocks it draws until then, as code (#165).
        if (!this.app.workspace.layoutReady) {
            let waiting = true
            this.app.workspace.onLayoutReady(() => void (waiting = false))
            this.registerMarkdownPostProcessor((el, ctx) => {
                if (waiting)
                    noteCodeBlocks(
                        el,
                        ctx,
                        [...BLOCK_LANGUAGES, PLAYALONG_LANGUAGE],
                        this.app.vault
                    )
            })
        }
        // A note closed: its players go (Obsidian may keep a closed note's blocks loaded).
        this.registerEvent(this.app.workspace.on('layout-change', () => this.playAlong.prune()))
        // Another theme (or a CSS snippet): tabs drawn in the old colors take the new ones (#165).
        this.registerEvent(this.app.workspace.on('css-change', () => this.notation.recolorTabs()))
        // A popout window closed: free the alphaTab it loaded and its hidden player.
        this.registerEvent(
            this.app.workspace.on('window-close', (_workspaceWindow, win) => {
                if (this.backingWindow === win) this.backing.stop()
                this.playAlong.windowClosed(win)
                this.alphaTab.release(win)
            })
        )

        // Practice timer: persisted start, elapsed time in the status bar, stop opens Log practice.
        // Metronome: plays on while its modal is closed; the status bar shows it and stops it.
        this.metronome = new Metronome(window, () => this.settings.metronome)
        // The backing loop stops the metronome as it starts, and stops when the metronome starts.
        this.backing = new BackingTrack(undefined, () => this.metronome.stop())
        this.register(
            this.metronome.subscribe(() => {
                if (this.metronome.state.running && this.backing.state.running) this.backing.stop()
                // The metronome started: the play-along players pause (#75).
                if (this.metronome.state.running) this.playAlong.pauseAll()
            })
        )
        this.register(
            this.backing.subscribe(() => {
                if (this.backing.state.running) this.playAlong.pauseAll()
            })
        )
        this.metronomeEl = this.addStatusBarItem()
        this.metronomeEl.addClass('mp-timer', 'mod-clickable')
        this.metronomeEl.setAttr('aria-label', t('plugin.statusBar.openMetronome'))
        this.metronomeEl.addEventListener('click', () => this.openMetronome())
        this.register(
            this.metronome.subscribe(() => {
                const s = this.metronome.state
                this.metronomeEl?.toggleClass('mp-is-hidden', !s.running)
                this.metronomeEl?.setText(`♩ ${s.bpm}`)
            })
        )
        this.metronomeEl.addClass('mp-is-hidden')

        // The practice panel (#37).
        this.registerView(
            PRACTICE_PANEL_VIEW,
            (leaf) => new PracticePanelView(leaf, this.panelDeps())
        )
        this.addRibbonIcon('music', t('plugin.ribbon.openPanel'), () => void this.openPanel())

        this.timerEl = this.addStatusBarItem()
        this.timerEl.addClass('mp-timer', 'mod-clickable')
        this.timerEl.setAttr('aria-label', t('plugin.statusBar.stopTimer'))
        this.timerEl.addEventListener('click', () => this.stopTimer())
        this.timerEl.addEventListener('contextmenu', (event) => {
            event.preventDefault()
            if (!this.settings.timerStartedAt) return
            new Menu()
                .addItem((item) =>
                    item
                        .setTitle(t('plugin.timerMenu.stopAndLog'))
                        .setIcon('square')
                        .onClick(() => this.stopTimer())
                )
                .addItem((item) =>
                    item
                        .setTitle(t('plugin.timerMenu.discard'))
                        .setIcon('trash')
                        .onClick(() => void this.discardTimer())
                )
                .showAtMouseEvent(event)
        })
        this.registerInterval(window.setInterval(() => this.renderTimer(), 1000))
        this.renderTimer()

        // Add a settings screen for the plugin
        this.addSettingTab(new MusicPracticeSettingTab(this.app, this))
    }

    override onunload() {
        this.unloaded = true
        releaseInstance(this, this.app)
        this.metronome?.destroy()
        this.backing?.destroy()
        this.tuner?.close()
        // Drawings stay on screen after a plugin unloads: stop and free them first.
        this.notation?.unload()
        this.playAlong?.unload()
        this.alphaTab?.unload()
    }

    /** The diagrams' playback options (#31): the soundfont of the diagram's window, or the light synth. */
    /**
     * A new volume, heard at once (#95): the backing loop takes it, then every bar that plays reads
     * the settings again (music-notation's `volumeChanged`). The metronome reads it at each click.
     */
    private applyVolume(level: number): void {
        this.backing?.update({ volume: level })
        this.tuner?.setVolume(level)
        volumeChanged()
    }

    /**
     * `sourcePath` is the note the blocks are in: its guitar sound property wins over the setting
     * (#108). Without one (modals, drills), the setting's guitar plays.
     */
    playOptions(sourcePath?: string): PlayOptions | false {
        return playOptions(
            this.settings.playback,
            this.engines(),
            () => this.settings.playback,
            () => this.guitarFor(sourcePath),
            this.clickSound
        )
    }

    /**
     * The guitar that plays for a note (#108), read at each play: the note's guitar sound property
     * when it names a guitar, else Settings → Playback → Guitar sound.
     */
    private guitarFor(sourcePath?: string): GuitarSound {
        const file = sourcePath ? this.app.vault.getFileByPath(sourcePath) : null
        const frontmatter = file ? this.app.metadataCache.getFileCache(file)?.frontmatter : null
        return guitarOf(
            this.settings.playback,
            noteGuitar(frontmatter, this.effective().fields.guitarSound)
        )
    }

    /**
     * The players the plugin has, by the library's engine names (music-notation #124): the sound
     * pack's (#100; none while the pack isn't on this device, so the next engine plays) and the
     * built-in soundfont's, both in the window the diagram is in. The light synthesizer is the
     * library's own.
     */
    private engines(): NonNullable<PlayOptions['engines']> {
        return {
            generaluser: (win) => this.packPlayer(win),
            sonivox: (win) => this.alphaTab.player(win, 'sonivox')
        }
    }

    /** The sound pack's player; null, with one notice per session, when the pack isn't there. */
    private packPlayer(win: Window): NotePlayer | null {
        if (this.alphaTab.hasInstruments()) return this.alphaTab.player(win, 'generaluser')
        if (!this.packMissingSaid && !this.soundPack.downloading) {
            this.packMissingSaid = true
            new Notice(t('plugin.soundPack.missing'))
        }
        return null
    }

    /**
     * The player for what the plugin plays itself (Play this chord or scale, progressions in
     * time): the engine of Settings → Playback → Sound, else the best one there is, playing the
     * guitar of the note it plays for (#108).
     */
    private enginePlayer(win: Window, sourcePath?: string): NotePlayer {
        const engines = this.engines()
        const chosen = chooseEngine(libraryEngine(this.settings.playback.engine), (engine) => {
            if (engine === 'light') return lightPlayer(win)
            const given = engines[engine]
            return typeof given === 'function' ? given(win) : given
        })
        return guitarPlayer(
            chosen?.value ?? lightPlayer(win),
            () => this.guitarFor(sourcePath),
            () => playEffects(this.settings.playback)
        )
    }

    /**
     * The sound pack came or went (#100): the runtime takes or drops its files, and what is on
     * screen is drawn again so it plays the sounds there are now. A download's progress changes
     * nothing here.
     */
    private soundPackChanged(): void {
        const source = this.soundPack.instruments()
        if (this.alphaTab.hasInstruments() === (source !== null)) return
        this.alphaTab.setInstruments(source)
        if (source) this.packMissingSaid = false
        this.notation?.redrawLayout()
        this.notation?.redrawTabs()
    }

    /** A score's export menu in its player bar (#20): Guitar Pro 7, MIDI, print. */
    private decorateScore(result: TabResult, sourcePath: string): void {
        const bar = result.el.querySelector('.mn-tab-bar')
        // No constructor check: the score may be in a popout window, with its own HTMLElement,
        // and Obsidian before 1.16 (minAppVersion is lower) has no cross-window `instanceof`.
        // createEl is on every Element.
        if (!bar || !result.api) return
        const button = bar.createEl('button', {
            cls: 'mp-score-export',
            attr: {
                'type': 'button',
                'aria-label': t('plugin.score.export'),
                'title': t('plugin.score.export')
            }
        })
        setIcon(button, 'download')
        this.addSaveBpm(bar, result, sourcePath)
        // The browser's full screen hides what Obsidian opens in the page's body, and Escape on a
        // menu ends the library's covering mode too: Export and Save BPM leave both first (#165).
        button.addEventListener('click', (event) => {
            const menu = new Menu()
            menu.addItem((item) =>
                item
                    .setTitle(t('plugin.score.guitarPro'))
                    .setIcon('file-music')
                    .onClick(() => void this.exportScore(result, sourcePath, 'gp'))
            )
            menu.addItem((item) =>
                item
                    .setTitle(t('plugin.score.midi'))
                    .setIcon('file-audio')
                    .onClick(() => void this.exportScore(result, sourcePath, 'mid'))
            )
            menu.addItem((item) =>
                item
                    .setTitle(t('plugin.score.print'))
                    .setIcon('printer')
                    .onClick(() => {
                        try {
                            printTab(result)
                        } catch (error: unknown) {
                            new Notice(t('plugin.score.printFailed', { error: errorText(error) }))
                        }
                    })
            )
            leaveFullScreen(result.el, (left) => {
                if (!left) {
                    menu.showAtMouseEvent(event)
                    return
                }
                // The block is back in the note: at its button, wherever that is now.
                button.focus()
                // The score takes the note's width back first, which moves the button (measured:
                // done within 40 ms).
                button.win.setTimeout(() => {
                    const { left: x, bottom: y } = button.getBoundingClientRect()
                    menu.showAtPosition({ x, y }, button.ownerDocument)
                }, 100)
            })
        })
    }

    /**
     * Save BPM in the player bar of a tab in a learning note (#70): the tempo it plays at (the
     * score's tempo times the player's speed) goes to the note's current BPM, through Set BPM.
     */
    private addSaveBpm(bar: Element, result: TabResult, sourcePath: string): void {
        const item = this.items.items().find((i) => i.path === sourcePath)
        const api = result.api
        if (!item || !api) return
        const button = bar.createEl('button', {
            cls: 'mp-score-save-bpm',
            attr: {
                'type': 'button',
                'aria-label': t('plugin.score.saveBpmLong'),
                'title': t('plugin.score.saveBpm')
            }
        })
        setIcon(button, 'gauge')
        button.addEventListener('click', () => {
            const played = playedBpm(api.score?.tempo, tabSpeed(result))
            leaveFullScreen(result.el, (left) => {
                // The dialog gives the focus back to what had it.
                if (left) button.focus()
                this.openSaveBpm(sourcePath, played)
            })
        })
    }

    /**
     * Save BPM in the play bars of a learning note's strum, picking, progression and chart blocks
     * (#88), through the library's `play.timedBar` hook: the tempo set on the bar goes to the note's
     * current BPM, through Set BPM. None for other notes.
     */
    private saveBpmBars(sourcePath: string): PlayOptions['timedBar'] | null {
        if (!this.items.items().some((i) => i.path === sourcePath)) return null
        return saveBpmOnBars(
            (bpm) => this.openSaveBpm(sourcePath, bpm),
            (el, name) => setIcon(el, name)
        )
    }

    /** Set BPM for a learning note, offering `played` as its current BPM (#70, #88). */
    private openSaveBpm(sourcePath: string, played: number | null): void {
        const current = this.items.items().find((i) => i.path === sourcePath)
        if (!current) return
        new BpmModal(
            this.app,
            current,
            this.settings.rules.levels.tempo,
            async (bpm) => {
                await this.practiceLog.setBpmAndLevel(
                    current,
                    bpm,
                    bpm.atTempo ? this.settings.rules.levels.tempo : undefined
                )
            },
            played ?? undefined
        ).open()
    }

    /** Saves a score as Guitar Pro 7 or MIDI next to its note (the attachments folder). */
    private async exportScore(
        result: TabResult,
        sourcePath: string,
        ext: 'gp' | 'mid'
    ): Promise<void> {
        const api = result.api
        const score = api?.score
        if (!api || !score) return
        try {
            // The alphaTab of the block's window: its score was made there (popouts).
            const win = result.el.ownerDocument.defaultView ?? window
            const alphaTab = await this.alphaTab.module(win)
            let bytes: Uint8Array
            if (ext === 'gp') {
                bytes = new alphaTab.exporter.Gp7Exporter().export(score, api.settings)
            } else {
                const midi = new alphaTab.midi.MidiFile()
                new alphaTab.midi.MidiFileGenerator(
                    score,
                    api.settings,
                    new alphaTab.midi.AlphaSynthMidiFileHandler(midi, true)
                ).generate()
                bytes = midi.toBinary()
            }
            const note = sourcePath.split('/').pop()?.replace(/\.md$/, '') ?? 'Score'
            const name = safeTitle(score.title || note) || 'Score'
            const path = await this.app.fileManager.getAvailablePathForAttachment(
                `${name}.${ext}`,
                sourcePath
            )
            const copy = new Uint8Array(bytes)
            await this.app.vault.createBinary(path, copy.buffer)
            new Notice(t('plugin.score.saved', { path }))
        } catch (error: unknown) {
            new Notice(t('plugin.score.exportFailed', { error: errorText(error) }))
        }
    }

    /**
     * A guitar scale or arpeggio note's tab exercise (#70): what it plays, from its properties,
     * and its shape and current BPM; null for other notes (piano notes: the tab is a guitar's).
     */
    private exerciseOf(
        file: TFile
    ): { subject: ExerciseSubject; shape: unknown; bpm: unknown } | null {
        const type = this.items.typeOf(file)
        if (type?.subject !== 'guitar') return null
        const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter
        if (!frontmatter) return null
        const fields = this.effective().fields
        const subject = exerciseSubject(type.kind, frontmatter, fields)
        return subject
            ? { subject, shape: frontmatter[fields.shape], bpm: frontmatter[fields.bpmCurrent] }
            : null
    }

    /** Insert a tab exercise: pick the position, direction, rhythm and tempo, then the block. */
    private openExercise(
        editor: Editor,
        file: TFile,
        exercise: { subject: ExerciseSubject; shape: unknown; bpm: unknown }
    ): void {
        const { subject } = exercise
        const positions = exercisePositions(subject)
        if (!positions.length) {
            new Notice(t('plugin.exercise.noPosition', { name: subject.name }))
            return
        }
        new ExerciseModal(
            this.app,
            subject,
            positions,
            {
                position: defaultPosition(positions, exercise.shape),
                tempo: exerciseTempo(exercise.bpm)
            },
            () => ({ ...this.modalRenderOptions(), ...this.notation.exerciseTabs(file.path) }),
            (at, choice) => {
                try {
                    const sections = this.app.metadataCache.getFileCache(file)?.sections
                    insertBlock(editor, exerciseBlock(subject, at, choice), { sections })
                } catch (error: unknown) {
                    new Notice(error instanceof Error ? error.message : String(error))
                }
            }
        ).open()
    }

    /** Layout and playback, for diagrams drawn in modals. */
    private modalRenderOptions(): RenderOptions {
        const play = this.playOptions()
        return { ...layoutDefaults(this.settings.notationLayout), ...(play ? { play } : {}) }
    }

    /** The first guitar chord type, for chord notes added from a typed chord. */
    private guitarChordType(): LearningType | null {
        return (
            this.ensureModel().learningTypes.find(
                (t) => t.kind === 'chord' && t.subject === 'guitar'
            ) ?? null
        )
    }

    /**
     * Triads on string sets (#55): a chord's or a key's, to add as notes (titled with the string
     * set and inversion, after the root position when that note exists) or to pick for Add a
     * learning note.
     */
    /** A triad note's title (the Triads command and Add a learning note agree on it). */
    private triadNoteTitle(
        type: LearningType,
        chordName: string,
        set: StringSet,
        inversion: number
    ): string {
        const shape = this.voicingNotes.shapeNamed(type, 'Triad')
        return safeTitle(triadTitle(chordName, shape ?? 'Triad', set, inversion))
    }

    openTriads(target: { symbol?: string; pick?: (pick: TriadPick) => void }): void {
        const type = this.guitarChordType()
        const holds = type !== null && this.voicingNotes.holdsVoicings(type)
        new TriadsModal(this.app, {
            symbol: target.symbol ?? null,
            renderOptions: () => this.modalRenderOptions(),
            metronome: () => this.openMetronome(),
            ...(target.pick ? { pick: target.pick } : {}),
            ...(type && holds && !target.pick
                ? {
                      add: async (pick: TriadPick) => {
                          const chord = readChord(pick.symbol)
                          if (!chord) return
                          const shape = this.voicingNotes.shapeNamed(type, 'Triad')
                          const title = (inversion: number) =>
                              this.triadNoteTitle(type, chord.name, pick.set, inversion)
                          const prerequisite =
                              pick.triad.inversion > 0
                                  ? this.voicingNotes.existingName(type, title(0))
                                  : null
                          try {
                              const added = await this.voicingNotes.add(
                                  type,
                                  pick.triad,
                                  chord.symbol,
                                  this.notation?.status('chord') === 'on',
                                  { title: title(pick.triad.inversion), shape, prerequisite }
                              )
                              new Notice(
                                  added.existed
                                      ? t('plugin.triads.exists', { note: added.file.basename })
                                      : t('plugin.note.added', { note: added.file.basename })
                              )
                              await this.app.workspace.getLeaf(false).openFile(added.file)
                          } catch (error: unknown) {
                              new Notice(t('plugin.note.addFailed', { error: errorText(error) }))
                              throw error
                          }
                      }
                  }
                : {})
        }).open()
    }

    /** The bytes of a file a block links to, resolved from its note; null when missing. */
    private async readLinkedFile(link: string, sourcePath: string): Promise<Uint8Array | null> {
        const file = this.app.metadataCache.getFirstLinkpathDest(link, sourcePath)
        if (!file) return null
        return new Uint8Array(await this.app.vault.readBinary(file))
    }

    /** Another device (sync) changed data.json: reload, so a save here never wipes its changes. */
    override onExternalSettingsChange(): Promise<void> {
        // In the line of the writes: a choice made in the same instant is neither lost nor undone.
        const p = this.settingsWriteChain.then(() => this.takeStoredSettings())
        this.settingsWriteChain = p.catch(() => {})
        return p
    }

    private async takeStoredSettings(): Promise<void> {
        const notation = JSON.stringify(this.settings.notation)
        const playAlong = this.settings.playAlong.enabled
        const layout = JSON.stringify(this.settings.notationLayout)
        const playback = this.settings.playback
        const leftHanded = this.settings.notationLayout.leftHanded
        await this.loadSettings()
        this.noteModel?.refresh()
        this.renderTimer()
        this.notation?.sync()
        this.playAlong?.sync()
        if (
            JSON.stringify(this.settings.notation) !== notation ||
            this.settings.playAlong.enabled !== playAlong
        )
            this.notation?.refreshOpenNotes()
        if (
            JSON.stringify(this.settings.notationLayout) !== layout ||
            drawnPlaybackChanged(playback, this.settings.playback)
        )
            this.notation?.redrawLayout()
        if (tabsRedrawn({ playback, notationLayout: { leftHanded } }, this.settings))
            this.notation?.redrawTabs()
        // A volume changed on another device: heard at once too (#95).
        const volume = volumeChange(playback, this.settings.playback)
        if (volume !== null) this.applyVolume(volume)
        this.tuner?.followSettings()
        this.refreshPanels()
        this.renderTimer()
    }

    private registerCommands(): void {
        this.addCommand({
            id: 'practice-next',
            name: t('plugin.command.practiceNext'),
            callback: () => this.openPracticeNext()
        })
        this.addCommand({
            id: 'practice-plan',
            name: t('plugin.command.practicePlan'),
            callback: () => this.openPlan()
        })
        this.addCommand({
            id: 'open-practice-panel',
            name: t('plugin.command.openPracticePanel'),
            callback: () => void this.openPanel()
        })
        this.addCommand({
            id: 'pause-timer',
            name: t('plugin.command.pauseTimer'),
            checkCallback: (checking) => {
                if (!this.settings.timerStartedAt) return false
                if (!checking) void this.togglePause()
                return true
            }
        })
        this.addCommand({
            id: 'log-practice',
            name: t('plugin.command.logPractice'),
            callback: () => this.openLogPractice()
        })
        this.addCommand({
            id: 'add-learning-note',
            name: t('plugin.command.addLearningNote'),
            callback: () => {
                const model = this.ensureModel()
                if (model.learningTypes.length === 0) return
                new AddNoteModal(
                    this.app,
                    model.learningTypes,
                    this.effective().fields,
                    (language) => this.notation?.status(language) === 'on',
                    async (type, spec) => {
                        const file = await this.noteCreator.create(type, spec)
                        await this.app.workspace.getLeaf(false).openFile(file)
                    },
                    () => layoutDefaults(this.settings.notationLayout),
                    (symbol, pick) => this.openVoicings({ symbol, pick }),
                    (symbol, pick) => this.openTriads({ symbol, pick }),
                    (type, chordName, set) =>
                        this.voicingNotes.existingName(
                            type,
                            this.triadNoteTitle(type, chordName, set, 0)
                        ),
                    () => this.playOptions()
                ).open()
            }
        })
        this.addCommand({
            id: 'voicings-of-this-chord',
            name: t('plugin.command.voicingsOfThisChord'),
            checkCallback: (checking) => {
                const active = this.activeLearningNote()
                if (active?.type.kind !== 'chord' || active.type.subject !== 'guitar') return false
                if (!this.chordSymbolOf(active.file)) return false
                if (!checking) this.openVoicings({ note: active })
                return true
            }
        })
        this.addCommand({
            id: 'voicings-of-a-chord',
            name: t('plugin.command.voicingsOfAChord'),
            callback: () => this.openVoicings({})
        })
        this.addCommand({
            id: 'insert-tab-block',
            name: t('plugin.command.insertTabBlock'),
            editorCallback: (editor, ctx) => {
                const sections = ctx.file
                    ? this.app.metadataCache.getFileCache(ctx.file)?.sections
                    : null
                insertBlock(editor, fenced('tab', TAB_STARTER), { sections })
            }
        })
        this.addCommand({
            id: 'insert-tab-exercise',
            name: t('plugin.command.insertTabExercise'),
            editorCheckCallback: (checking, editor, ctx) => {
                const file = ctx.file
                const exercise = file ? this.exerciseOf(file) : null
                // The block is a tab: only when Music Practice draws tabs.
                if (!file || !exercise || this.notation?.status('tab') !== 'on') return false
                if (!checking) this.openExercise(editor, file, exercise)
                return true
            }
        })
        this.addCommand({
            id: 'convert-text-tab',
            name: t('plugin.command.convertTextTab'),
            editorCheckCallback: (checking, editor, ctx) => {
                const block = blockAt(editor.getValue().split('\n'), editor.getCursor().line)
                const path = ctx.file?.path
                if (!block || !path || !convertible(block)) return false
                // Only when Music Practice draws that block: else the alphaTex would show as code.
                if (this.notation?.status(block.language) !== 'on') return false
                if (!checking) void this.textTabs.convertAt(editor, path)
                return true
            }
        })
        this.addCommand({
            id: 'import-score-file',
            name: t('plugin.command.importScoreFile'),
            callback: () => void this.importFile()
        })
        this.addCommand({
            id: 'import-text-tab',
            name: t('plugin.command.importTextTab'),
            callback: () =>
                new PasteImportModal(
                    this.app,
                    'tab',
                    (text) => {
                        const tex = textTabToAlphaTex(text)
                        return tex ? fenced('tab', tex) : null
                    },
                    (block) => this.placeImported(block, 'Imported tab')
                ).open()
        })
        this.addCommand({
            id: 'import-chord-sheet',
            name: t('plugin.command.importChordSheet'),
            callback: () =>
                new PasteImportModal(
                    this.app,
                    'chords',
                    (text) => {
                        const chordPro = chordSheetToChordPro(text)
                        return chordPro.trim() ? fenced('chords', chordPro) : null
                    },
                    (block) => this.placeImported(block, 'Imported chord sheet')
                ).open()
        })
        this.addCommand({
            id: 'play-this-note',
            name: t('plugin.command.playThisNote'),
            checkCallback: (checking) => {
                const active = this.activeLearningNote()
                if (!active || (active.type.kind !== 'chord' && active.type.kind !== 'scale'))
                    return false
                if (!checking) this.playNote(active.file, active.type)
                return true
            }
        })
        this.addCommand({
            id: 'easiest-way',
            name: t('plugin.command.easiestWay'),
            checkCallback: (checking) => {
                const file = this.app.workspace.getActiveFile()
                const pair = file ? this.drills.pairOfNote(file.path) : null
                if (!pair) return false
                if (!checking) this.openEasiestWay(pair.a, pair.b)
                return true
            }
        })
        this.addCommand({
            id: 'piece-key',
            name: t('plugin.command.pieceKey'),
            checkCallback: (checking) => {
                const file = this.app.workspace.getActiveFile()
                if (!file || file.extension !== 'md') return false
                if (!checking) void this.openPieceKey(file)
                return true
            }
        })
        this.addCommand({
            id: 'progression-in-time',
            name: t('plugin.command.progressionInTime'),
            checkCallback: (checking) => {
                const file = this.app.workspace.getActiveFile()
                if (!file || file.extension !== 'md') return false
                if (!checking) void this.openBacking(file)
                return true
            }
        })
        this.addCommand({
            id: 'chart-changes',
            name: t('plugin.command.chartChanges'),
            checkCallback: (checking) => {
                const file = this.app.workspace.getActiveFile()
                if (!file || file.extension !== 'md') return false
                if (!checking) void this.openChartChanges(file)
                return true
            }
        })
        this.addCommand({
            id: 'simplify-chart',
            name: t('plugin.command.simplifyChart'),
            checkCallback: (checking) => {
                const file = this.app.workspace.getActiveFile()
                if (!file || file.extension !== 'md') return false
                if (!checking) void this.openSimplifyChart(file)
                return true
            }
        })
        this.addCommand({
            id: 'smooth-progression',
            name: t('plugin.command.smoothProgression'),
            checkCallback: (checking) => {
                const file = this.app.workspace.getActiveFile()
                if (!file || file.extension !== 'md') return false
                if (!checking) void this.smoothProgression(file)
                return true
            }
        })
        this.addCommand({
            id: 'triads',
            name: t('plugin.command.triads'),
            callback: () => this.openTriads({})
        })
        this.addCommand({
            id: 'triads-of-this-chord',
            name: t('plugin.command.triadsOfThisChord'),
            checkCallback: (checking) => {
                const active = this.activeLearningNote()
                if (active?.type.kind !== 'chord' || active.type.subject !== 'guitar') return false
                const symbol = this.chordSymbolOf(active.file)
                if (!symbol) return false
                if (!checking) this.openTriads({ symbol })
                return true
            }
        })
        this.addCommand({
            id: 'change-mastery',
            name: t('plugin.command.changeMastery'),
            checkCallback: (checking) => {
                const file = this.activeLearningNote()
                if (!file) return false
                if (!checking) {
                    const current = this.itemOf(file.file)
                    if (!current) return true
                    new MasteryModal(
                        this.app,
                        current,
                        file.type,
                        this.settings.rubric,
                        this.settings.rules,
                        async (level) => {
                            await this.practiceLog.setLevel(current, level)
                        }
                    ).open()
                }
                return true
            }
        })
        this.addCommand({
            id: 'undo-last-log',
            name: t('plugin.command.undoLastLog'),
            checkCallback: (checking) => {
                if (!this.settings.lastLog) return false
                if (!checking) void this.undoLastLog()
                return true
            }
        })
        this.addCommand({
            id: 'chord-change-drill',
            name: t('plugin.command.chordChangeDrill'),
            callback: () => this.openDrill()
        })
        this.addCommand({
            id: 'chord-change-drill-current',
            name: t('plugin.command.chordChangeDrillCurrent'),
            checkCallback: (checking) => {
                const active = this.activeLearningNote()
                if (!active) return false
                const pair = this.drills.pairOfNote(active.file.path)
                const isChord = active.type.kind === 'chord' && active.type.subject === 'guitar'
                if (!pair && !isChord) return false
                if (!checking) this.openDrill(pair, pair ? undefined : active.file.path)
                return true
            }
        })
        this.addCommand({
            id: 'note-drill',
            name: t('plugin.command.noteDrill'),
            callback: () => this.openNoteDrill()
        })
        this.addCommand({
            id: 'ear-training',
            name: t('plugin.command.earTraining'),
            callback: () => this.openNoteDrill(null, 'intervals-ear')
        })
        this.addCommand({
            id: 'note-drill-current',
            name: t('plugin.command.noteDrillCurrent'),
            checkCallback: (checking) => {
                const active = this.activeLearningNote()
                const setting = active ? this.noteDrills.drillOf(active.file.path) : null
                if (!setting) return false
                if (!checking) this.openNoteDrill(setting)
                return true
            }
        })
        this.addCommand({
            id: 'identify-chord',
            name: t('plugin.command.identifyChord'),
            checkCallback: (checking) => {
                const file = this.app.workspace.getActiveFile()
                const frontmatter = file
                    ? this.app.metadataCache.getFileCache(file)?.frontmatter
                    : null
                const type = frontmatter
                    ? learningTypeOf(this.noteModel.get().learningTypes, frontmatter)
                    : null
                if (!file || !frontmatter || type?.kind !== 'chord') return false
                if (!checking) this.identifyChord(file, type, frontmatter)
                return true
            }
        })
        this.addCommand({
            id: 'open-tuner',
            name: t('plugin.command.openTuner'),
            callback: () => this.openTuner()
        })
        this.addCommand({
            id: 'start-metronome',
            name: t('plugin.command.startMetronome'),
            callback: () => {
                this.openMetronome()
                try {
                    this.metronome.start()
                } catch (error: unknown) {
                    new Notice(error instanceof Error ? error.message : String(error))
                }
            }
        })
        this.addCommand({
            id: 'stop-metronome',
            name: t('plugin.command.stopMetronome'),
            checkCallback: (checking) => {
                if (!this.metronome.state.running) return false
                if (!checking) this.metronome.stop()
                return true
            }
        })
        this.addCommand({
            id: 'speed-trainer',
            name: t('plugin.command.speedTrainer'),
            checkCallback: (checking) => {
                const active = this.activeLearningNote()
                if (!active) return false
                if (!checking) {
                    this.metronome.stop()
                    this.metronome.setItem(this.metronomeItemOf(active.file))
                    this.metronome.setTrainer(true)
                    this.openMetronome()
                }
                return true
            }
        })
        this.addCommand({
            id: 'save-metronome-bpm',
            name: t('plugin.command.saveMetronomeBpm'),
            checkCallback: (checking) => {
                if (!this.metronome.state.item) return false
                if (!checking) this.saveMetronomeBpm()
                return true
            }
        })
        this.addCommand({
            id: 'set-bpm',
            name: t('plugin.command.setBpm'),
            checkCallback: (checking) => {
                const file = this.activeLearningNote()
                if (!file) return false
                if (!checking) {
                    const current = this.itemOf(file.file)
                    if (!current) return true
                    new BpmModal(
                        this.app,
                        current,
                        this.settings.rules.levels.tempo,
                        async (bpm) => {
                            await this.practiceLog.setBpmAndLevel(
                                current,
                                bpm,
                                bpm.atTempo ? this.settings.rules.levels.tempo : undefined
                            )
                        }
                    ).open()
                }
                return true
            }
        })
        this.addCommand({
            id: 'start-timer',
            name: t('plugin.command.startTimer'),
            checkCallback: (checking) => {
                if (this.settings.timerStartedAt) return false
                if (!checking) void this.startTimer()
                return true
            }
        })
        this.addCommand({
            id: 'stop-timer',
            name: t('plugin.command.stopTimer'),
            checkCallback: (checking) => {
                if (!this.settings.timerStartedAt) return false
                if (!checking) this.stopTimer()
                return true
            }
        })
        this.addCommand({
            id: 'discard-timer',
            name: t('plugin.command.discardTimer'),
            checkCallback: (checking) => {
                if (!this.settings.timerStartedAt) return false
                if (!checking) void this.discardTimer()
                return true
            }
        })
    }

    /** The active note when it is a learning note. Cheap: the command palette calls it on every keystroke. */
    /** Practice next (from the command and the URI). */
    private openPracticeNext(): void {
        const model = this.ensureModel()
        new PracticeNextModal(this.app, model, this.items.items(), this.settings.rules).open()
    }

    /**
     * A URI action (#47). Only the timer's start writes at once (as its command does); stopping it,
     * logging, planning and practice next open their modals, so nothing is written unseen.
     */
    async runUri(params: Record<string, string | undefined>): Promise<void> {
        const request = parseUriRequest(params)
        if (!request.ok) {
            new Notice(request.error)
            return
        }
        try {
            switch (request.action) {
                case 'start-timer':
                    if (this.settings.timerStartedAt)
                        new Notice(timerRunningMessage(this.timerState(), Date.now()), 10_000)
                    else await this.startTimer()
                    return
                case 'discard-timer':
                    if (!this.settings.timerStartedAt) new Notice(t('plugin.timer.notRunning'))
                    else await this.discardTimer()
                    return
                case 'stop-timer':
                    if (!this.settings.timerStartedAt) new Notice(t('plugin.timer.notRunning'))
                    else this.stopTimer()
                    return
                case 'log':
                    return this.openLogPractice(
                        request.minutes !== null ? { minutes: request.minutes } : {}
                    )
                case 'practice-next':
                    return this.openPracticeNext()
                case 'plan':
                    return this.openPlan(request.minutes ?? undefined)
            }
        } catch (error: unknown) {
            new Notice(t('plugin.error', { error: errorText(error) }))
        }
    }

    /** Plan a practice session (from the command, the panel and the URI). */
    private openPlan(minutes: number = this.settings.defaultPlanMinutes): void {
        const model = this.ensureModel()
        new PracticePlanModal(
            this.app,
            model,
            this.items.items(),
            this.settings.rules,
            minutes,
            (minutes, paths) => this.openLogPractice({ minutes, paths }),
            (paths) => void this.usePlanInPanel(paths)
        ).open()
    }

    /** Open (or reveal) the practice panel: the right sidebar, or a tab on mobile. */
    async openPanel(): Promise<PracticePanelView | null> {
        const { workspace } = this.app
        let leaf = workspace.getLeavesOfType(PRACTICE_PANEL_VIEW)[0] ?? null
        if (!leaf) {
            leaf = Platform.isMobile ? workspace.getLeaf('tab') : workspace.getRightLeaf(false)
            if (!leaf) return null
            await leaf.setViewState({ type: PRACTICE_PANEL_VIEW, active: true })
        }
        await workspace.revealLeaf(leaf)
        return leaf.view instanceof PracticePanelView ? leaf.view : null
    }

    /** Redraw open panels, at most twice a second (metadata changes come in bursts). */
    private readonly refreshPanels = debounce(
        () => {
            for (const leaf of this.app.workspace.getLeavesOfType(PRACTICE_PANEL_VIEW)) {
                if (leaf.view instanceof PracticePanelView) leaf.view.refresh()
            }
        },
        500,
        true
    )

    /** Change the panel's list from its latest state (quick clicks never lose one another). */
    private setPanelItems(change: (items: PanelItem[]) => PanelItem[]): Promise<void> {
        return this.updateSettings((draft) => {
            draft.panelItems = change(draft.panelItems)
        })
    }

    /** A listed note was renamed (follow it) or deleted (drop it). */
    private panelPathChanged(oldPath: string, newPath: string | null): void {
        if (!this.settings.panelItems.some((i) => i.path === oldPath)) return
        void this.setPanelItems((items) =>
            newPath === null
                ? items.filter((i) => i.path !== oldPath)
                : items.map((i) => (i.path === oldPath ? { ...i, path: newPath } : i))
        )
    }

    /** A practice plan's items join the panel's session list, which opens. */
    private async usePlanInPanel(paths: string[]): Promise<void> {
        await this.setPanelItems((items) => withPaths(items, paths))
        await this.openPanel()
    }

    /** Log this session from the panel; the logged items leave the list. */
    private logPanelSession(): void {
        const { paths, bpms } = toLog(this.settings.panelItems)
        const onLogged = () =>
            void this.setPanelItems((items) => items.filter((i) => !paths.includes(i.path)))
        if (this.settings.timerStartedAt) this.stopTimer({ paths, bpms, onLogged })
        else this.openLogPractice({ paths, bpms, onLogged })
    }

    private panelDeps(): PracticePanelDeps {
        return {
            model: () => this.noteModel.get(),
            items: () => this.items.items(),
            list: () => this.settings.panelItems,
            setList: (change) => this.setPanelItems(change),
            timer: () => this.timerState(),
            startTimer: () => this.startTimer(),
            togglePause: () => this.togglePause(),
            discardTimer: () => this.discardTimer(),
            logSession: () => this.logPanelSession(),
            planIntoPanel: () => this.openPlan(),
            drill: () => this.openDrill(),
            noteDrill: () => this.openNoteDrill(),
            earTraining: () => this.openNoteDrill(null, 'intervals-ear'),
            tune: (opener) => this.openTuner(opener),
            metronome: this.metronome,
            metronomeDeps: () => this.metronomeDeps(),
            meterOf: (path) => {
                const file = this.app.vault.getFileByPath(path)
                return file ? this.meterOfNote(file) : null
            }
        }
    }

    /** The tuner (#49), one at a time: from its command, or from a button that gets the focus back. */
    openTuner(opener: HTMLElement | null = null): void {
        // Opened again from its command: the button of the window before still gets the focus back.
        const from = opener ?? this.tuner?.opener ?? null
        this.tuner?.close()
        const sound = {
            volume: () => volumeOf(this.settings.playback),
            guitar: () => this.guitarFor()
        }
        const tuner = new TunerModal(
            this.app,
            {
                settings: () => this.settings.tuner,
                save: (change) =>
                    this.updateSettings((draft) => {
                        Object.assign(draft.tuner, change)
                    }),
                naming: () => namingOf(this.settings.notationLayout.naming) ?? 'letters',
                leftHanded: () => this.settings.notationLayout.leftHanded,
                ...sound,
                tone: (win) => new TunerTone(win, sound),
                microphone: (win, events) =>
                    new Microphone(
                        win,
                        { worker: microphoneWorker, worklet: microphoneWorklet },
                        events
                    )
            },
            from,
            () => {
                // A phone closes a window after its animation: another one may be open by then.
                if (this.tuner !== tuner) return false
                this.tuner = null
                return true
            }
        )
        this.tuner = tuner
        tuner.open()
    }

    /** A chord change drill: from the pair picker, or on a given pair (#40). */
    openDrill(pair: DrillPair | null = null, withChord?: string): void {
        if (!this.drills.exerciseType()) {
            new Notice(t('plugin.drill.needsExerciseType'))
            return
        }
        const fields = this.effective().fields
        new DrillModal(
            this.app,
            {
                suggestions: () => this.drills.suggestions(withChord),
                chords: () => this.drills.chords(),
                nameOf: (path) => this.drills.nameOf(path),
                chordSource: (path) => {
                    const file = this.app.vault.getFileByPath(path)
                    const fm = file ? this.app.metadataCache.getFileCache(file)?.frontmatter : null
                    return fm
                        ? blockFromProperties('chord', fm, {
                              names: propertyNamesOf(fields),
                              instrument: 'guitar'
                          })
                        : null
                },
                renderOptions: () => ({
                    ...layoutDefaults(this.settings.notationLayout),
                    voicings: lookupGuitarVoicing
                }),
                seconds: () => this.settings.drillSeconds,
                countIn: () => drillCountIn(this.settings.metronome.countInBars),
                // "3, 2, 1" clicks one a second, in the metronome's sound (#161).
                countInClicks: (seconds) =>
                    this.metronome.countIn({
                        beats: seconds,
                        beatsPerBar: seconds,
                        bpm: 60,
                        lead: 0
                    }),
                save: (p, count) => this.drills.save(p, count),
                log: (path, minutes, note) =>
                    this.openLogPractice({ minutes, paths: [path], note }),
                easiestWay: (p) => this.openEasiestWay(p.a, p.b)
            },
            pair
        ).open()
    }

    /**
     * A note, chord or scale drill (#73), or ear training (#72): from its setting form (on `kind`),
     * or on a given setting.
     */
    openNoteDrill(setting: DrillSetting | null = null, kind?: DrillKind): void {
        const fields = this.effective().fields
        const fm = (path: string | null) => {
            const file = path ? this.app.vault.getFileByPath(path) : null
            return (file && this.app.metadataCache.getFileCache(file)?.frontmatter) || {}
        }
        new NoteDrillModal(
            this.app,
            {
                notes: () => this.noteDrills.drillNotes(),
                noteFor: (s) => this.noteDrills.noteFor(s),
                statsOf: (path) => this.noteDrills.statsOf(path).stats,
                pool: (s) => this.noteDrills.pool(s),
                noteOf: (kind, name, instrument) => this.noteDrills.noteOf(kind, name, instrument),
                createNote: (kind, name, instrument) =>
                    this.noteDrills.createNote(kind, name, instrument),
                grip: (symbol, note) => {
                    const data = fm(note)
                    const raw: unknown = data[fields.frets]
                    const frets =
                        typeof raw === 'string' || typeof raw === 'number'
                            ? parseFrets(String(raw).padStart(6, '0'))
                            : null
                    if (frets) {
                        const rawFingers: unknown = data[fields.fingers]
                        const fingers =
                            typeof rawFingers === 'string' || typeof rawFingers === 'number'
                                ? parseFingers(String(rawFingers).padStart(6, '0'))
                                : frets.map(() => null)
                        return { frets, fingers }
                    }
                    return lookupGuitarVoicing(symbol, 0)
                },
                keys: (symbol, note) => {
                    // As Identify this chord reads them: exact keys, a list, or pitch classes.
                    const pitches = pianoKeys(fm(note)[fields.pitches])
                    return pitches.length ? pitches : (pianoVoicing(symbol)?.pitches ?? null)
                },
                layout: () => {
                    const layout = layoutDefaults(this.settings.notationLayout)
                    return {
                        hand: layout.hand ?? 'right',
                        fretboard: layout.orientation?.fretboard ?? 'horizontal',
                        keyboard: layout.orientation?.keyboard ?? 'horizontal'
                    }
                },
                naming: () => namingOf(this.settings.notationLayout.naming) ?? 'letters',
                rootMark: () => this.settings.notationLayout.rootMark,
                play: () => this.playOptions(),
                rules: () => ({
                    ...this.settings.drills,
                    weakShare: this.settings.drills.weakShare / 100
                }),
                save: (s, answers) => this.noteDrills.save(s, answers),
                addToPanel: (path) => {
                    if (this.settings.panelItems.some((i) => i.path === path)) return
                    void this.setPanelItems((items) => withPaths(items, [path]))
                },
                log: (path, note) => this.openLogPractice({ paths: [path], note })
            },
            setting,
            kind
        ).open()
    }

    /** A new arrangement note for an import, when no note is being edited (not opened yet). */
    private async newArrangementNote(title: string): Promise<TFile> {
        const types = this.ensureModel().learningTypes
        const type =
            types.find((t) => t.kind === 'arrangement' && t.subject === 'guitar') ??
            types.find((t) => t.kind === 'arrangement') ??
            null
        if (!type) throw new Error(t('plugin.import.noArrangementType'))
        const base = safeTitle(title) || 'Imported'
        let name = base
        for (let n = 2; this.noteCreator.exists(type, name); n++) name = `${base} ${n}`
        return this.noteCreator.create(type, { title: name })
    }

    /** Puts an imported block at the cursor, else in a new arrangement note. */
    private async placeImported(
        block: string | ((note: TFile) => Promise<string>),
        title: string,
        what = 'it'
    ): Promise<void> {
        try {
            const { file, created } = await this.imports.place(block, () =>
                this.newArrangementNote(title)
            )
            // Imported: a note that can't be opened is still a good import.
            if (created)
                await this.app.workspace
                    .getLeaf(false)
                    .openFile(file)
                    .catch((error: unknown) => log(`Couldn't open ${file.path}`, 'warn', error))
            new Notice(
                what === 'it'
                    ? t('plugin.import.done', { note: file.basename })
                    : t('plugin.import.doneWhat', { what, note: file.basename })
            )
        } catch (error: unknown) {
            new Notice(
                what === 'it'
                    ? t('plugin.import.failed', { error: errorText(error) })
                    : t('plugin.import.failedWhat', { what, error: errorText(error) })
            )
            throw error
        }
    }

    /**
     * Import a score file (link or inline alphaTex) or a ChordPro file (#19). The file is read and
     * checked before any note is made; a new note is removed again when the import fails.
     */
    private async importFile(): Promise<void> {
        const file = await this.imports.pickFile()
        if (!file) return
        const title = file.name.replace(/\.[^.]+$/, '')
        if (this.imports.isChordPro(file)) {
            let block: string
            try {
                block = await this.imports.chordProBlock(file)
            } catch (error: unknown) {
                new Notice(
                    t('plugin.import.failedWhat', { what: file.name, error: errorText(error) })
                )
                return
            }
            // placeImported says what went wrong.
            await this.placeImported(block, title, file.name).catch((error: unknown) => {
                log(`Import of ${file.name} failed`, 'warn', error)
            })
            return
        }
        let score: PreparedScore
        try {
            score = await this.imports.prepareScore(file)
        } catch (error: unknown) {
            new Notice(t('plugin.import.failedWhat', { what: file.name, error: errorText(error) }))
            return
        }
        new ScoreImportModeModal(this.app, (mode) => {
            let block: string | ((note: TFile) => Promise<string>)
            try {
                block =
                    mode === 'inline'
                        ? this.imports.inlineBlock(score)
                        : (note: TFile) => this.imports.linkBlock(score, note)
            } catch (error: unknown) {
                new Notice(
                    t('plugin.import.failedWhat', { what: file.name, error: errorText(error) })
                )
                return
            }
            this.placeImported(block, title, file.name).catch(async (error: unknown) => {
                // The copied file goes too: a failed import leaves nothing behind.
                if (score.copy) await this.app.fileManager.trashFile(score.copy).catch(() => {})
                log(`Import of ${file.name} failed`, 'warn', error)
            })
        }).open()
    }

    /** Play this chord or scale (#31): what the note's diagram shows, with the playback settings. */
    private playNote(file: TFile, type: LearningType): void {
        const fm = this.app.metadataCache.getFileCache(file)?.frontmatter
        if (!fm) return
        const piano = type.subject === 'piano'
        const language = type.kind === 'chord' ? 'chord' : piano ? 'keyboard' : 'fretboard'
        const source = blockFromProperties(language, fm, {
            names: propertyNamesOf(this.effective().fields),
            instrument: piano ? 'piano' : 'guitar'
        })
        if (!source) {
            new Notice(t('plugin.play.nothingYet'))
            return
        }
        const holder = createDiv()
        const result = renderBlock(language, source, holder, { voicings: lookupGuitarVoicing })
        const diagram = result.el.querySelector('svg[data-mn-pitches]')
        const pitches = (diagram?.getAttribute('data-mn-pitches') ?? '')
            .split(' ')
            .filter(Boolean)
            .map(Number)
        const kind = diagram?.getAttribute('data-mn-play') === 'chord' ? 'chord' : 'scale'
        const sound = diagram?.getAttribute('data-mn-sound') === 'piano' ? 'piano' : 'guitar'
        // A scale runs from its tonic (the root mark), as the diagram's own play bar does.
        const rootMidi = Number(
            diagram?.querySelector('.mn-root[data-midi]')?.getAttribute('data-midi')
        )
        const root = Number.isFinite(rootMidi) ? ((rootMidi % 12) + 12) % 12 : null
        result.destroy()
        if (!pitches.length) {
            new Notice(t('plugin.play.nothing'))
            return
        }
        const settings = this.settings.playback
        const player = this.enginePlayer(activeWindow, file.path)
        const sequence = sequenceOf(kind, pitches, {
            bpm: settings.bpm,
            strum: strumOption(settings).strum ?? (sound === 'piano' ? 0 : DEFAULT_STRUM),
            root,
            sound
        })
        player.play(sequence, {
            sound,
            volume: settings.volume / 100
        })
    }

    /** A chord note as a transition sees it; null without a chord symbol. */
    private heldChord(path: string): HeldChord | null {
        const file = this.app.vault.getFileByPath(path)
        const symbol = file ? this.chordSymbolOf(file) : null
        if (!file || !symbol) return null
        const fm = this.app.metadataCache.getFileCache(file)?.frontmatter
        return {
            name: this.drills.nameOf(path),
            symbol,
            frets: fretsOfProperty(fm?.[this.effective().fields.frets])
        }
    }

    /** Adds a voicing of a chord as its own note (of the note's type, else the guitar chord type). */
    private async addVoicingNote(
        voicing: GeneratedVoicing,
        symbol: string,
        typeOf: string | null
    ): Promise<void> {
        const file = typeOf ? this.app.vault.getFileByPath(typeOf) : null
        const type = (file ? this.items.typeOf(file) : null) ?? this.guitarChordType()
        if (!type) throw new Error(t('plugin.voicing.noType'))
        try {
            const added = await this.voicingNotes.add(
                type,
                voicing,
                symbol,
                this.notation?.status('chord') === 'on'
            )
            new Notice(
                added.existed
                    ? t('plugin.voicing.exists', { note: added.file.basename })
                    : t('plugin.note.added', { note: added.file.basename })
            )
        } catch (error: unknown) {
            new Notice(t('plugin.note.addFailed', { error: errorText(error) }))
            throw error
        }
    }

    /** The easiest way between two chord notes (#57). */
    openEasiestWay(a: string, b: string): void {
        const from = this.heldChord(a)
        const to = this.heldChord(b)
        if (!from || !to) {
            new Notice(t('plugin.transition.needsSymbols'))
            return
        }
        new TransitionModal(this.app, from, to, {
            renderOptions: () => this.modalRenderOptions(),
            add: (voicing, symbol) =>
                this.addVoicingNote(voicing, symbol, symbol === to.symbol ? b : a)
        }).open()
    }

    /**
     * The chord symbols of the chord notes a piece links in its chords property (#67), in order;
     * links that don't lead to a note with a chord symbol are skipped.
     */
    private linkedChordSymbols(file: TFile): string[] {
        const fields = this.effective().fields
        const fm = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
        const raw: unknown = fm[fields.pieceChords]
        return (Array.isArray(raw) ? raw : [raw])
            .filter((link): link is string => typeof link === 'string')
            .map((link) =>
                link
                    .replace(/^\[\[|\]\]$/g, '')
                    .split('|')[0]!
                    .split('#')[0]!
                    .trim()
            )
            .map((link) => this.app.metadataCache.getFirstLinkpathDest(link, file.path))
            .map((note): unknown =>
                note
                    ? (this.app.metadataCache.getFileCache(note)?.frontmatter?.[
                          fields.chordSymbol
                      ] as unknown)
                    : null
            )
            .filter(
                (symbol): symbol is string => typeof symbol === 'string' && symbol.trim() !== ''
            )
    }

    /** Scales for this progression (#67): the key and the scales of a piece's chords. */
    private async openPieceKey(file: TFile): Promise<void> {
        const chords = pieceChords(
            await this.app.vault.cachedRead(file),
            this.linkedChordSymbols(file)
        )
        if (!chords.length) {
            new Notice(t('plugin.pieceKey.noChords', { block: '```chords' }))
            return
        }
        const result = pieceKey(chords)
        if (!result) {
            new Notice(t('plugin.pieceKey.unreadable', { chords: chords.join(' ') }))
            return
        }
        const fields = this.effective().fields
        const fm = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
        const type = learningTypeOf(this.noteModel.get().learningTypes, fm)
        const language = type?.subject === 'piano' ? 'keyboard' : 'fretboard'
        const canSet = type ? type.fields.has(fields.key) : false
        new PieceKeyModal(this.app, {
            name: file.basename,
            result,
            language,
            drawn: this.notation.status(language) === 'on',
            renderOptions: () => this.modalRenderOptions(),
            currentKey: fm[fields.key],
            ...(canSet
                ? {
                      setKey: (key: string) =>
                          this.app.fileManager.processFrontMatter(
                              file,
                              (frontmatter: Record<string, unknown>) => {
                                  frontmatter[fields.key] = key
                              }
                          )
                  }
                : {})
        }).open()
    }

    /**
     * The guitar chord notes by chord symbol, with their frets (#74): the most advanced note of a
     * chord when it has several.
     */
    private chordNotesBySymbol(): Map<string, { path: string; frets: (number | null)[] | null }> {
        const fields = this.effective().fields
        const notes = new Map<string, { path: string; frets: (number | null)[] | null }>()
        const chords = [...this.drills.chords()].sort((x, y) => (y.level ?? 0) - (x.level ?? 0))
        for (const item of chords) {
            const file = this.app.vault.getFileByPath(item.path)
            const fm = file ? this.app.metadataCache.getFileCache(file)?.frontmatter : null
            const raw: unknown = fm?.[fields.chordSymbol]
            const symbol = typeof raw === 'string' ? readChord(raw.trim())?.symbol : null
            if (!symbol || notes.has(symbol)) continue
            const fretsRaw: unknown = fm?.[fields.frets]
            const frets =
                typeof fretsRaw === 'string' || typeof fretsRaw === 'number'
                    ? parseFrets(String(fretsRaw).padStart(6, '0'))
                    : null
            notes.set(symbol, { path: item.path, frets: frets?.length === 6 ? frets : null })
        }
        return notes
    }

    /** Chord change drills from a chart (#74): the piece's changes, hardest first. */
    private async openChartChanges(file: TFile): Promise<void> {
        const sequence = progressionOf(
            await this.app.vault.cachedRead(file),
            Number.POSITIVE_INFINITY
        )
        const changes = chordChanges(sequence)
        if (!changes.length) {
            new Notice(t('plugin.chartChanges.noChange', { block: '```chords' }))
            return
        }
        const notes = this.chordNotesBySymbol()
        const ranked = rankChanges(
            changes,
            (symbol) => notes.get(symbol)?.frets ?? easiestFrets(symbol)
        )
        new ChartChangesModal(this.app, {
            name: file.basename,
            rows: ranked.map((change) => {
                const noteA = notes.get(change.a)?.path ?? null
                const noteB = notes.get(change.b)?.path ?? null
                return {
                    ...change,
                    noteA,
                    noteB,
                    best: noteA && noteB ? this.drills.pairFor(noteA, noteB).best : null
                }
            }),
            drill: (a, b) => this.openDrill(this.drills.pairFor(a, b))
        }).open()
    }

    /**
     * The progressions a note plays in time (#69): each ```progression block as the library draws
     * it (numerals, keys, voicings read there), its chord charts, then its linked chord notes.
     */
    private async backingSources(file: TFile, piano: boolean): Promise<BackingSource[]> {
        const text = await this.app.vault.cachedRead(file)
        const sources: BackingSource[] = []
        progressionFences(text).forEach((block, i) => {
            const holder = createDiv()
            const result = renderBlock('progression', block, holder, {
                voicings: lookupGuitarVoicing,
                ...(piano ? { instrument: 'piano' as const } : {})
            })
            const el = result.el.matches('.mn-progression')
                ? result.el
                : result.el.querySelector('.mn-progression')
            const source = el
                ? progressionBacking(el, t('plugin.backing.progressionName', { n: i + 1 }))
                : null
            result.destroy()
            if (source) sources.push(source)
        })
        // Each chart's chord marks as drawn (#89): the notes they sound ({define} shapes, the
        // capo), read before the offscreen drawing is freed.
        const drawn = (chart: string) => {
            const holder = createDiv()
            const result = renderBlock('chords', chart, holder, {
                voicings: lookupGuitarVoicing,
                ...(piano ? { instrument: 'piano' as const } : {})
            })
            const marks = Array.from(result.el.querySelectorAll('.mn-chord[data-mn-bar]')).map(
                (mark) => {
                    const voicing = mark.getAttribute('data-mn-voicing')
                    return {
                        getAttribute: (name: string) =>
                            name === 'data-mn-voicing' ? voicing : null
                    }
                }
            )
            result.destroy()
            return marks
        }
        const noteTime: unknown =
            this.app.metadataCache.getFileCache(file)?.frontmatter?.[
                this.effective().fields.timeSignature
            ]
        const chart = chartBacking(text, { noteTime, drawn })
        if (chart) sources.push(chart)
        const linked = chordsBacking(this.linkedChordSymbols(file))
        if (linked) sources.push(linked)
        return sources
    }

    /** The strumming pattern notes a note links in its properties (#58), as ```strum text. */
    private linkedPatterns(file: TFile): LinkedPattern[] {
        const fields = this.effective().fields
        const links = this.app.metadataCache.getFileCache(file)?.frontmatterLinks ?? []
        const patterns: LinkedPattern[] = []
        const seen = new Set<string>()
        for (const link of links) {
            const note = this.app.metadataCache.getFirstLinkpathDest(link.link, file.path)
            if (!note || seen.has(note.path)) continue
            seen.add(note.path)
            const fm = this.app.metadataCache.getFileCache(note)?.frontmatter
            const text = fm ? strumSource(fm, fields) : null
            if (text) patterns.push({ name: note.basename, text })
        }
        return patterns
    }

    /** Practice this progression in time (#69): the note's chords as a backing loop. */
    private async openBacking(file: TFile): Promise<void> {
        const type = this.items.typeOf(file)
        const piano = type?.subject === 'piano'
        const sources = await this.backingSources(file, piano)
        if (!sources.length) {
            new Notice(
                t('plugin.backing.nothing', { progression: '```progression', chords: '```chords' })
            )
            return
        }
        const fields = this.effective().fields
        const item = this.itemOf(file)
        const modal = new BackingModal(this.app, {
            name: file.basename,
            sources,
            patterns: this.linkedPatterns(file),
            noteTime: this.app.metadataCache.getFileCache(file)?.frontmatter?.[
                fields.timeSignature
            ] as unknown,
            bpmCurrent: item?.bpmCurrent ?? null,
            bpmTarget: item?.bpmTarget ?? null,
            track: this.backing,
            settings: () => ({
                countIn: this.settings.metronome.countInBars > 0,
                trainerStep: this.settings.metronome.trainerStep,
                trainerBars: this.settings.metronome.trainerBars,
                volume: Math.min(1, Math.max(0, this.settings.playback.volume / 100))
            }),
            playing: (source) => {
                const win = activeWindow
                this.backingWindow = win
                const sound = source.sound ?? (piano ? 'piano' : 'guitar')
                return {
                    window: win,
                    sound,
                    voicings: lookupGuitarVoicing,
                    player: this.enginePlayer(win, file.path),
                    clickSound: this.clickSound
                }
            },
            ...(item
                ? {
                      saveBpm: (bpm: number) =>
                          new BpmModal(
                              this.app,
                              item,
                              this.settings.rules.levels.tempo,
                              async (result) => {
                                  await this.practiceLog.setBpmAndLevel(
                                      item,
                                      result,
                                      result.atTempo ? this.settings.rules.levels.tempo : undefined
                                  )
                              },
                              bpm
                          ).open()
                  }
                : {})
        })
        // Its Play would start a loop the unloaded plugin can't stop: it closes with the plugin.
        this.register(() => modal.close())
        modal.open()
    }

    /** Smooth this progression (#57): the chords of the note's chord charts. */
    /**
     * Simplify this chart (#68): the easier chords and the best capo of the note's chord charts,
     * to switch on in a chart or to insert as a simpler copy.
     */
    private async openSimplifyChart(file: TFile): Promise<void> {
        const text = await this.app.vault.cachedRead(file)
        const charts = noteCharts(text).flatMap((found, index) => {
            const chart = simplerChart(found.body)
            return chart ? [{ index, body: found.body, chart }] : []
        })
        if (!charts.length) {
            new Notice(t('plugin.simplify.noChart', { block: '```chords' }))
            return
        }
        // Written only while the chart is as the window showed it.
        const write = (change: (now: string) => string | null) =>
            this.app.vault
                .process(file, (now) => {
                    const next = change(now)
                    if (next === null) throw new Error(t('tools.simplify.changed'))
                    return next
                })
                .then(() => undefined)
        const indexOf = new Map<SimplifyChartEntry, number>()
        const entries = charts.map(({ index, body, chart }, place) => {
            // Several charts: each with its place, so two with one title can be told apart.
            const name = chart.title ?? t('tools.simplify.chartN', { n: index + 1 })
            const entry: SimplifyChartEntry = {
                label: charts.length > 1 && chart.title ? `${place + 1}. ${name}` : name,
                body,
                chart
            }
            indexOf.set(entry, index)
            return entry
        })
        new SimplifyChartModal(this.app, {
            name: file.basename,
            charts: entries,
            drawn: this.notation.status('chords') === 'on',
            // As the note draws its charts: the chords used row needs the voicing lookup.
            renderOptions: () => ({ ...this.modalRenderOptions(), voicings: lookupGuitarVoicing }),
            naming: () => namingOf(this.settings.notationLayout.naming) ?? 'letters',
            switchOn: (entry) =>
                write((now) =>
                    replaceChart(
                        now,
                        indexOf.get(entry) ?? -1,
                        entry.body,
                        withOptionsOn(entry.body, entry.chart)
                    )
                ),
            insertCopy: (entry) =>
                write((now) =>
                    insertChartAfter(
                        now,
                        indexOf.get(entry) ?? -1,
                        entry.body,
                        simplerCopy(entry.body)
                    )
                )
        }).open()
    }

    private async smoothProgression(file: TFile): Promise<void> {
        const chords = progressionOf(await this.app.vault.cachedRead(file))
        if (chords.length < 2) {
            new Notice(t('plugin.smooth.tooFew', { block: '```chords' }))
            return
        }
        const type = this.guitarChordType()
        new ProgressionModal(this.app, chords, {
            renderOptions: () => this.modalRenderOptions(),
            existing: (voicing, symbol) =>
                type ? (this.voicingNotes.noteWith(type, voicing, symbol)?.basename ?? null) : null,
            ...(type && this.voicingNotes.holdsVoicings(type)
                ? { add: (voicing, symbol) => this.addVoicingNote(voicing, symbol, null) }
                : {})
        }).open()
    }

    /** The metronome's item for a learning note. */
    private metronomeItemOf(file: TFile): MetronomeItem | null {
        const item = this.itemOf(file)
        return item
            ? {
                  path: item.path,
                  name: item.name,
                  bpmCurrent: item.bpmCurrent,
                  bpmTarget: item.bpmTarget,
                  meter: this.meterOfNote(file)
              }
            : null
    }

    /** A note's time signature, as the metronome counts it; null without one it can count (#77). */
    private meterOfNote(file: TFile): ItemMeter | null {
        const value = this.app.metadataCache.getFileCache(file)?.frontmatter?.[
            this.effective().fields.timeSignature
        ] as unknown
        const meter = meterOf(value)
        return meter ? { ...meter, label: meterLabel(String(value), meter) } : null
    }

    /** What the metronome views need from the plugin. */
    metronomeDeps(): MetronomeViewDeps {
        return {
            settings: () => this.settings.metronome,
            saveSettings: (change) =>
                this.updateSettings((draft) => {
                    Object.assign(draft.metronome, change)
                }),
            saveBpm: () => this.saveMetronomeBpm()
        }
    }

    /** Open the metronome (the practice note becomes its item when none is set). */
    openMetronome(): void {
        const active = this.activeLearningNote()
        if (active && !this.metronome.state.item)
            this.metronome.setItem(this.metronomeItemOf(active.file))
        // The panel shows the metronome when it's open; a modal otherwise.
        const panel = this.app.workspace.getLeavesOfType(PRACTICE_PANEL_VIEW)[0]
        if (panel) void this.app.workspace.revealLeaf(panel)
        else new MetronomeModal(this.app, this.metronome, this.metronomeDeps()).open()
    }

    /** Save the metronome's tempo to its item, through Set BPM (which offers "at tempo"). */
    saveMetronomeBpm(): void {
        const target = this.metronome.state.item
        const item = target ? this.items.items().find((i) => i.path === target.path) : null
        if (!item) {
            new Notice(t('plugin.metronome.noNote'))
            return
        }
        new BpmModal(
            this.app,
            item,
            this.settings.rules.levels.tempo,
            async (bpm) => {
                await this.practiceLog.setBpmAndLevel(
                    item,
                    bpm,
                    bpm.atTempo ? this.settings.rules.levels.tempo : undefined
                )
                this.metronome.setItem({
                    ...target!,
                    bpmCurrent: bpm.current ?? target!.bpmCurrent,
                    bpmTarget: bpm.target ?? target!.bpmTarget
                })
            },
            this.metronome.state.bpm
        ).open()
    }

    /** The chord symbol a note stores, read as the blocks read it (words too). */
    private chordSymbolOf(file: TFile): string | null {
        const value = this.app.metadataCache.getFileCache(file)?.frontmatter?.[
            this.effective().fields.chordSymbol
        ] as unknown
        const text = typeof value === 'string' || typeof value === 'number' ? String(value) : ''
        return text.trim() ? (readChord(text.trim())?.symbol ?? null) : null
    }

    /**
     * Every way to play a chord (#54): from a chord note (switch it to another voicing, or add one
     * as its own note), from Add a learning note (pick one), or for any chord typed.
     */
    openVoicings(target: {
        note?: { file: TFile; type: LearningType }
        symbol?: string
        pick?: (voicing: GeneratedVoicing) => void
    }): void {
        const note = target.note
        const symbol = target.symbol ?? (note ? this.chordSymbolOf(note.file) : null)
        const frontmatter = note
            ? this.app.metadataCache.getFileCache(note.file)?.frontmatter
            : undefined
        const current = fretsOfProperty(frontmatter?.[this.effective().fields.frets])
        // New notes go to the note's own type, else the first guitar chord type.
        const type =
            note?.type ??
            this.ensureModel().learningTypes.find(
                (t) => t.kind === 'chord' && t.subject === 'guitar'
            ) ??
            null
        const fail = (message: string, error: unknown): never => {
            new Notice(message)
            throw error
        }
        // Only types whose notes hold frets can take a voicing.
        const holds = type !== null && this.voicingNotes.holdsVoicings(type)
        new VoicingsModal(this.app, {
            symbol,
            current,
            renderOptions: () => this.modalRenderOptions(),
            // No chord given: its frets can be clicked on a fretboard (#76).
            click: { layout: () => this.clickLayout(), play: () => this.playOptions() },
            ...(target.pick ? { pick: (voicing) => target.pick!(voicing) } : {}),
            ...(type && holds && !target.pick
                ? {
                      add: async (voicing, chord) => {
                          try {
                              const added = await this.voicingNotes.add(
                                  type,
                                  voicing,
                                  chord,
                                  this.notation?.status('chord') === 'on'
                              )
                              new Notice(
                                  added.existed
                                      ? t('plugin.voicing.exists', { note: added.file.basename })
                                      : t('plugin.note.added', { note: added.file.basename })
                              )
                              await this.app.workspace.getLeaf(false).openFile(added.file)
                          } catch (error: unknown) {
                              fail(t('plugin.note.addFailed', { error: errorText(error) }), error)
                          }
                      }
                  }
                : {}),
            ...(note && holds && !target.pick
                ? {
                      use: async (voicing) => {
                          try {
                              await this.voicingNotes.use(note.file, note.type, voicing)
                          } catch (error: unknown) {
                              fail(
                                  t('plugin.voicing.changeFailed', { error: errorText(error) }),
                                  error
                              )
                          }
                          new Notice(
                              t('plugin.voicing.nowPlays', {
                                  note: note.file.basename,
                                  frets: formatFrets(voicing.frets)
                              })
                          )
                      },
                      cantUse: (voicing, chord) =>
                          this.voicingNotes.cantUse(note.file, note.type, voicing, chord)
                  }
                : {})
        }).open()
    }

    private activeLearningNote(): { file: TFile; type: LearningType } | null {
        const file = this.app.workspace.getActiveFile()
        const type = file ? this.items.typeOf(file) : null
        return file && type ? { file, type } : null
    }

    private itemOf(file: TFile) {
        return this.items.items().find((i) => i.path === file.path) ?? null
    }

    async startTimer(): Promise<void> {
        if (this.settings.timerStartedAt)
            throw new Error(timerRunningMessage(this.timerState(), Date.now()))
        await this.updateSettings((draft) => {
            draft.timerStartedAt = Date.now()
            draft.timerPausedAt = 0
            draft.timerPausedMs = 0
        })
        this.renderTimer()
        new Notice(t('plugin.timer.started'))
    }

    /** The timer as stored. */
    timerState(): TimerState {
        return {
            startedAt: this.settings.timerStartedAt,
            pausedAt: this.settings.timerPausedAt,
            pausedMs: this.settings.timerPausedMs
        }
    }

    /** Pause a running timer, or resume a paused one; paused time isn't practice (#52). */
    async togglePause(): Promise<void> {
        if (!this.settings.timerStartedAt) return
        const now = Date.now()
        await this.updateSettings((draft) => {
            if (draft.timerPausedAt) {
                draft.timerPausedMs += now - draft.timerPausedAt
                draft.timerPausedAt = 0
            } else draft.timerPausedAt = now
        })
        this.renderTimer()
    }

    /** Open Log practice with the timer's minutes, date and start; the timer clears once logged. */
    stopTimer(preset: Pick<LogPracticePreset, 'paths' | 'bpms' | 'onLogged'> = {}): void {
        const timer = this.timerState()
        if (!timer.startedAt) return
        const elapsed = timerElapsed(timer, Date.now())
        if (elapsed > LONG_TIMER_MS)
            new Notice(t('plugin.timer.tooLong', { elapsed: formatElapsed(elapsed) }))
        this.openLogPractice({
            ...preset,
            minutes: Math.min(timerMinutes(timer, Date.now()), 1440),
            date: isoDate(new Date(timer.startedAt)),
            startTime: clockTime(timer.startedAt),
            onLogged: () => {
                void this.clearTimer()
                preset.onLogged?.()
            },
            onDiscardTimer: () => void this.discardTimer()
        })
    }

    /**
     * Throw the practice timer away without logging it, after a confirmation that says how long it
     * ran. Resolves with true when it was discarded.
     */
    async discardTimer(): Promise<boolean> {
        const timer = this.timerState()
        if (!timer.startedAt) {
            new Notice(t('plugin.timer.notRunning'))
            return false
        }
        const ok = await confirm(this.app, {
            title: t('plugin.timer.discardTitle'),
            message: discardTimerMessage(timer, Date.now()),
            confirm: t('plugin.timer.discardConfirm')
        })
        // The timer may have been stopped or replaced while the question was open.
        if (!ok || this.settings.timerStartedAt !== timer.startedAt) return false
        await this.clearTimer()
        new Notice(t('plugin.timer.discarded'))
        return true
    }

    /**
     * An activity stores more minutes than its time entries and session notes give (typed by hand,
     * or a session removed or shortened): the log left them as they are. Ask once: keep the
     * difference as a "Manual adjustment" time entry, or drop it. The choice joins the log's undo.
     */
    private askActivitySurplus(path: string, decision: LowerDecision, record: UndoRecord): void {
        const name = path.substring(path.lastIndexOf('/') + 1).replace(/\.md$/, '')
        const settle = async (choice: 'keep' | 'drop') => {
            notice.hide()
            if (this.surplusNotice === notice) this.surplusNotice = null
            try {
                const done = await this.practiceLog.settleActivityTime(path, choice)
                if (this.settings.lastLog?.at === record.at && done.keys.length)
                    await this.updateSettings((draft) => {
                        const last = draft.lastLog
                        if (!last) return
                        const own = last.files.find((f) => f.path === path)
                        if (own) own.keys = mergeChanges(own.keys, done.keys)
                        else last.files.push({ path, keys: done.keys })
                    })
                // The difference as recomputed now: the notes may have changed meanwhile.
                new Notice(
                    done.difference === 0
                        ? t('plugin.surplus.nothingLeft', { name })
                        : choice === 'keep'
                          ? t('plugin.surplus.kept', { name, difference: done.difference })
                          : t('plugin.surplus.dropped', {
                                name,
                                difference: done.difference,
                                minutes: done.minutes ?? '?'
                            })
                )
            } catch (error: unknown) {
                new Notice(error instanceof Error ? error.message : String(error))
            }
        }
        const fragment = createFragment((f) => {
            f.createSpan({
                text: `${t('plugin.surplus.question', {
                    name,
                    stored: decision.stored,
                    computed: decision.computed,
                    difference: decision.difference
                })} `
            })
            f.createEl('button', {
                text: t('plugin.surplus.keep'),
                cls: 'mp-notice-undo'
            }).addEventListener('click', () => void settle('keep'))
            f.createEl('button', {
                text: t('plugin.surplus.drop'),
                cls: 'mp-notice-undo'
            }).addEventListener('click', () => void settle('drop'))
        })
        // Stays until answered (or the log is undone): nothing changes without the user's choice.
        this.surplusNotice?.hide()
        const notice = new Notice(fragment, 0)
        this.surplusNotice = notice
    }

    /** The open Keep or Drop question on the last log's activity, hidden when that log is undone. */
    private surplusNotice: Notice | null = null

    /** A notice with an Undo button for the log just written. */
    private noticeWithUndo(message: string, record: UndoRecord): void {
        const fragment = createFragment((f) => {
            f.createSpan({ text: `${message} ` })
            const button = f.createEl('button', {
                text: t('plugin.log.undo'),
                cls: 'mp-notice-undo'
            })
            button.addEventListener('click', () => {
                notice.hide()
                void this.undoLastLog(record)
            })
        })
        const notice = new Notice(fragment, 10_000)
    }

    /** Undo the last practice log, when nothing it wrote changed since. */
    async undoLastLog(expected?: UndoRecord): Promise<UndoResult> {
        const record = this.settings.lastLog
        // A notice's Undo undoes its own log only, never a later one.
        if (!record || (expected && expected.at !== record.at)) {
            const reason = record ? t('plugin.undo.anotherLog') : t('plugin.undo.nothing')
            new Notice(reason)
            return { ok: false, reason }
        }
        const result = await this.practiceLog.undo(record)
        if (!result.ok) {
            new Notice(result.reason)
            return result
        }
        await this.updateSettings((draft) => {
            draft.lastLog = null
        })
        this.surplusNotice?.hide()
        this.surplusNotice = null
        const choice = record.activityChoice
        const kept = choice
            ? ` ${t(
                  choice.kind === 'created'
                      ? 'plugin.undo.activityStays'
                      : 'plugin.undo.activityKeeps',
                  {
                      name: choice.path
                          .substring(choice.path.lastIndexOf('/') + 1)
                          .replace(/\.md$/, '')
                  }
              )}`
            : ''
        new Notice((result.keptKapEntry ? t('plugin.undo.doneKap') : t('plugin.undo.done')) + kept)
        return result
    }

    async clearTimer(): Promise<void> {
        await this.updateSettings((draft) => {
            draft.timerStartedAt = 0
            draft.timerPausedAt = 0
            draft.timerPausedMs = 0
        })
        this.renderTimer()
    }

    private renderTimer(): void {
        const el = this.timerEl
        if (!el) return
        const timer = this.timerState()
        el.toggleClass('mp-is-hidden', !timer.startedAt)
        if (!timer.startedAt) return
        const now = Date.now()
        const stale = staleTimerLabel(timer, now)
        el.toggleClass('mp-timer-stale', stale !== null)
        el.setText(
            stale
                ? `${timer.pausedAt ? '⏸' : '♪'} ${t('plugin.timer.forgotten', { duration: formatDuration(timerAge(timer, now)) })}`
                : `${timer.pausedAt ? '⏸' : '♪'} ${formatElapsed(timerElapsed(timer, now))}`
        )
        el.setAttr(
            'aria-label',
            stale ? t('plugin.timer.staleLabel', { stale }) : t('plugin.statusBar.stopTimerDiscard')
        )
    }

    /** Open Log practice (once: a second call while it is open does nothing). */
    openLogPractice(preset: LogPracticePreset = {}): void {
        if (this.logModal) {
            new Notice(t('plugin.log.alreadyOpen'))
            return
        }
        const model = this.ensureModel()
        const modal = new LogPracticeModal(
            this.app,
            {
                model,
                items: this.items.items(),
                rules: this.settings.rules,
                fields: this.effective().fields,
                rubric: this.settings.rubric,
                sessionTypesFor: (items) => this.practiceLog.sessionTypesFor(items),
                activityFor: (session) => this.practiceLog.activities.choiceFor(session),
                timerFor: (activityPath) => {
                    const activity = activityPath
                        ? this.app.vault.getFileByPath(activityPath)
                        : null
                    const timer = this.practiceLog.timerOn(activity)
                    return timer && activity
                        ? { startedAt: timer.startedAt, activityName: activity.basename }
                        : null
                },
                submit: async (request, options) => {
                    const result = await this.practiceLog.log(request, options)
                    for (const warning of result.warnings) new Notice(warning)
                    if (result.createdActivity)
                        new Notice(
                            t('plugin.log.activityCreated', { name: result.createdActivity })
                        )
                    if (result.reused) new Notice(t('plugin.log.alreadyLogged'))
                    else
                        this.noticeWithUndo(
                            tn('plugin.log.logged', result.items.length),
                            result.undo
                        )
                    const decision = result.activity?.decision
                    // After a run again, the choice joins the original log's undo record.
                    const last = this.settings.lastLog
                    const record =
                        result.reused && last?.sessionPath === result.sessionPath
                            ? last
                            : result.undo
                    if (result.activity && decision)
                        this.askActivitySurplus(result.activity.path, decision, record)
                    if (result.activity?.result === 'missing')
                        new Notice(t('plugin.log.kapMissing'))
                    return result.sessionPath
                        .substring(result.sessionPath.lastIndexOf('/') + 1)
                        .replace(/\.md$/, '')
                },
                onClosed: () => {
                    this.logModal = null
                }
            },
            preset
        )
        this.logModal = modal
        modal.open()
    }

    /** The note model, rebuilt so notes added since the last command count. */
    private ensureModel(): NoteModel {
        const model = this.noteModel.refresh()
        if (model.learningTypes.length === 0)
            new Notice(
                this.noteModel.source === 'starter-kit'
                    ? t('plugin.model.noneStarterKit')
                    : t('plugin.model.noneLocal')
            )
        return model
    }

    /**
     * Load the plugin settings: every stored value is checked against the defaults' shape, so an
     * older or hand-edited data.json can't put a wrong type into the settings. Rules or property
     * names that break the cross-field checks (blocks not adding up to 100…) fall back to defaults.
     */
    async loadSettings() {
        log('Loading settings', 'debug')
        const loaded: unknown = await this.loadData()
        if (!loaded) {
            log('Using default settings', 'debug')
            return
        }
        const settings = settingsFrom(loaded)
        const problem = crossCheck(settings)
        if (problem) {
            const defaults = createDefaultSettings()
            settings.rules = defaults.rules
            settings.fields = defaults.fields
            this.loadProblem = t('plugin.loadProblem.reset', { problem })
        }
        this.settings = produce(settings, () => {})
        log(`Settings loaded`, 'debug', loaded)
    }

    /** Serializes settings writes; see updateSettings. */
    private settingsWriteChain: Promise<void> = Promise.resolve()

    /**
     * Apply a mutation to the settings (via immer) and persist the result.
     * The single write path — the declarative settings tab routes every
     * control edit through here so persistence happens in exactly one place.
     */
    updateSettings(mutator: (draft: Draft<PluginSettings>) => void): Promise<void> {
        // Persist-then-commit: swap memory only after saveData() succeeds, so
        // a rejected write rolls the control back to the on-disk truth.
        // Serialized: writes queue and each mutation derives from the
        // previous COMMITTED state — without this, overlapping calls produce
        // from the same base across the save await and the second commit
        // silently drops the first edit.
        const run = async (): Promise<void> => {
            const next = produce(this.settings, mutator)
            await this.saveData(next)
            const notationChanged = next.notation !== this.settings.notation
            const playAlongChanged = next.playAlong.enabled !== this.settings.playAlong.enabled
            // Property names change what empty blocks draw from, like the layout changes how;
            // playback settings change the diagrams' bars.
            const volume = volumeChange(this.settings.playback, next.playback)
            // Tabs and scores take their engine (#100) and their hand when they are drawn.
            const tabsChanged = tabsRedrawn(this.settings, next)
            const soundChanged = next.metronome.sound !== this.settings.metronome.sound
            const layoutChanged =
                next.notationLayout !== this.settings.notationLayout ||
                next.fields !== this.settings.fields ||
                drawnPlaybackChanged(this.settings.playback, next.playback)
            this.settings = next
            this.refreshPanels()
            this.noteModel?.refresh()
            if (notationChanged) {
                this.notation?.sync()
                this.notation?.refreshOpenNotes()
            }
            if (playAlongChanged) {
                this.playAlong?.sync()
                this.notation?.refreshOpenNotes()
            }
            if (layoutChanged) this.notation?.redrawLayout()
            if (tabsChanged) this.notation?.redrawTabs()
            if (volume !== null) this.applyVolume(volume)
            // A new click sound plays two bars, so it's heard before it's kept (#161).
            if (soundChanged) this.metronome?.preview()
        }
        const p = this.settingsWriteChain.then(run, run)
        this.settingsWriteChain = p.catch(() => {})
        return p
    }
}
