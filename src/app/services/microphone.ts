import { LISTENING } from '../domain/listening'
import type { ListeningRange, Reading } from '../domain/listening'
import type { HostAnswer, HostMessage } from './microphone-host'
import { WORKLET_NAME } from './microphone-sound'

/**
 * Why nothing is heard. `refused`: no permission. `noDevice`: no microphone. `inUse`: another
 * program has it. `notLoaded`: the microphone is there, but the worklet did not load.
 * `unavailable`: this device or window can't. `gone`: unplugged or taken away
 * while it listened. `suspended`: the device stopped the sound; `resume` starts it again.
 */
export type MicrophoneProblem =
    'refused' | 'noDevice' | 'inUse' | 'notLoaded' | 'unavailable' | 'gone' | 'suspended'

/** `asking`: the device may be asking for the permission. */
export type MicrophoneState = 'off' | 'asking' | 'listening'

export interface MicrophoneEvents {
    /** `problem` says why it is off, or why it hears nothing while it listens. */
    state: (state: MicrophoneState, problem: MicrophoneProblem | null) => void
    readings: (readings: Reading[]) => void
}

/** What runs off the main thread, as text: main.js is the only file there is. */
export interface MicrophoneScripts {
    worker: string
    worklet: string
}

/** The window's own classes: a popout window has another set. */
type Web = Window &
    Partial<
        Pick<typeof globalThis, 'AudioContext' | 'AudioWorkletNode' | 'Worker' | 'MessageChannel'>
    > & { URL: typeof URL; Blob: typeof Blob }

/** One opening of the microphone, with everything there is to give back. */
interface Session {
    range: ListeningRange
    paused: boolean
    stream?: MediaStream
    context?: AudioContext
    source?: MediaStreamAudioSourceNode
    node?: AudioWorkletNode
    worker?: Worker
    urls: Set<string>
    /** Waits for the sound to start. */
    timer?: number
}

/** A context starts suspended and runs a moment later; after this long, in ms, it won't alone. */
const START = 1000

/** What `getUserMedia` says. A later step can fail with the same names for other reasons. */
const PROBLEMS: Readonly<Record<string, MicrophoneProblem>> = {
    NotAllowedError: 'refused',
    SecurityError: 'refused',
    NotFoundError: 'noDevice',
    OverconstrainedError: 'noDevice',
    NotReadableError: 'inUse',
    AbortError: 'inUse'
}

const problemOf = (error: unknown): MicrophoneProblem =>
    PROBLEMS[(error as { name?: string } | null)?.name ?? ''] ?? 'unavailable'

/**
 * The microphone (#153): one input, one detector. It says what frequency sounds, never what that
 * means. A worklet passes the sound on, a worker reads it, and nothing is kept or sent anywhere.
 *
 * Each opening is a session of its own. `close` takes the session away at once and gives back what
 * it has; a start that was still waiting (for the permission, for the worklet) sees that it is no
 * longer the current one, and gives back what it just got.
 */
export class Microphone {
    private session: Session | null = null
    private readonly win: Web

    constructor(
        win: Window,
        private readonly scripts: MicrophoneScripts,
        private readonly events: MicrophoneEvents
    ) {
        this.win = win as Web
    }

    /** Asks for the microphone and listens to this range. Never rejects: `events.state` tells. */
    async open(range: ListeningRange): Promise<void> {
        this.release()
        const session: Session = { range, paused: false, urls: new Set() }
        this.session = session
        this.events.state('asking', null)
        try {
            await this.start(session)
        } catch {
            this.fail(session, 'unavailable')
        }
    }

    /** Lets everything go, at once. */
    close(): void {
        if (!this.session) return
        this.release()
        this.events.state('off', null)
    }

    /** Another tuning. */
    setRange(range: ListeningRange): void {
        const { session } = this
        if (!session) return
        session.range = range
        this.listen(session)
    }

    /** A reference tone starts: what the microphone hears now is that tone. */
    pause(): void {
        const { session } = this
        if (!session || session.paused) return
        session.paused = true
        this.tell(session, { type: 'pause' })
    }

    /** The tone stopped: listens again once it has died away. */
    unpause(): void {
        const { session } = this
        if (!session?.paused) return
        session.paused = false
        this.tell(session, { type: 'resume', after: LISTENING.afterTone })
    }

    /** After `suspended`: the device may need a press of the user to give the sound back. */
    resume(): void {
        this.session?.context?.resume().catch(() => {})
    }

