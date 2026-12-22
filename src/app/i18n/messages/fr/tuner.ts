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
