# Domain Model

Code: `src/app/domain/`. Pure TypeScript, no Obsidian imports; rules in `Business Rules.md`.

- **Rules** (`rules.ts`): `PracticeRules`, every number the rules use (levels, review, score, plan); `createDefaultRules()`. Every domain function takes `rules` (default `DEFAULT_RULES`).
- **Fields** (`fields.ts`): `FieldNames`, the frontmatter property names (configurable).
- **Mastery** (`mastery.ts`): `levelOf(value)` reads the number of a status value, `labelFor(level, values)`, `isActiveLevel(level, rules)`.
- **Review** (`review.ts`): `reviewStatus`, `reviewOutcome`, `intervalOnLevelChange` (light SM-2).
- **Practice** (`practice.ts`): `LearningItemInput` (read from a note) and `LearningItem` (plus derived state: review, BPM progress, prerequisites, ready, unlocks, focus, score), `computeItems`, `practiceNext`, `readyToLearn`.
- **Plan** (`plan.ts`): `buildPlan(items, minutes, rules)` → warm-up / focus / review / fun blocks adding up to the session.
- **Log** (`log.ts`): `LogRequest` (with `activity`) and `validateLogRequest`, `itemUpdate` / `levelChange` (what a practiced or re-levelled note gets; no minutes), `freshItem` (the item as its frontmatter says at write time), `applyItemUpdate`, `holdsLog` (a session note that already holds a log: a run again), `splitMinutes`, session naming.
- **Item time** (`item-time.ts`): `sessionItemMinutes` (what one session note gives each item: `practiced_minutes`, else an even share), `planItemTime` (recompute, never lowered on its own), `practicedMinutesValues`.
- **Activity time** (`activity-time.ts`): `planActivityTime` / `applyActivityTime` (entries + linked sessions; a higher stored total gives a `decision`; `lower: keep|drop` settles it), `linkedSessionOf`, `createdDayStart`.
- **Session activities** (`session-activities.ts`): `activityForSessionType` (mapped, conflict, unmapped from `session_types`), `usesSessionTypes`, `withSessionType` / `withoutSessionType`, `proposedActivityName`, `closestActivities`.
- **Note model** (`note-model.ts`): `LearningType`, `SessionType` (with `typeName`, the note type name activities list), `buildNoteModel` from type descriptors (OSK), `noteTypeSlug` (the Starter Kit's slug rule).
- **Standalone model** (`local-model.ts`): `LocalModelSettings`, `buildLocalModel` from observed notes, `expandTokens`.
- **Item reader** (`item-reader.ts`): `tagsOf`, `mergeTags`, `learningTypeOf` (most specific type wins), `toLearningItemInput`.
- **Rubric** (`rubric.ts`): rubric texts per kind group, by role; `rubricFor(kind, rubric, rules)`.
- **Chord** (`chord.ts`): `parseChord` (symbol → ASCII name, root, quality), `chordTitle`, `safeTitle`.
- **Template render** (`template-render.ts`): `renderTemplate` (a Templater template without its scripts), `fillSection`.
- **Notation notes** (`notation-note.ts`): what chord and scale notes get from the notation library (frets and fingers text, the empty block, property names), `chordFromNotes`; **Notation layout** (`notation-layout.ts`): the default orientation and hand.
- **Panel** (`panel.ts`): the practice panel's list and what Log this session sends.
- **Tuner** (`tuner.ts`): the strings of a tuning, the reference A, what changes between two tunings, the exact speed of a string's tone, the strings the microphone reads less exactly.
- **Listening** (`listening.ts`): the `Reading`, and `LISTENING`, every number of the microphone and the tuner's needle; `pitch-detector.ts` (one window → frequency and confidence: normalized autocorrelation with fft.js), `pitch-listener.ts` (sound → readings: filters, plucks, the level of the room, jumps, smoothing).
- **Tuning check** (`tuning-check.ts`): readings → the string, its distance, the word, the ticks, the next string, what to speak.
- **Metronome** (`metronome.ts`): tempo bounds, click kinds, the speed trainer's BPM, tap tempo; a run as a `Place` and the `Step` from it (`stepFrom`: what the next click is, and the place after it), so clicks can be skipped or taken back without losing the count (#169).
- **Drill** (`drill.ts`): chord pairs, pair titles, best and last counts.
- **Undo** (`undo.ts`): the record a log keeps (keys before and after, the session note, `reused` for a run again) and what undoing restores or refuses; `mergeChanges` (a Keep or Drop on top of the log).
- **Voicings** (`voicings.ts`): the voicings modal's filters → the library's options, shape values for a note type, `shapeConflict` (a note only takes voicings of its own shape), free titles for new voicing notes, frets read from a property.
- **Triads** (`triads.ts`): string sets, triad note titles.
- **Progression** (`progression.ts`): the chords of a note's chord charts, in order.
- **Playback** (`playback.ts`): engines and defaults, the library's `play` option.
- **Timer** (`timer.ts`), **Dates** (`dates.ts`): formatting and date helpers (the timer counts paused time out).
