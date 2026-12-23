import { describe, expect, it } from 'bun:test'
import type { Reading } from '../domain/listening'
import type { HostMessage } from './microphone-host'
import { Microphone } from './microphone'

/** A test double typed as what it stands in for (it only has what the code under test reads). */
const fake = <T>(value: unknown): T => value as T

const RANGE = { lowest: 82, highest: 330 }
const reading: Reading = { time: 1, frequency: 110, confidence: 1, level: -20, state: 'note' }

/** A promise settled by hand: a permission question, a worklet that loads. */
function gate<T>() {
    let settle!: { resolve: (value: T) => void; reject: (error: unknown) => void }
    const promise = new Promise<T>((resolve, reject) => (settle = { resolve, reject }))
    return { promise, ...settle }
}
const named = (name: string): Error => Object.assign(new Error(name), { name })
/** Every waiting promise goes on. */
const settled = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

/** A window that counts all it lends: tracks, contexts, workers, URLs, timers. */
function setUp(options: { permission?: Promise<unknown>; worklet?: Promise<void> } = {}) {
    const log: string[] = []
    const asked: unknown[] = []
    const tracks: { onended: (() => void) | null; live: boolean; stop: () => void }[] = []
    const contexts: Context[] = []
    const nodes: Node[] = []
    const workers: Worker[] = []
    const urls = new Set<string>()
    const timers = new Map<number, () => void>()
    let made = 0
    const world = { ...options, startsAs: 'running', nodeFails: false }

    class Context {
        state = world.startsAs
        sampleRate = 48_000
        onstatechange: (() => void) | null = null
        resumed = 0
        audioWorklet = { addModule: () => world.worklet ?? Promise.resolve() }
        constructor() {
            contexts.push(this)
        }
        createMediaStreamSource() {
            return { connect: () => log.push('connected'), disconnect: () => log.push('cut') }
        }
        resume(): Promise<void> {
            this.resumed++
            return Promise.resolve()
        }
        close(): Promise<void> {
            this.state = 'closed'
            return Promise.resolve()
        }
        to(state: string): void {
            this.state = state
            this.onstatechange?.()
        }
    }
    class Node {
        onprocessorerror: (() => void) | null = null
        sent: unknown[] = []
        closed = false
        port = {
            postMessage: (message: unknown) => this.sent.push(message),
            close: () => (this.closed = true)
        }
        constructor(
            _context: unknown,
            _name: string,
            readonly options: AudioWorkletNodeOptions
        ) {
            if (world.nodeFails) throw named('InvalidStateError')
            nodes.push(this)
        }
    }
    class Worker {
        onmessage: ((event: { data: Reading[] }) => void) | null = null
        onerror: (() => void) | null = null
        ended = false
        told: HostMessage[] = []
        constructor(readonly url: string) {
            workers.push(this)
        }
        postMessage(message: HostMessage): void {
            this.told.push(message)
        }
        terminate(): void {
            this.ended = true
        }
    }
    const grant = (): unknown => {
        const track = { onended: null, live: true, stop: () => void (track.live = false) }
        tracks.push(track)
        return { getTracks: () => [track] }
    }
    const devices = {
        getUserMedia: async (wanted: unknown) => {
            asked.push(wanted)
            await world.permission
            return grant()
        }
    }
    const web = {
        navigator: { mediaDevices: devices } as { mediaDevices?: unknown },
        AudioContext: Context as unknown,
        AudioWorkletNode: Node,
        Worker: Worker as unknown,
        MessageChannel: class {
            port1 = 'port1'
            port2 = 'port2'
        },
        Blob: class {},
        URL: {
            createObjectURL: () => {
                urls.add(`blob:${++made}`)
                return `blob:${made}`
            },
            revokeObjectURL: (url: string) => urls.delete(url)
        },
        setTimeout: (run: () => void) => {
            timers.set(++made, run)
            return made
        },
        clearTimeout: (id: number) => timers.delete(id)
    }
    const heard: Reading[] = []
    const microphone = new Microphone(
        fake<Window>(web),
        { worker: 'worker', worklet: 'worklet' },
        {
            state: (state, problem) => log.push(problem ? `${state} ${problem}` : state),
            readings: (readings) => heard.push(...readings)
        }
    )
    /** What is still alive: nothing, once the microphone is closed. */
    const alive = () => ({
        tracks: tracks.filter((t) => t.live).length,
        contexts: contexts.filter((c) => c.state !== 'closed').length,
        nodes: nodes.filter((n) => !n.closed || n.sent.at(-1) !== null).length,
        workers: workers.filter((w) => !w.ended).length,
        urls: urls.size,
        timers: timers.size
    })
    return {
        microphone,
        web,
        world,
        log,
        asked,
        tracks,
        contexts,
        nodes,
        workers,
        timers,
        heard,
        alive
    }
}
const NOTHING = { tracks: 0, contexts: 0, nodes: 0, workers: 0, urls: 0, timers: 0 }

