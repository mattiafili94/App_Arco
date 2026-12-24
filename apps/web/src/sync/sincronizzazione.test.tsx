import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AccessoProvider } from '../accesso/AccessoContext'
import { RemotoFinto } from '../test/remotoFinto'
import { renderApp, renderConRouter } from '../test/render'
import { chiamateAggiorna, simulaNuovaVersione } from '../test/pwa-register-finto'
import { ATLETA as ATLETA_FINTO, servizioFinto } from '../test/servizioFinto'
import { useSincronizzazione } from './contesto'
import { ArcoDb, dbPredefinito } from './db'
import { MINIMO_RIENTRO_MS, Sincronizzazione } from './Sincronizzazione'

const gara = (codice: string) => ({
  codice,
  dal: '2026-10-24',
  localita: 'Gubbio (PG)',
  aggiornato_il: '2026-11-01T10:00:00Z',
})

let contatore = 0

/**
 * Orologio finto che avanza da solo. setImmediate resta vero: lo usa il database finto del telefono
 * (fake-indexeddb), e con quello finto le transazioni di Dexie si chiuderebbero prima del tempo.
 */
const orologioFinto = () =>
  vi.useFakeTimers({
    shouldAdvanceTime: true,
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
  })
const nuovoDb = () => new ArcoDb(`provider-${contatore++}`)

function impostaRete(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
}

/** Mostra lo stato della sincronizzazione. */
function Sonda() {
  const { stato, aggiorna, modificato } = useSincronizzazione()
  return (
    <div>
      <p>fase: {stato.fase}</p>
      <p>ultima: {stato.ultima === null ? 'mai' : 'sì'}</p>
      <button onClick={() => void aggiorna()}>aggiorna</button>
      <button onClick={() => modificato()}>modifica</button>
      <button onClick={() => modificato({ scarica: true })}>modifica sul server</button>
    </div>
  )
}

function disegna(remoto: RemotoFinto, db = nuovoDb(), finto = servizioFinto({ remoto })) {
  const { servizio } = finto
  render(
    <AccessoProvider servizio={servizio}>
      <Sincronizzazione db={db} intervalloMs={60_000}>
        <Sonda />
      </Sincronizzazione>
    </AccessoProvider>,
  )
  return db
}

