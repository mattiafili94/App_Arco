import { describe, expect, it, vi } from 'vitest'
import {
  creaClientFitarco,
  PAUSA_PREDEFINITA_MS,
  richiestaCalendario,
  richiestaSchedaGara,
} from '../fitarco'

const OK = '{"status":"OK","content":"<div>ok</div>"}'

/** Orologio finto: `attendi` fa avanzare il tempo invece di aspettare davvero. */
function orologio() {
  let ora = 1_000_000
  const attese: number[] = []
  return {
    adesso: () => ora,
    attendi: async (ms: number) => {
      attese.push(ms)
      ora += ms
    },
    avanza: (ms: number) => (ora += ms),
    attese,
  }
}

const fetchFinto = (...risposte: (string | Response | Error)[]) =>
  vi.fn<typeof fetch>(async () => {
    const r = risposte.length > 1 ? risposte.shift()! : risposte[0]!
    if (r instanceof Error) throw r
    return typeof r === 'string' ? new Response(r) : r
  })

describe('client educato per Fitarco', () => {
  it('manda un POST semplice: nessun User-Agent o intestazione aggiunta', async () => {
    const f = fetchFinto(OK)
    const client = creaClientFitarco({ fetch: f as typeof fetch, ...orologio() })
    const r = richiestaCalendario(2026)
    expect(await client.leggi(r)).toEqual({ ok: true, html: '<div>ok</div>' })
    const [url, init] = f.mock.calls[0]!
    expect(url).toBe(r.url)
    expect(init).toMatchObject({ method: 'POST', body: r.corpo })
    expect(init?.headers).toBeUndefined()
  })

  it('fa una richiesta alla volta, con la pausa tra una e l’altra', async () => {
    const o = orologio()
    let inCorso = 0
    let massimo = 0
    const f = vi.fn(async () => {
      massimo = Math.max(massimo, ++inCorso)
      await Promise.resolve()
      inCorso--
      return new Response(OK)
    })
    const client = creaClientFitarco({ fetch: f as typeof fetch, ...o })
    await Promise.all(['A', 'B', 'C'].map((c) => client.leggi(richiestaSchedaGara(c))))
    expect(massimo).toBe(1)
    expect(client.richiesteFatte).toBe(3)
    expect(o.attese).toEqual([PAUSA_PREDEFINITA_MS, PAUSA_PREDEFINITA_MS])
  })

  it('non aspetta se la pausa è già passata', async () => {
    const o = orologio()
    const client = creaClientFitarco({ fetch: fetchFinto(OK) as typeof fetch, pausaMs: 500, ...o })
    await client.leggi(richiestaSchedaGara('A'))
    o.avanza(800)
    await client.leggi(richiestaSchedaGara('B'))
    expect(o.attese).toEqual([])
  })

  it('segnala blocchi ed errori senza riprovare da solo', async () => {
    const f = fetchFinto(
      new Response('Service unavailable', { status: 503 }),
      'Service unavailable',
      new TypeError('rete assente'),
      OK,
    )
    const client = creaClientFitarco({ fetch: f as typeof fetch, ...orologio() })
    expect(await client.leggi(richiestaSchedaGara('A'))).toEqual({
      ok: false,
      motivo: 'http',
      dettaglio: '503',
    })
    expect(await client.leggi(richiestaSchedaGara('A'))).toMatchObject({
      ok: false,
      motivo: 'non-json',
    })
    expect(await client.leggi(richiestaSchedaGara('A'))).toMatchObject({
      ok: false,
      motivo: 'rete',
    })
    // Gli errori non restano in memoria: la volta dopo si rilegge.
    expect(await client.leggi(richiestaSchedaGara('A'))).toMatchObject({ ok: true })
    expect(f).toHaveBeenCalledTimes(4)
  })

  it('scarica un file con un GET semplice, in coda con le altre richieste', async () => {
    const o = orologio()
    const f = fetchFinto(new Response(new Uint8Array([37, 80, 68, 70])), OK)
    const client = creaClientFitarco({ fetch: f as typeof fetch, ...o })
    const [file, risposta] = await Promise.all([
      client.scarica('https://x/r.pdf'),
      client.leggi(richiestaSchedaGara('A')),
    ])
    expect(file).toEqual({ ok: true, dati: new Uint8Array([37, 80, 68, 70]) })
    expect(risposta).toMatchObject({ ok: true })
    const [url, init] = f.mock.calls[0]!
    expect(url).toBe('https://x/r.pdf')
    expect(init?.method).toBeUndefined()
    expect(init?.headers).toBeUndefined()
    expect(o.attese).toEqual([PAUSA_PREDEFINITA_MS])
  })

  it('restituisce ETag e Last-Modified del file scaricato', async () => {
    const f = fetchFinto(
      new Response(new Uint8Array([1]), {
        headers: { ETag: '"abc"', 'Last-Modified': 'Sun, 22 Nov 2026 18:16:14 GMT' },
      }),
    )
    const client = creaClientFitarco({ fetch: f as typeof fetch, ...orologio() })
    expect(await client.scarica('https://x/r.pdf')).toEqual({
      ok: true,
      dati: new Uint8Array([1]),
      etag: '"abc"',
      ultimaModifica: 'Sun, 22 Nov 2026 18:16:14 GMT',
    })
  })

  it('con le condizioni manda solo le intestazioni di cache standard; 304 = invariato, senza dati', async () => {
    const f = fetchFinto(new Response(null, { status: 304 }))
    const client = creaClientFitarco({ fetch: f as typeof fetch, ...orologio() })
    const r = await client.scarica('https://x/r.pdf', {
      etag: '"abc"',
      ultimaModifica: 'Sun, 22 Nov 2026 18:16:14 GMT',
    })
    expect(r).toEqual({ ok: true, invariato: true })
    expect(f.mock.calls[0]![1]?.headers).toEqual({
      'If-None-Match': '"abc"',
      'If-Modified-Since': 'Sun, 22 Nov 2026 18:16:14 GMT',
    })
    expect(client.richiesteFatte).toBe(1)
  })

  it('con le condizioni, un 200 scarica il file nuovo; condizioni vuote = nessuna intestazione', async () => {
    const f = fetchFinto(new Response(new Uint8Array([2]), { headers: { ETag: '"nuovo"' } }))
    const client = creaClientFitarco({ fetch: f as typeof fetch, ...orologio() })
    expect(await client.scarica('https://x/r.pdf', { etag: '"vecchio"' })).toEqual({
      ok: true,
      dati: new Uint8Array([2]),
      etag: '"nuovo"',
    })
    expect(f.mock.calls[0]![1]?.headers).toEqual({ 'If-None-Match': '"vecchio"' })
    await client.scarica('https://x/r.pdf', { etag: null, ultimaModifica: null })
    expect(f.mock.calls[1]![1]?.headers).toBeUndefined()
  })

  it('segnala un file che non si scarica', async () => {
    const f = fetchFinto(new Response('Not Found', { status: 404 }), new TypeError('rete assente'))
    const client = creaClientFitarco({ fetch: f as typeof fetch, ...orologio() })
    expect(await client.scarica('https://x/a.pdf')).toEqual({
      ok: false,
      motivo: 'http',
      dettaglio: '404',
    })
    expect(await client.scarica('https://x/a.pdf')).toMatchObject({ ok: false, motivo: 'rete' })
  })

  it('interrompe una richiesta che non risponde', async () => {
    vi.useFakeTimers()
    try {
      const f = vi.fn(
        (_url: string | URL | Request, init?: RequestInit) =>
          new Promise<Response>((_, rifiuta) =>
            init?.signal?.addEventListener('abort', () => rifiuta(new Error('interrotta'))),
          ),
      )
      const client = creaClientFitarco({ fetch: f as typeof fetch, timeoutMs: 1000 })
      const attesa = client.leggi(richiestaSchedaGara('A'))
      await vi.advanceTimersByTimeAsync(1000)
      expect(await attesa).toMatchObject({
        ok: false,
        motivo: 'rete',
        dettaglio: 'Error: interrotta',
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('usa davvero l’attesa e il fetch del sistema se non se ne passano altri', async () => {
    const originale = globalThis.fetch
    globalThis.fetch = fetchFinto(OK) as typeof fetch
    try {
      const client = creaClientFitarco({ pausaMs: 5 })
      await client.leggi(richiestaSchedaGara('A'))
      expect(await client.leggi(richiestaSchedaGara('B'))).toMatchObject({ ok: true })
    } finally {
      globalThis.fetch = originale
    }
  })
})