describe('the microphone, open', () => {
    it('asks for the plain sound, and sends it from the worklet to the worker', async () => {
        const { microphone, asked, log, nodes, workers, contexts } = setUp()
        await microphone.open(RANGE)
        // Some devices start it suspended: it is told to run.
        expect(contexts[0]!.resumed).toBe(1)
        expect(asked).toEqual([
            {
                audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
            }
        ])
        expect(log).toEqual(['asking', 'connected', 'listening'])
        // Two ends of one channel; and no output: the input can't be heard.
        expect(nodes[0]!.sent).toEqual(['port1'])
        expect(nodes[0]!.options.numberOfOutputs).toBe(0)
        expect(workers[0]!.told).toEqual([
            { type: 'listen', sampleRate: 48_000, range: RANGE, sound: fake<MessagePort>('port2') }
        ])
    })

    it('gives the readings, and keeps no URL once the worker runs', async () => {
        const { microphone, workers, heard, alive } = setUp()
        await microphone.open(RANGE)
        expect(alive().urls).toBe(1)
        workers[0]!.onmessage!({ data: [] })
        expect(alive().urls).toBe(0)
        expect(heard).toEqual([])
        workers[0]!.onmessage!({ data: [reading, reading] })
        expect(heard).toEqual([reading, reading])
    })

    it('listens to another range without a new start', async () => {
        const { microphone, workers, asked } = setUp()
        await microphone.open(RANGE)
        microphone.setRange({ lowest: 41, highest: 98 })
        expect(asked).toHaveLength(1)
        expect(workers[0]!.told.at(-1)).toEqual({
            type: 'listen',
            sampleRate: 48_000,
            range: { lowest: 41, highest: 98 }
        })
    })

    it('does not read a reference tone, nor its end', async () => {
        const { microphone, workers, heard } = setUp()
        await microphone.open(RANGE)
        microphone.pause()
        microphone.pause()
        // On its way when the tone started.
        workers[0]!.onmessage!({ data: [reading] })
        expect(heard).toEqual([])
        microphone.unpause()
        microphone.unpause()
        expect(workers[0]!.told.slice(1)).toEqual([
            { type: 'pause' },
            { type: 'resume', after: 0.3 }
        ])
        workers[0]!.onmessage!({ data: [reading] })
        expect(heard).toHaveLength(1)
    })

    it('does not read a tone that started before the microphone did', async () => {
        const permission = gate<unknown>()
        const { microphone, workers } = setUp({ permission: permission.promise })
        const open = microphone.open(RANGE)
        microphone.pause()
        permission.resolve(null)
        await open
        expect(workers[0]!.told.map((m) => m.type)).toEqual(['listen', 'pause'])
    })
})

describe('what can go wrong', () => {
    for (const [name, problem] of [
        ['NotAllowedError', 'refused'],
        ['SecurityError', 'refused'],
        ['NotFoundError', 'noDevice'],
        ['OverconstrainedError', 'noDevice'],
        ['NotReadableError', 'inUse'],
        ['AbortError', 'inUse'],
        ['TypeError', 'unavailable']
    ] as const)
        it(`${name} is "${problem}"`, async () => {
            const { microphone, log, alive } = setUp({ permission: Promise.reject(named(name)) })
            await microphone.open(RANGE)
            expect(log).toEqual(['asking', `off ${problem}`])
            expect(alive()).toEqual(NOTHING)
        })

    it('a device with no microphone, audio or worker says that it can not', async () => {
        for (const missing of ['devices', 'AudioContext', 'Worker'] as const) {
            const { microphone, web, log, asked } = setUp()
            if (missing === 'devices') delete web.navigator.mediaDevices
            else web[missing] = undefined
            await microphone.open(RANGE)
            expect(log).toEqual(['asking', 'off unavailable'])
            expect(asked).toEqual([])
        }
    })

    it('a start that fails after the permission gives the microphone back', async () => {
        const noWorklet = setUp({ worklet: Promise.reject(named('AbortError')) })
        const noNode = setUp()
        noNode.world.nodeFails = true
        for (const { microphone, tracks, alive } of [noWorklet, noNode]) {
            await microphone.open(RANGE)
            expect(tracks).toHaveLength(1)
            expect(alive()).toEqual(NOTHING)
        }
        // The microphone was given, so no other app has it, whatever the error is called.
        expect(noWorklet.log.at(-1)).toBe('off notLoaded')
        expect(noNode.log.at(-1)).toBe('off unavailable')
    })

    it('a microphone unplugged while it listens is "gone", with everything given back', async () => {
        const { microphone, tracks, log, alive } = setUp()
        await microphone.open(RANGE)
        tracks[0]!.onended!()
        expect(log.at(-1)).toBe('off gone')
        expect(alive()).toEqual(NOTHING)
    })

    it('a worker or a worklet that breaks closes the microphone', async () => {
        for (const breaks of ['worker', 'worklet']) {
            const { microphone, workers, nodes, log, alive } = setUp()
            await microphone.open(RANGE)
            if (breaks === 'worker') workers[0]!.onerror!()
            else nodes[0]!.onprocessorerror!()
            expect(log.at(-1)).toBe('off unavailable')
            expect(alive()).toEqual(NOTHING)
        }
    })

    it('a suspended device says so, and starts again', async () => {
        const { microphone, contexts, log } = setUp()
        await microphone.open(RANGE)
        contexts[0]!.to('interrupted')
        expect(log.at(-1)).toBe('listening suspended')
        const before = contexts[0]!.resumed
        microphone.resume()
        expect(contexts[0]!.resumed).toBe(before + 1)
        contexts[0]!.to('running')
        expect(log.at(-1)).toBe('listening')
    })

    it('a context that starts late is no problem, one that does not start is', async () => {
        const late = setUp()
        late.world.startsAs = 'suspended'
        await late.microphone.open(RANGE)
        expect(late.log.at(-1)).toBe('listening')
        late.contexts[0]!.to('running')
        expect(late.log.at(-1)).toBe('listening')
        expect(late.timers.size).toBe(0)

        const never = setUp()
        never.world.startsAs = 'suspended'
        await never.microphone.open(RANGE)
        for (const run of [...never.timers.values()]) run()
        expect(never.log.at(-1)).toBe('listening suspended')
        expect(never.timers.size).toBe(0)
    })
})

