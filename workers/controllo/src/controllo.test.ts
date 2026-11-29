import { describe, expect, it, vi } from 'vitest'
import {
  avvisiPronti,
  controlla,
  daChiamare,
  eLunedi,
  inOrario,
  oraItaliana,
  type Ambiente,
} from './controllo'
import worker from './index'

const ENV: Ambiente = {
  URL_FUNZIONE: 'https://esempio.invalid/functions/v1/aggiorna-fitarco',
  AGGIORNA_CHIAVE: 'chiave-di-prova',
}
// 10:00 in Italia (inverno, UTC+1).
const MATTINA = new Date('2026-11-10T09:00:00Z')

const funzione = (stato: number, corpo: unknown) =>
  vi.fn<typeof fetch>(
    async () =>
      new Response(typeof corpo === 'string' ? corpo : JSON.stringify(corpo), { status: stato }),
  )

describe('orario del controllo automatico', () => {
  it("usa l'ora italiana, con l'ora legale", () => {
    expect(oraItaliana(new Date('2026-11-10T06:00:00Z'))).toBe(7)
    expect(oraItaliana(new Date('2026-07-10T05:00:00Z'))).toBe(7)
    expect(oraItaliana(new Date('2026-07-10T22:30:00Z'))).toBe(0)
  })

  it('dalle 7:00 alle 22:45', () => {
    expect(inOrario(new Date('2026-11-10T05:30:00Z'))).toBe(false) // 6:30
    expect(inOrario(new Date('2026-11-10T06:00:00Z'))).toBe(true) // 7:00
    expect(inOrario(new Date('2026-11-10T21:45:00Z'))).toBe(true) // 22:45
    expect(inOrario(new Date('2026-11-10T22:00:00Z'))).toBe(false) // 23:00
    expect(inOrario(new Date('2026-07-10T05:00:00Z'))).toBe(true) // 7:00 d'estate
    expect(inOrario(new Date('2026-07-10T21:00:00Z'))).toBe(false) // 23:00 d'estate
  })
})

describe('il lunedì ogni 5 minuti, gli altri giorni ogni 15', () => {
  it('riconosce il lunedì italiano (anche a cavallo della mezzanotte UTC)', () => {
    expect(eLunedi(new Date('2026-11-16T09:00:00Z'))).toBe(true)
    expect(eLunedi(new Date('2026-11-15T23:30:00Z'))).toBe(true) // 00:30 di lunedì in Italia
    expect(eLunedi(new Date('2026-11-17T09:00:00Z'))).toBe(false)
  })

  it('lunedì: ogni 5 minuti; martedì: solo ai minuti 0, 15, 30, 45', () => {
    expect(daChiamare(new Date('2026-11-16T09:05:00Z'))).toBe(true)
    expect(daChiamare(new Date('2026-11-16T09:15:00Z'))).toBe(true)
    expect(daChiamare(new Date('2026-11-17T09:05:00Z'))).toBe(false)
    expect(daChiamare(new Date('2026-11-17T09:15:00Z'))).toBe(true)
    // Fuori orario mai, nemmeno di lunedì.
    expect(daChiamare(new Date('2026-11-16T05:05:00Z'))).toBe(false)
  })

  it('tra un giro e l’altro chiede solo le notifiche (nessuna lettura di Fitarco)', async () => {
    const f = funzione(200, {
      notifiche: {
        inviti: { notifiche: 1, inviate: 2, scadute: 0, errori: 0 },
        programma: { notifiche: 0, inviate: 0, scadute: 0, errori: 0 },
        sondaggi: { notifiche: 1, inviate: 3, scadute: 0, errori: 0 },
      },
    })
    const r = await controlla(ENV, new Date('2026-11-17T09:07:00Z'), f)
    expect(r).toEqual({ chiamata: true, esito: 'Solo notifiche: 5 inviate' })
    expect(f.mock.calls[0]![1]).toMatchObject({ body: '{"azione":"notifiche"}' })
  })

  it('ai minuti del giro fa il giro completo', async () => {
    const f = funzione(200, {})
    await controlla(ENV, new Date('2026-11-17T09:15:00Z'), f)
    expect(f.mock.calls[0]![1]).toMatchObject({ body: '{}' })
  })

  it('riassume anche le notifiche senza chiavi o con errore', async () => {
    const t = new Date('2026-11-17T09:07:00Z')
    expect(
      (await controlla(ENV, t, funzione(200, { notifiche: 'chiavi VAPID mancanti' }))).esito,
    ).toBe('Solo notifiche: chiavi VAPID mancanti')
    expect((await controlla(ENV, t, funzione(200, { notifiche: { errore: 'boh' } }))).esito).toBe(
      'Solo notifiche: errore boh',
    )
    expect((await controlla(ENV, t, funzione(200, {}))).esito).toBe('Solo notifiche: 0 inviate')
  })
})

