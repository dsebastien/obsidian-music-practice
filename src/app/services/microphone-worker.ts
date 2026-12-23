/** The entry of the microphone's worker. The build embeds it as text (`virtual:microphone-worker`). */
import { microphoneHost } from './microphone-host'
import type { HostAnswer, HostMessage } from './microphone-host'

const worker = self as { postMessage: (answer: HostAnswer) => void }
const host = microphoneHost((readings) => worker.postMessage(readings))
self.onmessage = (event: MessageEvent<HostMessage>) => host(event.data)
