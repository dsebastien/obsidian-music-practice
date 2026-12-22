/** English texts of the tuner (the source; keys are `tuner.*`). */
export const tunerEn = {
    'tuner.title': 'Tuner',
    'tuner.hint':
        'Select a string to hear its open note again and again. Select it once more to stop.',
    'tuner.silent': 'The volume is at 0. Raise it in Settings → Playback → Volume.',
    'tuner.sound': "The tuner has its own exact sound: the Sound setting doesn't apply.",
    'tuner.soundClean':
        "The tuner has its own exact sound: the Sound setting doesn't apply, and your overdriven guitar plays clean.",
    'tuner.tuning': 'Tuning',
    'tuner.strings': 'Open strings',
    'tuner.stringNumber': 'String {string}',
    'tuner.error.noWebAudio': "This device has no Web Audio: the tuner can't play.",

    // The reference A
    'tuner.reference': 'Reference A',
    'tuner.reference.hertz': '{hertz} Hz',
    'tuner.reference.field': 'Other (Hz)',
    'tuner.reference.reset': 'Reset',
    'tuner.reference.resetLabel': 'Reset the reference A to {hertz} Hz',
    'tuner.reference.invalid': 'Enter a reference from {min} to {max} Hz.',

    // The groups of the list of tunings
    'tuner.group.standard': 'Guitar',
    'tuner.group.lowered': 'Guitar, lowered',
    'tuner.group.drop': 'Guitar, drop',
    'tuner.group.open': 'Guitar, open',
    'tuner.group.modal': 'Guitar, modal',
    'tuner.group.regular': 'Guitar, regular intervals',
    'tuner.group.rest': 'Guitar, other',
    'tuner.group.bass': 'Bass',
    'tuner.group.ukulele': 'Ukulele',

    // What changes from one tuning to another ("Low E down to D")
    'tuner.string.low': 'low {note}',
    'tuner.string.high': 'high {note}',
    'tuner.string.numbered': '{note} (string {string})',
    'tuner.change.down': '{string} down to {note}',
    'tuner.change.up': '{string} up to {note}',
    'tuner.change.otherStrings': 'This tuning needs other strings.'
} as const