describe('the microphone, closed', () => {
    it('gives everything back, once', async () => {
        const { microphone, contexts, log, alive, workers, heard } = setUp()
        contexts.length = 0
        await microphone.open(RANGE)
        const { onmessage } = workers[0]!
        microphone.close()
        microphone.close()
        expect(alive()).toEqual(NOTHING)
        expect(log).toEqual(['asking', 'connected', 'listening', 'cut', 'off'])
        expect(workers[0]!.onmessage).toBeNull()
        // A reading that was on its way.
        onmessage!({ data: [reading] })
        expect(heard).toEqual([])
    })

    it('leaves no timer when it closes before the sound starts', async () => {
        const { microphone, world, alive } = setUp()
        world.startsAs = 'suspended'
        await microphone.open(RANGE)
        expect(alive().timers).toBe(1)
        microphone.close()
        expect(alive()).toEqual(NOTHING)
    })

    it('while the permission is asked: a late yes turns no microphone on', async () => {
        const permission = gate<unknown>()
        const { microphone, log, alive, tracks, contexts } = setUp({
            permission: permission.promise
        })
        const open = microphone.open(RANGE)
        microphone.close()
        permission.resolve(null)
        await open
        expect(tracks).toHaveLength(1)
        expect(contexts).toHaveLength(0)
        expect(alive()).toEqual(NOTHING)
        expect(log).toEqual(['asking', 'off'])
    })

    it('while the permission is asked: a late no is not said', async () => {
        const permission = gate<unknown>()
        const { microphone, log } = setUp({ permission: permission.promise })
        const open = microphone.open(RANGE)
        microphone.close()
        permission.reject(named('NotAllowedError'))
        await open
        expect(log).toEqual(['asking', 'off'])
    })

    it('while the worklet loads', async () => {
        const worklet = gate<void>()
        const { microphone, alive, contexts, nodes } = setUp({ worklet: worklet.promise })
        const open = microphone.open(RANGE)
        await settled()
        expect(contexts).toHaveLength(1)
        microphone.close()
        expect(alive()).toEqual(NOTHING)
        worklet.resolve()
        await open
        expect(nodes).toHaveLength(0)
        expect(alive()).toEqual(NOTHING)
    })

    it('and opened again at once: the first start does not touch the second', async () => {
        const first = gate<unknown>()
        const { microphone, world, alive, tracks, log, workers, heard } = setUp({
            permission: first.promise
        })
        const one = microphone.open(RANGE)
        microphone.close()
        delete world.permission
        await microphone.open(RANGE)
        first.resolve(null)
        await one
        expect(tracks.map((t) => t.live)).toEqual([true, false])
        expect(alive()).toMatchObject({ tracks: 1, contexts: 1, nodes: 1, workers: 1 })
        expect(log.at(-1)).toBe('listening')
        workers[0]!.onmessage!({ data: [reading] })
        expect(heard).toHaveLength(1)
        microphone.close()
        expect(alive()).toEqual(NOTHING)
    })

    it('by a second open: one microphone at a time', async () => {
        const { microphone, alive } = setUp()
        await microphone.open(RANGE)
        await microphone.open(RANGE)
        expect(alive()).toMatchObject({ tracks: 1, contexts: 1, nodes: 1, workers: 1 })
    })
})
