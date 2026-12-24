import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { creaServizioSupabase } from './servizioSupabase'
import { CHIAVE_SESSIONE, dimenticaSessione, utenteSalvato } from './sessioneTelefono'

const adesso = () => Math.floor(Date.now() / 1000)

const salva = (cambi: object = {}) =>
  localStorage.setItem(
    CHIAVE_SESSIONE,
    JSON.stringify({
      access_token: 'a.b.c',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: adesso() - 3600,
      refresh_token: 'rinnovo',
      user: { id: 'utente-1' },
      ...cambi,
    }),
  )

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('utenteSalvato', () => {
  it('riconosce l accesso salvato, anche se è scaduto', () => {
    salva()
    expect(utenteSalvato()).toBe('utente-1')
  })

  it.each([
    ['senza accesso', null],
    ['con un testo rovinato', '{"rovinato'],
    ['con un altro contenuto', '"ciao"'],
    ['senza utente', '{"refresh_token":"rinnovo"}'],
    ['senza codice di rinnovo', '{"user":{"id":"utente-1"}}'],
  ])('%s risponde null', (_caso, testo) => {
    if (testo !== null) localStorage.setItem(CHIAVE_SESSIONE, testo)
    expect(utenteSalvato()).toBeNull()
  })

  it('con la memoria del telefono non disponibile non si blocca', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloccata')
    })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('bloccata')
    })
    expect(utenteSalvato()).toBeNull()
    expect(() => dimenticaSessione()).not.toThrow()
  })
})

describe('servizio vero, con l accesso scaduto e il server che non risponde', () => {
  // Il server non risponde mai: chi aspetta il rinnovo resta fermo e il test scade.
  const servizio = () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    )
    return creaServizioSupabase('http://supabase.finto', 'chiave-di-prova')
  }

  it('l accesso salvato si legge subito', async () => {
    salva()
    await expect(servizio().sessioneSalvata()).resolves.toEqual({ utenteId: 'utente-1' })
  })

  it('senza rete Esci toglie subito l accesso dal telefono', async () => {
    salva()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await servizio().esci()
    expect(localStorage.getItem(CHIAVE_SESSIONE)).toBeNull()
  })
})
