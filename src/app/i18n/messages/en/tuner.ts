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

    // The microphone
    'tuner.mic': 'Microphone',
    'tuner.mic.turnOn': 'Turn on the microphone',
    'tuner.mic.turnOff': 'Turn off the microphone',
    'tuner.mic.private': 'No sound leaves this device, and nothing is recorded.',
    'tuner.mic.asking': 'Allow the microphone if your device asks.',
    'tuner.mic.refused':
        'The microphone was refused. Allow it for this app in the settings of your device, then turn it on again.',
    'tuner.mic.noDevice': 'No microphone found. Connect one, then turn it on again.',
    'tuner.mic.inUse': 'Another app may be using the microphone. Close that app, then try again.',
    'tuner.mic.notLoaded':
        "The part of the tuner that listens didn't load. Try again, or tune by ear: select a string.",
    'tuner.mic.unavailable':
        "The tuner can't listen here. You can still tune by ear: select a string.",
    'tuner.mic.gone': 'The microphone is gone. Connect it again, then turn it on.',
    'tuner.mic.suspended': 'Your device paused the sound.',
    'tuner.mic.resume': 'Listen again',

    // What it hears
    'tuner.listen.pluck': 'Pluck a string',
    'tuner.listen.unclear': 'No clear note',
    'tuner.listen.unclear.do': 'Pluck one string.',
    'tuner.listen.playing': 'Not listening',
    'tuner.listen.playing.do': 'The string plays.',
    'tuner.listen.which': 'Which string?',
    'tuner.listen.which.do': 'Select your string.',
    'tuner.listen.heard': 'Heard: {note}',
    'tuner.listen.hint':
        'Select a string to keep to it, for example a new one. Once it is in tune, or when you select it again, the tuner finds the string itself.',
    'tuner.word.low': 'Too low',
    'tuner.word.low.do': 'Tighten the string.',
    'tuner.word.high': 'Too high',
    'tuner.word.high.do': 'Loosen the string.',
    'tuner.word.almost': 'Almost',
    'tuner.word.almost.do': 'Let it ring, or pluck it again.',
    'tuner.word.inTune': 'In tune',
    'tuner.spoken': '{string}: {word}.',
    'tuner.next': 'Next: {string}',
    'tuner.next.twin':
        'Next: {string}. It has the same note as {twin}: select it first, then pluck it.',
    'tuner.next.none': 'All the strings are in tune.',
    'tuner.hear': 'Hear {string}',
    'tuner.hear.stop': 'Stop the sound',
    'tuner.precision': 'Precision',
    'tuner.precision.normal': 'Normal ({cents} cents)',
    'tuner.precision.fine': 'Fine ({cents} cents)',
    'tuner.weak.normal': 'Read less exactly, because it is so low: {strings}.',
    'tuner.weak.fine': 'Fine is not reliable on {strings}.',
    'tuner.weak.fineBass': 'Fine is not reliable on a bass.',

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