describe('notifiche solo quando c’è qualcosa da mandare', () => {
  const CON_CHIAVE: Ambiente = { ...ENV, CHIAVE_PUBBLICA: 'sb_publishable_prova' }
  // Un minuto tra un giro e l'altro (martedì 10:07).
  const TRA_I_GIRI = new Date('2026-11-17T09:07:00Z')
  const RISPOSTA_NOTIFICHE = { notifiche: { inviti: { notifiche: 1, inviate: 1 } } }

  /** Il database risponde ad avvisi_pronti(); la funzione alle notifiche. */
  const server = (pronti: unknown, statoDb = 200) =>
    vi.fn<typeof fetch>(async (url) =>
      String(url).includes('/rest/v1/rpc/avvisi_pronti')
        ? new Response(JSON.stringify(pronti), { status: statoDb })
        : new Response(JSON.stringify(RISPOSTA_NOTIFICHE), { status: 200 }),
    )

  it('chiede al database con la chiave pubblica, sullo stesso progetto della funzione', async () => {
    const f = server(true)
    expect(await avvisiPronti(CON_CHIAVE, f)).toBe(true)
    const [url, init] = f.mock.calls[0]!
    expect(String(url)).toBe('https://esempio.invalid/rest/v1/rpc/avvisi_pronti')
    expect(init).toMatchObject({ method: 'POST', headers: { apikey: 'sb_publishable_prova' } })
  })

  it('code vuote: nessuna chiamata alla funzione', async () => {
    const f = server(false)
    expect(await controlla(CON_CHIAVE, TRA_I_GIRI, f)).toEqual({
      chiamata: false,
      esito: 'Solo notifiche: niente da mandare',
    })
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('avviso pronto (anche da ripetere): chiama la funzione delle notifiche', async () => {
    const f = server(true)
    expect(await controlla(CON_CHIAVE, TRA_I_GIRI, f)).toEqual({
      chiamata: true,
      esito: 'Solo notifiche: 1 inviate',
    })
    expect(f).toHaveBeenCalledTimes(2)
    expect(f.mock.calls[1]![0]).toBe(ENV.URL_FUNZIONE)
    expect(f.mock.calls[1]![1]).toMatchObject({ body: '{"azione":"notifiche"}' })
  })

  it('se la domanda non riesce chiama la funzione come prima (nessun avviso perso)', async () => {
    // Database con errore o risposta strana.
    for (const f of [server(true, 500), server('boh')]) {
      expect((await controlla(CON_CHIAVE, TRA_I_GIRI, f)).chiamata).toBe(true)
      expect(f.mock.calls.at(-1)![0]).toBe(ENV.URL_FUNZIONE)
    }
    // Rete giù verso il database.
    const reteGiu = vi.fn<typeof fetch>(async (url) => {
      if (String(url).includes('/rest/v1/')) throw new TypeError('rete assente')
      return new Response(JSON.stringify(RISPOSTA_NOTIFICHE))
    })
    expect((await controlla(CON_CHIAVE, TRA_I_GIRI, reteGiu)).chiamata).toBe(true)
    // Chiave pubblica non ancora impostata: come oggi, senza domanda.
    expect(await avvisiPronti(ENV, server(false))).toBeNull()
    const senzaChiave = server(false)
    expect((await controlla(ENV, TRA_I_GIRI, senzaChiave)).chiamata).toBe(true)
    expect(senzaChiave).toHaveBeenCalledTimes(1)
    expect(senzaChiave.mock.calls[0]![0]).toBe(ENV.URL_FUNZIONE)
  })

  it('ai minuti del giro non chiede niente: il giro completo manda già le notifiche', async () => {
    const f = server(false)
    await controlla(CON_CHIAVE, new Date('2026-11-17T09:15:00Z'), f)
    expect(f).toHaveBeenCalledTimes(1)
    expect(f.mock.calls[0]![0]).toBe(ENV.URL_FUNZIONE)
    expect(f.mock.calls[0]![1]).toMatchObject({ body: '{}' })
  })

  it('di notte nessuna domanda e nessun invio', async () => {
    const f = server(true)
    expect(await controlla(CON_CHIAVE, new Date('2026-11-17T02:07:00Z'), f)).toMatchObject({
      chiamata: false,
    })
    expect(f).not.toHaveBeenCalled()
  })
})

describe('chiamata alla funzione aggiorna-fitarco', () => {
  it('manda un POST con la chiave e riassume la risposta', async () => {
    const f = funzione(200, {
      eseguite: [{ esito: 'ok' }, { esito: 'errore' }, { esito: 'invariato' }],
      richiesteFitarco: 3,
      fermato: null,
    })
    expect(await controlla(ENV, MATTINA, f)).toEqual({
      chiamata: true,
      esito: '3 letture (1 con errore), 3 richieste a Fitarco',
    })
    const [url, init] = f.mock.calls[0]!
    expect(url).toBe(ENV.URL_FUNZIONE)
    expect(init).toMatchObject({
      method: 'POST',
      headers: { 'x-aggiorna-chiave': 'chiave-di-prova' },
    })
  })

  it('dice se il giro si è fermato e accetta un riepilogo vuoto', async () => {
    expect(
      (await controlla(ENV, MATTINA, funzione(200, { eseguite: [], fermato: 'In pausa' }))).esito,
    ).toBe('0 letture (0 con errore), 0 richieste a Fitarco. Fermato: In pausa')
    expect((await controlla(ENV, MATTINA, funzione(200, {}))).esito).toBe(
      '0 letture (0 con errore), 0 richieste a Fitarco',
    )
  })

  it('fuori orario o senza chiave non chiama niente', async () => {
    const f = funzione(200, {})
    expect(await controlla(ENV, new Date('2026-11-10T03:00:00Z'), f)).toMatchObject({
      chiamata: false,
    })
    expect(await controlla({ URL_FUNZIONE: ENV.URL_FUNZIONE }, MATTINA, f)).toEqual({
      chiamata: false,
      esito: 'Manca il segreto AGGIORNA_CHIAVE del Worker',
    })
    expect(f).not.toHaveBeenCalled()
  })

  it('segnala errori della funzione e della rete', async () => {
    expect((await controlla(ENV, MATTINA, funzione(401, 'Non autorizzato'))).esito).toBe(
      'La funzione ha risposto 401: Non autorizzato',
    )
    const rotta = vi.fn<typeof fetch>(async () => {
      throw new TypeError('rete assente')
    })
    expect((await controlla(ENV, MATTINA, rotta)).esito).toBe(
      'Funzione non raggiungibile: TypeError: rete assente',
    )
  })
})

describe('il Worker', () => {
  it('al cron esegue il controllo e scrive il risultato nei log', async () => {
    const originale = globalThis.fetch
    globalThis.fetch = funzione(200, { eseguite: [], richiesteFitarco: 0 })
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      let lavoro: Promise<unknown> = Promise.resolve()
      worker.scheduled({ scheduledTime: MATTINA.getTime() }, ENV, {
        waitUntil: (p) => (lavoro = p),
      })
      await lavoro
      expect(log).toHaveBeenCalledWith('0 letture (0 con errore), 0 richieste a Fitarco')
    } finally {
      globalThis.fetch = originale
      log.mockRestore()
    }
  })

  it('non ha pagine', async () => {
    expect(worker.fetch().status).toBe(404)
  })
})
