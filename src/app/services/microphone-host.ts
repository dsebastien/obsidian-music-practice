/**
 * The part of the microphone (#153) that runs in its worker: sound in from the worklet, readings
 * out to the plugin. `microphone-worker.ts` gives it its worker.
 */
import { PitchListener } from '../domain/pitch-listener'
import type { ListeningRange, Reading } from '../domain/listening'

/** What the plugin tells the worker. */
export type HostMessage =
    /** Listen to this range from now on; `sound` is where the worklet sends its blocks. */
    | { type: 'listen'; sampleRate: number; range: ListeningRange; sound?: MessagePort }
    /** Drop the sound until `resume`. */
    | { type: 'pause' }
    /** Listen again, `after` seconds of sound from now. */
    | { type: 'resume'; after: number }

/** What the worker tells the plugin: readings, or an empty list once it is ready. */
export type HostAnswer = Reading[]

export function microphoneHost(answer: (readings: HostAnswer) => void): (m: HostMessage) => void {
    let listener: PitchListener | null = null
    let sampleRate = 0
    let paused = false
    /** Samples still to drop. */
    let skip = 0

    const hear = (samples: Float32Array): void => {
        if (paused || !listener) return
        if (skip > 0) {
            skip -= samples.length
            return
        }
        const readings = listener.push(samples)
        if (readings.length) answer(readings)
    }

    return (message) => {
        switch (message.type) {
            case 'listen':
                sampleRate = message.sampleRate
                // The room stays the same, whatever the strings.
                listener = new PitchListener(sampleRate, message.range, listener?.room)
                if (message.sound) {
                    message.sound.onmessage = (event: MessageEvent<Float32Array>) =>
                        hear(event.data)
                    answer([])
                }
                return
            case 'pause':
                paused = true
                listener?.clear()
                return
            case 'resume':
                paused = false
                skip = Math.round(message.after * sampleRate)
        }
    }
}
