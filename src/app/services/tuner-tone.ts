import { pluckedString } from '@dsebastien/music-notation'
import type { GuitarSound } from '../domain/playback'
import { pluckOf, pluckRate } from '../domain/tuner'
import { t } from '../i18n/i18n'

/** How long a string rings before it is plucked again, in seconds. */
const TURN = 3
/** How long it takes to fall silent at the end of a turn, in seconds. */
const FADE = 0.08
/** The time constant of a stop and of a new volume, in seconds: short, but no click. */
const GLIDE = 0.01

export interface TunerToneDeps {
    /** 0 to 1, read when a string starts. */
    volume: () => number
    /** Settings → Playback → Guitar sound, read when a string starts. */
    guitar: () => GuitarSound
}

/**
 * The tone of the tuner (#49): one open string in a loop, at its exact pitch.
 *
 * It plays the light synthesizer's string (`pluckedString`), whatever the sound engine: no engine
 * plays a note within 1 cent. Measured on the six strings: the sound pack is up to 11 cents off
 * and moves while a note rings, the built-in soundfont up to 8, the light player up to 12 (it
 * varies each note on purpose). The string's own error is known, and corrected by its speed.
 */
export class TunerTone {
    private context: AudioContext | null = null
    private playing: { midi: number; source: AudioBufferSourceNode; gain: GainNode } | null = null
    private readonly strings = new Map<string, AudioBuffer>()
    private destroyed = false

    constructor(
        private readonly win: Window,
        private readonly deps: TunerToneDeps
    ) {}

    /** Plays a string until `stop`, in place of the one that sounds. Throws without Web Audio. */
    play(midi: number, reference: number): void {
        if (this.destroyed) return
        const context = this.contextNow()
        this.stop()
        context.resume().catch(() => {})
        const gain = context.createGain()
        gain.gain.value = this.deps.volume()
        gain.connect(context.destination)
        const source = context.createBufferSource()
        source.buffer = this.stringOf(context, midi)
        source.loop = true
        source.playbackRate.value = pluckRate(midi, context.sampleRate, reference)
        source.connect(gain)
        source.onended = () => gain.disconnect()
        source.start()
        this.playing = { midi, source, gain }
    }

    /** The string that sounds moves to this reference at once. */
    setReference(reference: number): void {
        if (!this.playing || !this.context) return
        this.playing.source.playbackRate.setTargetAtTime(
            pluckRate(this.playing.midi, this.context.sampleRate, reference),
            this.context.currentTime,
            GLIDE
        )
    }

    /** The string that sounds takes this volume (0 to 1) at once. */
    setVolume(volume: number): void {
        if (this.context)
            this.playing?.gain.gain.setTargetAtTime(volume, this.context.currentTime, GLIDE)
    }

    stop(): void {
        if (!this.playing || !this.context) return
        const { source, gain } = this.playing
        this.playing = null
        const now = this.context.currentTime
        gain.gain.setTargetAtTime(0, now, GLIDE)
        source.stop(now + GLIDE * 5)
    }

    /** Stops the sound and lets the audio device go, for good. */
    destroy(): void {
        this.stop()
        this.destroyed = true
        const context = this.context
        this.context = null
        this.strings.clear()
        // Once the fade is over: closed at once, the string would end with a click.
        if (context) this.win.setTimeout(() => void context.close().catch(() => {}), 100)
    }

    private contextNow(): AudioContext {
        const Context = (this.win as Window & { AudioContext?: typeof AudioContext }).AudioContext
        if (!Context) throw new Error(t('tuner.error.noWebAudio'))
        return (this.context ??= new Context())
    }

    /** One turn of a string: a pluck that rings, then falls silent. */
    private stringOf(context: AudioContext, midi: number): AudioBuffer {
        const guitar = this.deps.guitar()
        const key = `${guitar}:${midi}`
        let buffer = this.strings.get(key)
        if (!buffer) {
            const rate = context.sampleRate
            const data = pluckedString(midi, rate, TURN, Math.random, pluckOf(guitar))
            const fade = Math.round(FADE * rate)
            for (let i = 0; i < fade; i++) data[data.length - 1 - i]! *= i / fade
            buffer = context.createBuffer(1, data.length, rate)
            buffer.getChannelData(0).set(data)
            this.strings.set(key, buffer)
        }
        return buffer
    }
}