beforeEach(() => {
  impostaRete(true)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('sincronizzazione nell’app', () => {
  it('all’apertura scarica i dati e segna quando', async () => {
    const remoto = new RemotoFinto()
    remoto.scrivi('gare', gara('R1'))
    const db = disegna(remoto)
    await screen.findByText('ultima: sì')
    expect(screen.getByText('fase: ferma')).toBeInTheDocument()
    expect(await db.gare.count()).toBe(1)
  })

  it('senza rete non chiede niente e resta com’è', async () => {
    impostaRete(false)
    const remoto = new RemotoFinto()
    const db = disegna(remoto)
    await waitFor(() => expect(screen.getByText('fase: ferma')).toBeInTheDocument())
    expect(remoto.richieste).toEqual([])
    expect(await db.gare.count()).toBe(0)
  })

  it('quando torna la rete si aggiorna da solo', async () => {
    impostaRete(false)
    const remoto = new RemotoFinto()
    remoto.scrivi('gare', gara('R1'))
    const db = disegna(remoto)
    await waitFor(() => expect(screen.getByText('fase: ferma')).toBeInTheDocument())

    impostaRete(true)
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    await screen.findByText('ultima: sì')
    expect(await db.gare.count()).toBe(1)
  })

  it('un errore del server si vede e si riprova con il pulsante', async () => {
    const remoto = new RemotoFinto()
    remoto.errore = new Error('503')
    disegna(remoto)
    await screen.findByText('fase: errore')

    remoto.errore = null
    await userEvent.click(screen.getByRole('button', { name: 'aggiorna' }))
    await screen.findByText('ultima: sì')
    expect(screen.getByText('fase: ferma')).toBeInTheDocument()
  })

  describe('quando l’accesso viene rinnovato', () => {
    it('se l’ultimo giro non era riuscito riprova subito', async () => {
      const remoto = new RemotoFinto()
      remoto.scrivi('gare', gara('R1'))
      remoto.errore = new Error('permission denied')
      const finto = servizioFinto({ remoto })
      const db = disegna(remoto, nuovoDb(), finto)
      await screen.findByText('fase: errore')

      remoto.errore = null
      act(() => finto.simulaRinnovo())
      await screen.findByText('ultima: sì')
      expect(screen.getByText('fase: ferma')).toBeInTheDocument()
      expect(await db.gare.count()).toBe(1)
    })

    it('se arriva mentre un giro sta fallendo, il giro si ripete una volta sola', async () => {
      const remoto = new RemotoFinto()
      const originale = remoto.cambiamenti.bind(remoto)
      let fallisci: () => void = () => {}
      const cambiamenti = vi
        .spyOn(remoto, 'cambiamenti')
        .mockImplementationOnce(
          () => new Promise((_, no) => (fallisci = () => no(new Error('permission denied')))),
        )
        .mockImplementation(originale)
      const finto = servizioFinto({ remoto })
      disegna(remoto, nuovoDb(), finto)
      await waitFor(() => expect(cambiamenti).toHaveBeenCalledOnce())

      act(() => finto.simulaRinnovo())
      await act(async () => fallisci())
      await screen.findByText('ultima: sì')
      expect(screen.getByText('fase: ferma')).toBeInTheDocument()
      expect(cambiamenti).toHaveBeenCalledTimes(2)
    })

    it('se i dati sono già aggiornati non chiede niente', async () => {
      const remoto = new RemotoFinto()
      const finto = servizioFinto({ remoto })
      disegna(remoto, nuovoDb(), finto)
      await screen.findByText('ultima: sì')
      const prima = remoto.richieste.length

      await act(async () => finto.simulaRinnovo())
      expect(screen.getByText('fase: ferma')).toBeInTheDocument()
      expect(remoto.richieste).toHaveLength(prima)
    })
  })

  it('non parte una seconda sincronizzazione mentre ce n’è una in corso', async () => {
    const remoto = new RemotoFinto()
    let sblocca: () => void = () => {}
    const attesa = new Promise<void>((fine) => (sblocca = fine))
    const originale = remoto.cambiamenti.bind(remoto)
    remoto.cambiamenti = async (...args) => {
      await attesa
      return originale(...args)
    }
    disegna(remoto)
    await screen.findByText('fase: in-corso')
    await userEvent.click(screen.getByRole('button', { name: 'aggiorna' }))
    sblocca()
    await screen.findByText('ultima: sì')
    expect(remoto.richieste).toHaveLength(1)
  })

  it('ogni pochi minuti, con l’app in primo piano', async () => {
    orologioFinto()
    const remoto = new RemotoFinto()
    disegna(remoto)
    await screen.findByText('ultima: sì')
    const prima = remoto.richieste.length

    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000)
    })
    await waitFor(() => expect(remoto.richieste.length).toBeGreaterThan(prima))
  })

  describe('rientro in primo piano', () => {
    const giri = (remoto: RemotoFinto) => remoto.richieste.length
    const rientro = () => document.dispatchEvent(new Event('visibilitychange'))
    const passa = (ms: number) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(ms)
      })

    it('dopo almeno 30 secondi dall’ultimo giro si aggiorna', async () => {
      orologioFinto()
      const remoto = new RemotoFinto()
      disegna(remoto)
      await screen.findByText('ultima: sì')
      expect(giri(remoto)).toBe(1)
      await passa(MINIMO_RIENTRO_MS + 1_000)
      act(rientro)
      await waitFor(() => expect(giri(remoto)).toBe(2))
    })

    it('due rientri ravvicinati fanno un solo giro', async () => {
      orologioFinto()
      const remoto = new RemotoFinto()
      disegna(remoto)
      await screen.findByText('ultima: sì')
      await passa(10_000)
      act(rientro)
      await passa(200)
      expect(giri(remoto)).toBe(1)

      await passa(25_000)
      act(rientro)
      await waitFor(() => expect(giri(remoto)).toBe(2))
      // Dieci secondi dopo il giro appena fatto: frenato di nuovo.
      await passa(10_000)
      act(rientro)
      await passa(200)
      expect(giri(remoto)).toBe(2)
    })

    it('un giro non riuscito non frena il rientro', async () => {
      orologioFinto()
      const remoto = new RemotoFinto()
      remoto.errore = new Error('503')
      disegna(remoto)
      await screen.findByText('fase: errore')
      remoto.errore = null
      act(rientro)
      await screen.findByText('ultima: sì')
      expect(giri(remoto)).toBe(1)
    })

    it('il ritorno della rete non è frenato', async () => {
      const remoto = new RemotoFinto()
      disegna(remoto)
      await screen.findByText('ultima: sì')
      expect(giri(remoto)).toBe(1)
      act(() => {
        window.dispatchEvent(new Event('online'))
      })
      await waitFor(() => expect(giri(remoto)).toBe(2))
    })

    it('“Aggiorna ora” non è frenato', async () => {
      const remoto = new RemotoFinto()
      disegna(remoto)
      await screen.findByText('ultima: sì')
      await userEvent.click(screen.getByRole('button', { name: 'aggiorna' }))
      await waitFor(() => expect(giri(remoto)).toBe(2))
    })
  })

  describe('dopo una modifica locale', () => {
    const ATLETA = '10000000-0000-0000-0000-00000000000b'
    const daInviare = (db: ArcoDb) =>
      db.allenamento_giorni.put({
        atleta_id: ATLETA,
        giorno: '2026-11-10',
        programma: 'nuovo',
        fatto: false,
        frecce_libere: 0,
        nota: '',
        modificato_il: new Date().toISOString(),
        da_inviare: 1,
      })

    it('manda solo le righe da inviare, senza scaricare di nuovo tutto', async () => {
      const remoto = new RemotoFinto()
      const db = disegna(remoto)
      await screen.findByText('ultima: sì')
      const prima = remoto.richieste.length
      await daInviare(db)
      await userEvent.click(screen.getByRole('button', { name: 'modifica' }))
      await waitFor(() => expect(remoto.salvataggi).toHaveLength(1))
      expect(remoto.richieste).toHaveLength(prima)
      expect((await db.allenamento_giorni.toArray())[0]?.da_inviare).toBeUndefined()
    })

    it('con un giro in corso l’invio parte appena finisce, senza un secondo giro completo', async () => {
      const remoto = new RemotoFinto()
      let sblocca: () => void = () => {}
      const attesa = new Promise<void>((fine) => (sblocca = fine))
      const originale = remoto.cambiamenti.bind(remoto)
      remoto.cambiamenti = async (...args) => {
        await attesa
        return originale(...args)
      }
      const db = disegna(remoto)
      await screen.findByText('fase: in-corso')
      await daInviare(db)
      await userEvent.click(screen.getByRole('button', { name: 'modifica' }))
      expect(remoto.salvataggi).toHaveLength(0)

      sblocca()
      await waitFor(() => expect(remoto.salvataggi).toHaveLength(1))
      await screen.findByText('ultima: sì')
      expect(remoto.richieste).toHaveLength(1)
    })

    it('una modifica fatta sul server (scarica) fa un giro completo', async () => {
      const remoto = new RemotoFinto()
      disegna(remoto)
      await screen.findByText('ultima: sì')
      await userEvent.click(screen.getByRole('button', { name: 'modifica sul server' }))
      await waitFor(() => expect(remoto.richieste).toHaveLength(2))
    })

    it('una modifica sul server durante un giro ne fa ripartire un altro', async () => {
      const remoto = new RemotoFinto()
      let sblocca: () => void = () => {}
      const attesa = new Promise<void>((fine) => (sblocca = fine))
      const originale = remoto.cambiamenti.bind(remoto)
      let prima = true
      remoto.cambiamenti = async (...args) => {
        if (prima) {
          prima = false
          await attesa
        }
        return originale(...args)
      }
      disegna(remoto)
      await screen.findByText('fase: in-corso')
      await userEvent.click(screen.getByRole('button', { name: 'modifica sul server' }))
      sblocca()
      await waitFor(() => expect(remoto.richieste).toHaveLength(2))
    })

    it('un invio che non riesce si segnala', async () => {
      const remoto = new RemotoFinto()
      const db = disegna(remoto)
      await screen.findByText('ultima: sì')
      remoto.errore = new Error('503')
      await daInviare(db)
      await userEvent.click(screen.getByRole('button', { name: 'modifica' }))
      await screen.findByText('fase: errore')
      expect((await db.allenamento_giorni.toArray())[0]?.da_inviare).toBe(1)
    })

    it('un invio che non riesce si ripete quando l’accesso viene rinnovato', async () => {
      const remoto = new RemotoFinto()
      const finto = servizioFinto({ remoto })
      const db = disegna(remoto, nuovoDb(), finto)
      await screen.findByText('ultima: sì')
      remoto.errore = new Error('permission denied')
      await daInviare(db)
      await userEvent.click(screen.getByRole('button', { name: 'modifica' }))
      await screen.findByText('fase: errore')

      remoto.errore = null
      act(() => finto.simulaRinnovo())
      await screen.findByText('fase: ferma')
      expect((await db.allenamento_giorni.toArray())[0]?.da_inviare).not.toBe(1)
    })

    it('senza rete non chiede niente', async () => {
      const remoto = new RemotoFinto()
      const db = disegna(remoto)
      await screen.findByText('ultima: sì')
      const prima = remoto.richieste.length
      impostaRete(false)
      await daInviare(db)
      await userEvent.click(screen.getByRole('button', { name: 'modifica' }))
      expect(remoto.salvataggi).toHaveLength(0)
      expect(remoto.richieste).toHaveLength(prima)
    })
  })

  it('mostra anche senza rete l’ultimo aggiornamento già fatto', async () => {
    const db = nuovoDb()
    const remoto = new RemotoFinto()
    disegna(remoto, db)
    await screen.findByText('ultima: sì')
    document.body.innerHTML = ''

    impostaRete(false)
    disegna(remoto, db)
    await screen.findByText('ultima: sì')
  })
})

