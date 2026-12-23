/**
 * The audio worklet of the microphone (#153). The build embeds it as text
 * (`virtual:microphone-worklet`). It hands the sound to the worker in blocks and does nothing
 * else, because it runs in the audio callback. Its messages: the port to send the blocks to, or
 * `null` to end.
 */
import { BLOCK, WORKLET_NAME } from './microphone-sound'

// The worklet's own globals: TypeScript's DOM library doesn't have them.
declare const AudioWorkletProcessor: new () => { readonly port: MessagePort }
declare const registerProcessor: (name: string, processor: unknown) => void

registerProcessor(
    WORKLET_NAME,
    class extends AudioWorkletProcessor {
        private block = new Float32Array(BLOCK)
        private filled = 0
        private to: MessagePort | null = null
        private ended = false

        constructor() {
            super()
            this.port.onmessage = ({ data }: MessageEvent<MessagePort | null>) => {
                if (!data) {
                    this.ended = true
                    this.to?.close()
                }
                this.to = data
            }
        }

        /** Writes to no output: the microphone is never heard. */
        process([input]: Float32Array[][]): boolean {
            const samples = input?.[0]
            if (samples && this.to)
                for (const sample of samples) {
                    this.block[this.filled++] = sample
                    if (this.filled < BLOCK) continue
                    this.to.postMessage(this.block, [this.block.buffer])
                    this.block = new Float32Array(BLOCK)
                    this.filled = 0
                }
            return !this.ended
        }
    }
)
