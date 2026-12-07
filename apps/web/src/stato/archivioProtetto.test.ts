import { afterEach, describe, expect, it, vi } from 'vitest'
import { chiediArchivioProtetto } from './archivioProtetto'

function fingiStorage(storage: unknown) {
  Object.defineProperty(navigator, 'storage', { value: storage, configurable: true })
}

afterEach(() => {
  Object.defineProperty(navigator, 'storage', { value: undefined, configurable: true })
})

describe('archivio protetto', () => {
  it('chiama persist una volta', async () => {
    const persist = vi.fn().mockResolvedValue(true)
    fingiStorage({ persist })
    await chiediArchivioProtetto()
    expect(persist).toHaveBeenCalledTimes(1)
  })
  it('senza supporto o con errore non succede nulla', async () => {
    fingiStorage(undefined)
    await expect(chiediArchivioProtetto()).resolves.toBeUndefined()
    fingiStorage({ persist: vi.fn().mockRejectedValue(new Error('no')) })
    await expect(chiediArchivioProtetto()).resolves.toBeUndefined()
  })
})