    private async start(session: Session): Promise<void> {
        const { win } = this
        const { AudioContext, AudioWorkletNode, Worker, MessageChannel } = win
        // Missing in an old or an insecure web view, whatever the types say.
        const devices = win.navigator.mediaDevices as MediaDevices | undefined
        if (!devices || !AudioContext || !AudioWorkletNode || !Worker || !MessageChannel)
            throw new Error('no microphone here')

        // The filters of a call would bend a string's sound, or take it for noise.
        const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
        let stream: MediaStream
        try {
            stream = await devices.getUserMedia({ audio })
        } catch (error: unknown) {
            this.fail(session, problemOf(error))
            return
        }
        session.stream = stream
        if (this.isOver(session)) return
        for (const track of stream.getTracks()) track.onended = () => this.fail(session, 'gone')

        const context = new AudioContext()
        session.context = context
        if (!context.audioWorklet) throw new Error('no audio worklet here')
        const worklet = this.urlOf(session, this.scripts.worklet)
        try {
            await context.audioWorklet.addModule(worklet)
        } catch {
            this.fail(session, 'notLoaded')
            return
        } finally {
            this.revoke(session, worklet)
        }
        if (this.isOver(session)) return

        // No output: the microphone can't reach the loudspeaker.
        const node = new AudioWorkletNode(context, WORKLET_NAME, {
            numberOfInputs: 1,
            numberOfOutputs: 0,
            channelCount: 1,
            channelCountMode: 'explicit'
        })
        session.node = node
        node.onprocessorerror = () => this.fail(session, 'unavailable')
        const script = this.urlOf(session, this.scripts.worker)
        const worker = new Worker(script)
        session.worker = worker
        worker.onerror = () => this.fail(session, 'unavailable')
        worker.onmessage = (event: MessageEvent<HostAnswer>) => {
            // Its first message: the script is loaded.
            this.revoke(session, script)
            if (event.data.length && this.session === session && !session.paused)
                this.events.readings(event.data)
        }
        // The sound goes from the worklet to the worker, never through this thread.
        const { port1, port2 } = new MessageChannel()
        node.port.postMessage(port1, [port1])
        this.listen(session, port2)
        if (session.paused) this.tell(session, { type: 'pause' })

        session.source = context.createMediaStreamSource(stream)
        session.source.connect(node)
        context.onstatechange = () => this.heardFrom(session, context)
        context.resume().catch(() => {})
        this.events.state('listening', null)
        if (context.state !== 'running')
            session.timer = win.setTimeout(() => this.heardFrom(session, context), START)
    }

    /** What the context says of itself: a phone suspends it for a call or in the background. */
    private heardFrom(session: Session, context: AudioContext): void {
        if (this.session !== session) return
        this.win.clearTimeout(session.timer)
        this.events.state('listening', context.state === 'running' ? null : 'suspended')
    }

    private listen(session: Session, sound?: MessagePort): void {
        const { context, range } = session
        if (!context) return
        this.tell(
            session,
            { type: 'listen', sampleRate: context.sampleRate, range, ...(sound && { sound }) },
            sound
        )
    }

    private tell(session: Session, message: HostMessage, port?: MessagePort): void {
        session.worker?.postMessage(message, port ? [port] : [])
    }

    private urlOf(session: Session, script: string): string {
        const { URL, Blob } = this.win
        const url = URL.createObjectURL(new Blob([script], { type: 'text/javascript' }))
        session.urls.add(url)
        return url
    }

    private revoke(session: Session, url: string): void {
        if (session.urls.delete(url)) this.win.URL.revokeObjectURL(url)
    }

    /** Whether the session was closed while it started; then what it has by now goes too. */
    private isOver(session: Session): boolean {
        if (this.session === session) return false
        this.giveBack(session)
        return true
    }

    private fail(session: Session, problem: MicrophoneProblem): void {
        if (this.isOver(session)) return
        this.release()
        this.events.state('off', problem)
    }

    private release(): void {
        const { session } = this
        this.session = null
        if (session) this.giveBack(session)
    }

    /** Safe to call again: each thing is given back once. */
    private giveBack(session: Session): void {
        const { stream, context, source, node, worker } = session
        this.win.clearTimeout(session.timer)
        delete session.stream
        delete session.context
        delete session.source
        delete session.node
        delete session.worker
        // First the microphone itself: its light goes out now.
        for (const track of stream?.getTracks() ?? []) {
            track.onended = null
            track.stop()
        }
        source?.disconnect()
        if (node) {
            node.onprocessorerror = null
            node.port.postMessage(null)
            node.port.close()
        }
        if (worker) {
            worker.onmessage = worker.onerror = null
            worker.terminate()
        }
        if (context) {
            context.onstatechange = null
            context.close().catch(() => {})
        }
        for (const url of [...session.urls]) this.revoke(session, url)
    }
}
