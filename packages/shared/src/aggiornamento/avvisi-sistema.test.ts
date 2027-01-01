import { describe, expect, it, vi } from 'vitest'
import {
  accorcia,
  avvisiSistemaInOrario,
  inviaAvvisiSistema,
  messaggioAvvisoSistema,
  VALIDITA_NOTIFICA_MS,
  type ArchivioSistema,
  type AvvisoSistema,
  type Inviatore,
  type Iscrizione,
} from '../aggiornamento'

const MATTINA = new Date('2027-03-01T09:00:00Z') // 10:00 in Italia
const NOTTE = new Date('2027-03-01T22:30:00Z') // 23:30 in Italia
const ALBA = new Date('2027-03-01T04:30:00Z') // 05:30 in Italia

const TELEFONO: Iscrizione = { endpoint: 'https://push.prova.invalid/1', p256dh: 'k', auth: 'a' }

const avviso = (campi: Partial<AvvisoSistema> = {}): AvvisoSistema => ({
  id: 1,
  tipo: 'blocco',
  chiave: '2027-03-01T08:00:00.000Z',
  titolo: 'Fitarco ha bloccato le letture',
  testo: 'Fitarco ha bloccato le letture alle 09:00: riprendono alle 15:00.',
  creato_il: '2027-03-01T08:00:00Z',
  ...campi,
})

function archivioFinto(coda: AvvisoSistema[], telefoni: Iscrizione[] = [TELEFONO]) {
  const inviati: number[] = []
  const tolte: string[][] = []
  const archivio: ArchivioSistema = {
    avvisiSistemaDaInviare: async () => coda.filter((a) => !inviati.includes(a.id)),
    destinatariSistema: async () => telefoni,
    segnaAvvisoSistemaInviato: async (id) => void inviati.push(id),
    togliIscrizioni: async (endpoint) => void tolte.push(endpoint),
  }
  return { archivio, inviati, tolte }
}

const sempre =
  (esito: 'ok' | 'scaduta' | 'errore'): Inviatore =>
  async () =>
    esito

describe('avvisi del server: orario', () => {
  it('niente di notte: dalle 7:00 alle 22:59 ora italiana', () => {
    expect(avvisiSistemaInOrario(MATTINA)).toBe(true)
    expect(avvisiSistemaInOrario(NOTTE)).toBe(false)
    expect(avvisiSistemaInOrario(ALBA)).toBe(false)
    expect(avvisiSistemaInOrario(new Date('2027-03-01T06:00:00Z'))).toBe(true) // 07:00
    expect(avvisiSistemaInOrario(new Date('2027-03-01T21:59:00Z'))).toBe(true) // 22:59
  })
})

describe('avvisi del server: messaggio', () => {
  it('toccando si apre Impostazioni', () => {
    expect(JSON.parse(messaggioAvvisoSistema(avviso()))).toEqual({
      titolo: 'Fitarco ha bloccato le letture',
      testo: 'Fitarco ha bloccato le letture alle 09:00: riprendono alle 15:00.',
      url: '/impostazioni',
    })
  })

  it('il messaggio dell’errore si accorcia a una riga', () => {
    expect(accorcia('uno\n  due\ttre')).toBe('uno due tre')
    const lungo = accorcia('x'.repeat(300))
    expect(lungo).toHaveLength(120)
    expect(lungo.endsWith('…')).toBe(true)
  })
})

describe('avvisi del server: invio', () => {
  it('manda l’avviso agli amministratori e lo chiude', async () => {
    const { archivio, inviati } = archivioFinto([avviso()])
    const invia = vi.fn(sempre('ok'))
    const r = await inviaAvvisiSistema(archivio, invia, MATTINA)
    expect(r).toEqual({ notifiche: 1, inviate: 1, scadute: 0, errori: 0 })
    expect(inviati).toEqual([1])
    expect(invia).toHaveBeenCalledWith(TELEFONO, messaggioAvvisoSistema(avviso()))
  })

  it('di notte non parte niente: l’avviso resta in coda per la mattina', async () => {
    const { archivio, inviati } = archivioFinto([avviso()])
    const invia = vi.fn(sempre('ok'))
    expect(await inviaAvvisiSistema(archivio, invia, NOTTE)).toEqual({
      notifiche: 0,
      inviate: 0,
      scadute: 0,
      errori: 0,
    })
    expect(invia).not.toHaveBeenCalled()
    expect(inviati).toEqual([])
    await inviaAvvisiSistema(archivio, invia, new Date('2027-03-01T06:30:00Z'))
    expect(inviati).toEqual([1])
  })

  it('senza telefoni l’avviso si chiude lo stesso', async () => {
    const { archivio, inviati } = archivioFinto([avviso()], [])
    await inviaAvvisiSistema(archivio, sempre('ok'), MATTINA)
    expect(inviati).toEqual([1])
  })

  it('se la consegna fallisce per tutti riprova al giro dopo', async () => {
    const { archivio, inviati } = archivioFinto([avviso()])
    const r = await inviaAvvisiSistema(archivio, sempre('errore'), MATTINA)
    expect(r).toMatchObject({ inviate: 0, errori: 1 })
    expect(inviati).toEqual([])
  })

  it('i telefoni che non esistono più si tolgono', async () => {
    const { archivio, tolte } = archivioFinto([avviso()])
    const r = await inviaAvvisiSistema(archivio, sempre('scaduta'), MATTINA)
    expect(r.scadute).toBe(1)
    expect(tolte).toEqual([[TELEFONO.endpoint]])
  })

  it('un telefono scaduto si prova una volta sola anche con più avvisi', async () => {
    const { archivio, inviati, tolte } = archivioFinto([avviso(), avviso({ id: 2 })])
    const invia = vi.fn(sempre('scaduta'))
    const r = await inviaAvvisiSistema(archivio, invia, MATTINA)
    expect(invia).toHaveBeenCalledTimes(1)
    expect(r).toEqual({ notifiche: 2, inviate: 0, scadute: 1, errori: 0 })
    expect(inviati).toEqual([1, 2])
    expect(tolte).toEqual([[TELEFONO.endpoint]])
  })

  it('un avviso più vecchio di 2 giorni non parte più: si chiude', async () => {
    const vecchio = avviso({
      creato_il: new Date(MATTINA.getTime() - VALIDITA_NOTIFICA_MS - 60_000).toISOString(),
    })
    const { archivio, inviati } = archivioFinto([vecchio])
    const invia = vi.fn(sempre('ok'))
    await inviaAvvisiSistema(archivio, invia, MATTINA)
    expect(invia).not.toHaveBeenCalled()
    expect(inviati).toEqual([1])
  })

  it('un errore del servizio push non ferma gli altri telefoni', async () => {
    const secondo = { ...TELEFONO, endpoint: 'https://push.prova.invalid/2' }
    const { archivio, inviati } = archivioFinto([avviso()], [TELEFONO, secondo])
    const invia: Inviatore = async (i) => {
      if (i.endpoint === TELEFONO.endpoint) throw new Error('rete')
      return 'ok'
    }
    const r = await inviaAvvisiSistema(archivio, invia, MATTINA)
    expect(r).toMatchObject({ inviate: 1, errori: 1 })
    expect(inviati).toEqual([1])
  })
})
