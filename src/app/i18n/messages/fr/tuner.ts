import type { Translation } from '../../translation'
import type { tunerEn } from '../en/tuner'

/** French texts of the tuner: exactly the keys of the English table. */
export const tunerFr: Translation<typeof tunerEn> = {
    'tuner.title': 'Accordeur',
    'tuner.hint':
        "Sélectionnez une corde pour l'entendre à vide, en boucle. Sélectionnez-la encore pour l'arrêter.",
    'tuner.silent': 'Le volume est à 0. Montez-le dans Réglages → Lecture → Volume.',
    'tuner.sound': "L'accordeur a son propre son, exact : le réglage Son ne s'applique pas.",
    'tuner.soundClean':
        "L'accordeur a son propre son, exact : le réglage Son ne s'applique pas, et votre guitare saturée joue en son clair.",
    'tuner.tuning': 'Accordage',
    'tuner.strings': 'Cordes à vide',
    'tuner.stringNumber': 'Corde {string}',
    'tuner.error.noWebAudio': "Cet appareil n'a pas de Web Audio : l'accordeur ne peut pas jouer.",

    // Le micro
    'tuner.mic': 'Micro',
    'tuner.mic.turnOn': 'Activer le micro',
    'tuner.mic.turnOff': 'Couper le micro',
    'tuner.mic.private': "Aucun son ne quitte cet appareil, et rien n'est enregistré.",
    'tuner.mic.asking': "Autorisez le micro si l'appareil le demande.",
    'tuner.mic.refused':
        "Le micro a été refusé. Autorisez-le pour cette application dans les réglages de l'appareil, puis activez-le de nouveau.",
    'tuner.mic.noDevice': 'Aucun micro trouvé. Branchez-en un, puis activez-le de nouveau.',
    'tuner.mic.inUse':
        'Une autre application utilise peut-être le micro. Fermez-la, puis réessayez.',
    'tuner.mic.notLoaded':
        "La partie de l'accordeur qui écoute ne s'est pas chargée. Réessayez, ou accordez à l'oreille : sélectionnez une corde.",
    'tuner.mic.unavailable':
        "L'accordeur ne peut pas écouter ici. Vous pouvez accorder à l'oreille : sélectionnez une corde.",
    'tuner.mic.gone': "Le micro n'est plus là. Rebranchez-le, puis activez-le.",
    'tuner.mic.suspended': "L'appareil a mis le son en pause.",
    'tuner.mic.resume': 'Écouter de nouveau',

    // Ce qu'il entend
    'tuner.listen.pluck': 'Jouez une corde',
    'tuner.listen.unclear': 'Pas de note claire',
    'tuner.listen.unclear.do': 'Jouez une seule corde.',
    'tuner.listen.playing': 'Écoute en pause',
    'tuner.listen.playing.do': 'La corde sonne.',
    'tuner.listen.which': 'Quelle corde ?',
    'tuner.listen.which.do': 'Sélectionnez votre corde.',
    'tuner.listen.heard': 'Entendu : {note}',
    'tuner.listen.hint':
        "Sélectionnez une corde pour n'accorder qu'elle, par exemple une corde neuve. Une fois qu'elle est accordée, ou si vous la sélectionnez encore, l'accordeur trouve la corde lui-même.",
    'tuner.word.low': 'Trop basse',
    'tuner.word.low.do': 'Tendez la corde.',
    'tuner.word.high': 'Trop haute',
    'tuner.word.high.do': 'Détendez la corde.',
    'tuner.word.almost': 'Presque',
    'tuner.word.almost.do': 'Laissez-la sonner, ou rejouez-la.',
    'tuner.word.inTune': 'Accordée',
    'tuner.spoken': '{string} : {word}.',
    'tuner.next': 'Ensuite : {string}',
    'tuner.next.twin':
        "Ensuite : {string}. Elle a la même note que {twin} : sélectionnez-la d'abord, puis jouez-la.",
    'tuner.next.none': 'Toutes les cordes sont accordées.',
    'tuner.hear': 'Écouter {string}',
    'tuner.hear.stop': 'Arrêter le son',
    'tuner.precision': 'Précision',
    'tuner.precision.normal': 'Normale ({cents} cents)',
    'tuner.precision.fine': 'Fine ({cents} cents)',
    'tuner.weak.normal': 'Lecture moins exacte sur les cordes très graves : {strings}.',
    'tuner.weak.fine': "La précision fine n'est pas fiable sur {strings}.",
    'tuner.weak.fineBass': "La précision fine n'est pas fiable sur une basse.",

    // Le la de référence
    'tuner.reference': 'La de référence',
    'tuner.reference.hertz': '{hertz} Hz',
    'tuner.reference.field': 'Autre (Hz)',
    'tuner.reference.reset': 'Réinitialiser',
    'tuner.reference.resetLabel': 'Réinitialiser le la de référence à {hertz} Hz',
    'tuner.reference.invalid': 'Entrez une référence de {min} à {max} Hz.',

    // Les groupes de la liste des accordages
    'tuner.group.standard': 'Guitare',
    'tuner.group.lowered': 'Guitare, plus grave',
    'tuner.group.drop': 'Guitare, drop',
    'tuner.group.open': 'Guitare, accords ouverts',
    'tuner.group.modal': 'Guitare, modal',
    'tuner.group.regular': 'Guitare, intervalles réguliers',
    'tuner.group.rest': 'Guitare, autres',
    'tuner.group.bass': 'Basse',
    'tuner.group.ukulele': 'Ukulélé',

    // Ce qui change d'un accordage à l'autre (« Mi grave descendu en Ré »)
    'tuner.string.low': '{note} grave',
    'tuner.string.high': '{note} aigu',
    'tuner.string.numbered': '{note} (corde {string})',
    'tuner.change.down': '{string} descendu en {note}',
    'tuner.change.up': '{string} monté en {note}',
    'tuner.change.otherStrings': "Cet accordage demande d'autres cordes."
}