describe('Impostazioni: stato dei dati', () => {
  it('mostra quando è stato l’ultimo aggiornamento e permette di aggiornare', async () => {
    const remoto = new RemotoFinto()
    remoto.scrivi('gare', gara('R1'))
    const { servizio } = servizioFinto({ remoto })
    await renderApp('/impostazioni', { servizio })
    await screen.findByText(/Oggi alle \d\d:\d\d/)
    const prima = remoto.richieste.length
    await userEvent.click(screen.getByRole('button', { name: /Aggiorna ora/ }))
    await waitFor(() => expect(remoto.richieste.length).toBeGreaterThan(prima))
  })

  it('senza rete dice che è offline', async () => {
    impostaRete(false)
    const { servizio } = servizioFinto()
    await renderApp('/impostazioni', { servizio })
    expect(screen.getByRole('button', { name: /Aggiorna ora\s*Offline/ })).toBeInTheDocument()
    expect(screen.getByText('Mai')).toBeInTheDocument()
  })

  it('segnala un aggiornamento non riuscito', async () => {
    const remoto = new RemotoFinto()
    remoto.errore = new Error('503')
    const { servizio } = servizioFinto({ remoto })
    await renderApp('/impostazioni', { servizio })
    await screen.findByRole('button', { name: /Non riuscito, riprova/ })
  })

  it('se il server chiede una versione più nuova, l’app si aggiorna e si ricarica da sola', async () => {
    const remoto = new RemotoFinto()
    remoto.versioneMinima = '99.0.0'
    simulaNuovaVersione()
    chiamateAggiorna.length = 0
    const { servizio } = servizioFinto({ remoto })
    await renderApp('/gare', { servizio })
    await waitFor(() => expect(chiamateAggiorna).toEqual([true]))
  })

  it('si aggiorna anche se una modifica non parte, e la modifica resta da inviare', async () => {
    // Un'app molto vecchia può chiamare funzioni che il server non ha più: solo aggiornandosi riesce a inviare.
    const remoto = new RemotoFinto()
    remoto.versioneMinima = '99.0.0'
    remoto.salvaAllenamento = async () => {
      throw new Error('funzione tolta')
    }
    const db = dbPredefinito()
    await db.allenamento_giorni.put({
      atleta_id: ATLETA_FINTO.id,
      giorno: '2026-11-10',
      programma: 'scritta al campo',
      fatto: false,
      frecce_libere: 0,
      nota: '',
      modificato_il: new Date().toISOString(),
      da_inviare: 1,
    })
    simulaNuovaVersione()
    chiamateAggiorna.length = 0
    const { servizio } = servizioFinto({ remoto })
    await renderApp('/gare', { servizio })
    await waitFor(() => expect(chiamateAggiorna).toEqual([true]))
    expect((await db.allenamento_giorni.toArray())[0]).toMatchObject({
      programma: 'scritta al campo',
      da_inviare: 1,
    })
    simulaNuovaVersione(false)
  })

  it('toglie dal telefono i dati privati di chi non si segue, non i propri', async () => {
    const db = dbPredefinito()
    const giorno = (atleta_id: string) => ({
      atleta_id,
      giorno: '2026-11-10',
      programma: 'x',
      fatto: false,
      frecce_libere: 0,
      nota: '',
      modificato_il: '2026-11-10T10:00:00Z',
    })
    await db.allenamento_giorni.bulkPut([giorno(ATLETA_FINTO.id), giorno('non-seguito')])
    await renderApp('/gare', { servizio: servizioFinto().servizio })
    await waitFor(async () => expect(await db.allenamento_giorni.count()).toBe(1))
    expect((await db.allenamento_giorni.toArray())[0]?.atleta_id).toBe(ATLETA_FINTO.id)
  })

  it('se un invio non riesce lo segnala, ma i dati scaricati contano come aggiornati', async () => {
    const remoto = new RemotoFinto()
    remoto.salvaAllenamento = async () => {
      throw new Error('503')
    }
    const db = nuovoDb()
    await db.allenamento_giorni.put({
      atleta_id: ATLETA_FINTO.id,
      giorno: '2026-11-10',
      programma: 'x',
      fatto: false,
      frecce_libere: 0,
      nota: '',
      modificato_il: new Date().toISOString(),
      da_inviare: 1,
    })
    disegna(remoto, db)
    await screen.findByText('fase: errore')
    expect(screen.getByText('ultima: sì')).toBeInTheDocument()
  })

  it('con la versione minima soddisfatta una nuova versione aspetta il tocco', async () => {
    const remoto = new RemotoFinto()
    remoto.versioneMinima = '0.0.0'
    simulaNuovaVersione()
    chiamateAggiorna.length = 0
    const { servizio } = servizioFinto({ remoto })
    await renderApp('/gare', { servizio })
    await waitFor(() => expect(remoto.richieste.length).toBeGreaterThan(0))
    expect(chiamateAggiorna).toEqual([])
    simulaNuovaVersione(false)
  })

  it('usa il contesto solo dentro la sincronizzazione', () => {
    const errore = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => renderConRouter(<Sonda />)).toThrow('useSincronizzazione va usato dentro')
    errore.mockRestore()
  })
})
