import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  azioneConRete,
  datiConRete,
  MESSAGGIO_NON_RIUSCITO,
  MESSAGGIO_SENZA_RETE,
} from './azioneServizio'

afterEach(() => vi.restoreAllMocks())

describe('azioneConRete', () => {
  it('senza rete non chiama il server e dice che serve la rete', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const chiamata = vi.fn()
    await expect(azioneConRete(chiamata)).rejects.toThrow(MESSAGGIO_SENZA_RETE)
    expect(chiamata).not.toHaveBeenCalled()
  })

  it('se il server risponde con un errore dice "non riuscito", senza il dettaglio tecnico', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    await expect(azioneConRete(async () => ({ error: { message: 'boom 42501' } }))).rejects.toThrow(
      MESSAGGIO_NON_RIUSCITO,
    )
  })

  it('se va bene non lancia errori', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    await expect(azioneConRete(async () => ({ error: null }))).resolves.toBeUndefined()
  })
})

describe('datiConRete', () => {
  it('restituisce la risposta del server', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    await expect(datiConRete(async () => ({ data: false, error: null }))).resolves.toBe(false)
  })

  it('con un errore del server dice "non riuscito"', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    await expect(datiConRete(async () => ({ data: null, error: {} }))).rejects.toThrow(
      MESSAGGIO_NON_RIUSCITO,
    )
  })
})
