import { describe, expect, it } from 'bun:test'
import { TabLinks } from './tab-links'

describe('TabLinks (#165)', () => {
    it('passes calls on until it is cut, then gives the value for after', () => {
        const links = new TabLinks()
        const asked: string[] = []
        const volume = links.give(() => 0.5, 0)
        const read = links.give((file: string) => {
            asked.push(file)
            return file.length
        }, -1)
        expect([volume(), read('abc')]).toEqual([0.5, 3])
        links.cut()
        expect([volume(), read('abcd')]).toEqual([0, -1])
        expect(asked).toEqual(['abc'])
        // Again (the block freed after a redraw): nothing left to cut.
        links.cut()
    })
})
