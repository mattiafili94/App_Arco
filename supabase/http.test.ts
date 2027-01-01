// La parte comune delle funzioni del server chiamate dall'app: chi può chiamarle, risposte ed errori.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { gestoreApp, intestazioniCors, leggiCorpo } from './functions/_shared/http.ts'

const APP = 'https://arcieri-eugubini.pages.dev'

const richiesta = (method: string, body?: string) =>
  new Request('http://server.finto/funzione', { method, body, headers: { Origin: APP } })

afterEach(() => vi.restoreAllMocks())

describe('intestazioniCors', () => {
  it.each([APP, 'https://pr-12.arcieri-eugubini.pages.dev', 'http://localhost:5173'])(
    'ammette %s',
    (origine) => {
      expect(intestazioniCors(origine)).toMatchObject({
        'Access-Control-Allow-Origin': origine,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        Vary: 'Origin',
      })
    },
  )

  it.each([
    null,
    'https://altro.invalid',
    'https://arcieri-eugubini.pages.dev.altro.invalid',
    'https://a.b.arcieri-eugubini.pages.dev',
    'http://pr-12.arcieri-eugubini.pages.dev',
  ])('non ammette %s: risponde solo per l’app', (origine) => {
    expect(intestazioniCors(origine)['Access-Control-Allow-Origin']).toBe(APP)
  })
})

describe('gestoreApp', () => {
  it('manda la risposta della funzione, con stato e CORS', async () => {
    const gestore = gestoreApp('prova', async (req) => ({
      stato: 403,
      corpo: { ricevuto: await leggiCorpo(req) },
    }))
    const r = await gestore(richiesta('POST', '{"a":1}'))
    expect(r.status).toBe(403)
    expect(await r.json()).toEqual({ ricevuto: { a: 1 } })
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(APP)
  })

  it('OPTIONS e gli altri metodi non arrivano alla funzione', async () => {
    const rispondi = vi.fn()
    const gestore = gestoreApp('prova', rispondi)
    expect((await gestore(richiesta('OPTIONS'))).status).toBe(200)
    const get = await gestore(richiesta('GET'))
    expect(get.status).toBe(405)
    expect(get.headers.get('Access-Control-Allow-Origin')).toBe(APP)
    expect(rispondi).not.toHaveBeenCalled()
  })

  it('un errore diventa un 500 senza dettagli; il dettaglio resta nel diario', async () => {
    const diario = vi.spyOn(console, 'error').mockImplementation(() => {})
    const errore = new Error('chiave segreta 123')
    const r = await gestoreApp('prova', async () => {
      throw errore
    })(richiesta('POST', '{}'))
    expect(r.status).toBe(500)
    expect(await r.json()).toEqual({ errore: 'Errore del server. Riprova tra poco.' })
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(APP)
    expect(diario).toHaveBeenCalledWith('prova', errore)
  })
})

describe('leggiCorpo', () => {
  it('un corpo vuoto o che non è JSON diventa null', async () => {
    expect(await leggiCorpo(richiesta('POST'))).toBeNull()
    expect(await leggiCorpo(richiesta('POST', 'non è json'))).toBeNull()
  })
})
