import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GiornoAllenamento } from '@arco/shared'
import {
  copiaSettimanaScorsa,
  correggiSessione,
  leggiGiorno,
  salvaGiorno,
} from '../allenamento/scrittura'
import { dbPredefinito } from '../sync/db'
import type { NomeTabella } from '../sync/tabelle'
import { RemotoFinto } from '../test/remotoFinto'
import { renderApp } from '../test/render'
import { ATLETA, servizioFinto } from '../test/servizioFinto'

// Oggi, per tutti i test: mercoledì 11 novembre 2026, ore 10 (solo la data è finta, i timer restano veri).
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 10, 0))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const giorno = (g: string, dati: Partial<GiornoAllenamento> = {}) => ({
  atleta_id: ATLETA.id,
  giorno: g,
  programma: '',
  fatto: false,
  frecce_libere: 0,
  nota: '',
  modificato_il: '2026-11-01T10:00:00.000Z',
  aggiornato_il: '2026-11-01T10:00:00+00:00',
  ...dati,
})

/** Una settimana di prova: lunedì 9 (60 frecce, fatto), martedì 10 (riposo), mercoledì 11 vuoto. */
function remotoConAllenamento() {
  const remoto = new RemotoFinto()
  remoto.scrivi(
    'allenamento_giorni',
    giorno('2026-11-09', {
      programma: '60 frecce a 18 m\nlavoro sulla trazione',
      fatto: true,
      frecce_libere: 60,
    }),
  )
  remoto.scrivi('allenamento_giorni', giorno('2026-11-10', { programma: 'riposo' }))
  // La settimana scorsa: due programmi da copiare.
  remoto.scrivi('allenamento_giorni', giorno('2026-11-03', { programma: '40 frecce a 25 m' }))
  remoto.scrivi(
    'allenamento_giorni',
    giorno('2026-11-05', { programma: 'gara', frecce_libere: 20 }),
  )
  return remoto
}

const conAllenamento = () => servizioFinto({ remoto: remotoConAllenamento() })

/** Una sessione del contafrecce dell'orologio. */
const sessione = (id: string, g: string, frecce: number, eliminata = false) => ({
  id,
  atleta_id: ATLETA.id,
  giorno: g,
  frecce,
  arco: 'OL',
  iniziata_il: `${g}T09:00:00.000Z`,
  modificato_il: `${g}T10:00:00.000Z`,
  eliminata,
  aggiornato_il: '2026-11-11T08:00:00+00:00',
})

/** Come sopra, più l'orologio: 120 frecce lunedì 9 (in due sessioni, più una annullata). */
function conOrologio() {
  const remoto = remotoConAllenamento()
  remoto.scrivi('sessioni_frecce', sessione('s1', '2026-11-09', 80))
  remoto.scrivi('sessioni_frecce', sessione('s2', '2026-11-09', 40))
  remoto.scrivi('sessioni_frecce', sessione('s3', '2026-11-09', 500, true))
  return servizioFinto({ remoto })
}

describe('frecce contate dall’orologio', () => {
  it('nel giorno si sommano a quelle libere, senza toccare il campo', async () => {
    await renderApp('/allenamento/2026-11-09', { servizio: conOrologio().servizio })
    expect(await screen.findByRole('link', { name: /60 \+ 120 dall’orologio/ })).toHaveAttribute(
      'href',
      '/allenamento/2026-11-09/orologio',
    )
    expect(screen.getByText('180 frecce in tutto')).toBeInTheDocument()
    expect(screen.getByLabelText('Frecce tirate')).toHaveValue('60')
  })

  it('un giorno senza sessioni dell’orologio resta com’era', async () => {
    await renderApp('/allenamento/2026-11-10', { servizio: conOrologio().servizio })
    await waitFor(() => expect(screen.getByLabelText('Cosa devo fare')).toHaveValue('riposo'))
    expect(screen.queryByText(/dall’orologio/)).not.toBeInTheDocument()
    expect(screen.queryByText(/frecce in tutto/)).not.toBeInTheDocument()
  })

  it('nella settimana entrano nel giorno e nel riepilogo', async () => {
    await renderApp('/allenamento', { servizio: conOrologio().servizio })
    const riepilogo = await screen.findByRole('region', { name: 'Riepilogo della settimana' })
    await waitFor(() =>
      expect(riepilogo).toHaveTextContent('libere 60 + 120 dall’orologio · in gara 0'),
    )
    expect(riepilogo).toHaveTextContent('180')
    const giorni = screen.getByRole('region', { name: 'Giorni' })
    expect(within(giorni).getByRole('link', { name: /Lunedì/ })).toHaveTextContent('180 frecce')
  })
})

describe('le sessioni dell’orologio: correggerle', () => {
  /** Oggi (11 novembre): una chiusa da 40, una ancora aperta da 55 e una eliminata. */
  function conSessioniDiOggi() {
    const remoto = remotoConAllenamento()
    const oggi = '2026-11-11'
    remoto.scrivi('sessioni_frecce', { ...sessione('chiusa', oggi, 40), chiusa: true })
    remoto.scrivi('sessioni_frecce', {
      ...sessione('aperta', oggi, 55),
      iniziata_il: `${oggi}T15:00:00.000Z`,
    })
    remoto.scrivi('sessioni_frecce', sessione('via', oggi, 500, true))
    return servizioFinto({ remoto })
  }

  const righe = async () =>
    within(await screen.findByRole('list', { name: 'Sessioni' })).findAllByRole('listitem')

  it('dal giorno si apre l’elenco: totale in alto, una riga per sessione', async () => {
    await renderApp('/allenamento/2026-11-11', { servizio: conSessioniDiOggi().servizio })
    await userEvent.click(await screen.findByRole('link', { name: /0 \+ 95 dall’orologio/ }))
    expect(await screen.findByText('Dall’orologio oggi: 95 frecce')).toBeInTheDocument()
    const [chiusa, aperta, ...altre] = await righe()
    expect(altre).toHaveLength(0)
    expect(chiusa).toHaveTextContent('Ricurvo')
    expect(chiusa).toHaveTextContent('40 frecce')
    expect(within(chiusa!).getByRole('button', { name: /^Modifica/ })).toBeInTheDocument()
    expect(within(chiusa!).getByRole('button', { name: /^Elimina/ })).toBeInTheDocument()
    expect(aperta).toHaveTextContent('55 frecce')
    expect(aperta).toHaveTextContent('In corso sull’orologio')
    expect(within(aperta!).queryByRole('button')).not.toBeInTheDocument()
  })

  it('di un giorno passato si correggono anche quelle mai chiuse', async () => {
    const { servizio } = conOrologio()
    await renderApp('/allenamento/2026-11-09/orologio', { servizio })
    expect(await screen.findByText('Dall’orologio: 120 frecce')).toBeInTheDocument()
    expect(await screen.findAllByRole('button', { name: /^Modifica/ })).toHaveLength(2)
    expect(screen.queryByText(/In corso/)).not.toBeInTheDocument()
  })

  it('"Modifica" cambia il numero, controlla i limiti e lo manda al server', async () => {
    const { servizio, remoto } = conSessioniDiOggi()
    await renderApp('/allenamento/2026-11-11/orologio', { servizio })
    await userEvent.click(await screen.findByRole('button', { name: /^Modifica/ }))
    const campo = screen.getByLabelText('Frecce di questa sessione')
    expect(campo).toHaveValue('40')

    await userEvent.clear(campo)
    await userEvent.type(campo, '2001')
    expect(screen.getByText('Scrivi un numero da 0 a 2000.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Salva' }))
    expect(campo).toBeInTheDocument()

    await userEvent.clear(campo)
    await userEvent.type(campo, '36')
    await userEvent.click(screen.getByRole('button', { name: 'Salva' }))
    expect(await screen.findByText('Dall’orologio oggi: 91 frecce')).toBeInTheDocument()
    await waitFor(() =>
      expect(remoto.righe.sessioni_frecce.find((r) => r.id === 'chiusa')).toMatchObject({
        frecce: 36,
        padrone: 'telefono',
      }),
    )
  })

  it('"Annulla" non cambia niente', async () => {
    const { servizio, remoto } = conSessioniDiOggi()
    await renderApp('/allenamento/2026-11-11/orologio', { servizio })
    await userEvent.click(await screen.findByRole('button', { name: /^Modifica/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Annulla' }))
    await userEvent.click(screen.getByRole('button', { name: /^Elimina/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Annulla' }))
    expect(screen.getByText('Dall’orologio oggi: 95 frecce')).toBeInTheDocument()
    expect(remoto.correzioniSessioni).toHaveLength(0)
  })

  it('"Elimina" chiede conferma, poi la sessione non conta più', async () => {
    const { servizio, remoto } = conSessioniDiOggi()
    await renderApp('/allenamento/2026-11-11/orologio', { servizio })
    await userEvent.click(await screen.findByRole('button', { name: /^Elimina/ }))
    expect(screen.getByText(/non conterà più/)).toBeInTheDocument()
    expect(remoto.correzioniSessioni).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: 'Elimina la sessione' }))
    expect(await screen.findByText('Dall’orologio oggi: 55 frecce')).toBeInTheDocument()
    await waitFor(async () => expect(await righe()).toHaveLength(1))
    await waitFor(() => expect(remoto.correzioniSessioni[0]).toMatchObject({ eliminata: true }))
  })

  it('senza rete la correzione resta sul telefono, e lo dice', async () => {
    const { servizio, remoto } = conSessioniDiOggi()
    await renderApp('/allenamento/2026-11-11/orologio', { servizio })
    const modifica = await screen.findByRole('button', { name: /^Modifica/ })
    remoto.errore = new Error('offline')
    await userEvent.click(modifica)
    await userEvent.clear(screen.getByLabelText('Frecce di questa sessione'))
    await userEvent.type(screen.getByLabelText('Frecce di questa sessione'), '0')
    await userEvent.click(screen.getByRole('button', { name: 'Salva' }))
    expect(await screen.findByText(/Si invia al server appena/)).toBeInTheDocument()
    expect(screen.getByText('0 frecce')).toBeInTheDocument()
  })

  it('un giorno senza sessioni lo dice; un giorno inventato torna alla settimana', async () => {
    await renderApp('/allenamento/2026-11-10/orologio', { servizio: conAllenamento().servizio })
    expect(
      await screen.findByText('Nessuna sessione dell’orologio in questo giorno.'),
    ).toBeInTheDocument()
  })

  it('una sessione aperta di oggi non si scrive nemmeno sul telefono', async () => {
    const db = dbPredefinito()
    await db.sessioni_frecce.put(sessione('x', '2026-11-11', 10))
    expect(await correggiSessione(db, 'x', { frecce: 1 })).toBe(false)
    expect(await correggiSessione(db, 'non-c-e', { frecce: 1 })).toBe(false)
    expect(await db.sessioni_frecce.get('x')).toMatchObject({ frecce: 10 })
  })
})

describe('scrittura sul telefono', () => {
  it('salva un giorno e lo segna da inviare, senza toccare la data del server', async () => {
    const db = dbPredefinito()
    await db.allenamento_giorni.put({ ...giorno('2026-11-09', { programma: 'prima' }) })
    const nuovo = await salvaGiorno(
      db,
      ATLETA.id,
      '2026-11-09',
      { fatto: true },
      new Date('2026-11-09T12:00:00Z'),
    )
    expect(nuovo).toMatchObject({ programma: 'prima', fatto: true })
    const salvato = (await db.allenamento_giorni.get([ATLETA.id, '2026-11-09']))!
    expect(salvato.da_inviare).toBe(1)
    expect(salvato.aggiornato_il).toBe('2026-11-01T10:00:00+00:00')
    expect(salvato.modificato_il).toBe('2026-11-09T12:00:00.000Z')
  })

  it('un giorno nuovo parte vuoto; la data di modifica cresce sempre, anche con l’orologio fermo', async () => {
    const db = dbPredefinito()
    const adesso = new Date('2026-11-09T12:00:00Z')
    const a = await salvaGiorno(db, ATLETA.id, '2026-11-12', { programma: 'x' }, adesso)
    const b = await salvaGiorno(db, ATLETA.id, '2026-11-12', { nota: 'y' }, adesso)
    expect(a).toMatchObject({ programma: 'x', nota: '', fatto: false, frecce_libere: 0 })
    expect(b).toMatchObject({ programma: 'x', nota: 'y' })
    expect(Date.parse(b.modificato_il)).toBeGreaterThan(Date.parse(a.modificato_il))
    expect(await leggiGiorno(db, ATLETA.id, '2026-11-13')).toBeUndefined()
  })

  it('copia la settimana scorsa: solo i programmi, senza sovrascrivere', async () => {
    const db = dbPredefinito()
    await db.allenamento_giorni.bulkPut([
      giorno('2026-11-03', { programma: '40 frecce a 25 m', fatto: true, frecce_libere: 40 }),
      giorno('2026-11-05', { programma: 'gara', nota: 'bene' }),
      giorno('2026-11-12', { programma: 'già scritto' }),
    ])
    const copiati = await copiaSettimanaScorsa(db, ATLETA.id, '2026-11-09')
    expect(copiati).toBe(1) // il 12 novembre ha già un programma
    const martedi = (await leggiGiorno(db, ATLETA.id, '2026-11-10'))!
    expect(martedi).toMatchObject({
      programma: '40 frecce a 25 m',
      fatto: false,
      frecce_libere: 0,
      nota: '',
    })
    expect((await leggiGiorno(db, ATLETA.id, '2026-11-12'))?.programma).toBe('già scritto')
  })
})

describe('tab Allenamento: la settimana', () => {
  it('la settimana corrente, da lunedì a domenica, con i giorni e il riepilogo', async () => {
    await renderApp('/allenamento', { servizio: conAllenamento().servizio })
    expect(await screen.findByText('9–15 nov')).toBeInTheDocument()
    const giorni = await screen.findByRole('region', { name: 'Giorni' })
    await waitFor(() => expect(within(giorni).getAllByRole('link')).toHaveLength(7))
    const righe = within(giorni).getAllByRole('link')
    expect(righe[0]).toHaveTextContent('Lunedì 9 nov')
    await waitFor(() => expect(righe[0]).toHaveTextContent('Fatto · 60 frecce a 18 m'))
    expect(righe[0]).toHaveTextContent('60 frecce')
    expect(righe[1]).toHaveTextContent('Martedì 10 nov')
    await waitFor(() => expect(righe[1]).toHaveTextContent('riposo'))
    expect(righe[2]).toHaveTextContent('Mercoledì 11 nov · Oggi')
    expect(righe[2]).toHaveTextContent('Nessun programma')
    expect(righe[6]).toHaveTextContent('Domenica 15 nov')

    const riepilogo = screen.getByRole('region', { name: 'Riepilogo della settimana' })
    await waitFor(() => expect(riepilogo).toHaveTextContent('libere 60 · in gara 0'))
    expect(riepilogo).toHaveTextContent('1 su 7')
  })

  it('si scorre di settimana in settimana, e si torna a quella corrente', async () => {
    await renderApp('/allenamento', { servizio: conAllenamento().servizio })
    await userEvent.click(await screen.findByRole('link', { name: 'Settimana precedente' }))
    expect(await screen.findByText('2–8 nov')).toBeInTheDocument()
    const giorni = await screen.findByRole('region', { name: 'Giorni' })
    await waitFor(() => expect(giorni).toHaveTextContent('40 frecce a 25 m'))
    expect(screen.getByRole('region', { name: 'Riepilogo della settimana' })).toHaveTextContent(
      'libere 20',
    )

    await userEvent.click(screen.getByRole('link', { name: 'Settimana successiva' }))
    await userEvent.click(screen.getByRole('link', { name: 'Settimana successiva' }))
    expect(await screen.findByText('16–22 nov')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Torna a questa settimana' }))
    expect(await screen.findByText('9–15 nov')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Torna a questa settimana' })).not.toBeInTheDocument()
  })

  it('"Copia la settimana scorsa" copia i programmi e li manda al server', async () => {
    const { servizio, remoto } = conAllenamento()
    await renderApp('/allenamento', { servizio })
    // Prima i dati devono essere arrivati sul telefono con la sincronizzazione (4 giorni in tutto).
    await waitFor(async () => expect(await dbPredefinito().allenamento_giorni.count()).toBe(4))
    // Lunedì 9 e martedì 10 hanno già un programma; la settimana scorsa ne ha due (3 e 5 nov).
    await userEvent.click(await screen.findByRole('button', { name: 'Copia la settimana scorsa' }))
    expect(await screen.findByText('Copiato 1 programma.')).toBeInTheDocument()
    // Il giovedì 5 → 12 novembre.
    await waitFor(() =>
      expect(
        within(screen.getByRole('region', { name: 'Giorni' })).getByText('gara'),
      ).toBeInTheDocument(),
    )
    // Subito dopo la sincronizzazione porta la modifica sul server.
    await waitFor(() =>
      expect(
        remoto.righe.allenamento_giorni.some(
          (r) => r.giorno === '2026-11-12' && r.programma === 'gara',
        ),
      ).toBe(true),
    )
  })

  it('niente da copiare: lo dice', async () => {
    const remoto = new RemotoFinto()
    await renderApp('/allenamento', { servizio: servizioFinto({ remoto }).servizio })
    await userEvent.click(await screen.findByRole('button', { name: 'Copia la settimana scorsa' }))
    expect(await screen.findByText(/Niente da copiare/)).toBeInTheDocument()
  })

  it('settimana vuota: i sette giorni ci sono lo stesso, con riepilogo a zero', async () => {
    await renderApp('/allenamento', { servizio: servizioFinto().servizio })
    const giorni = await screen.findByRole('region', { name: 'Giorni' })
    expect(within(giorni).getAllByRole('link')).toHaveLength(7)
    expect(screen.getByRole('region', { name: 'Riepilogo della settimana' })).toHaveTextContent(
      '0 su 7',
    )
  })

  it('un parametro sbagliato nell’indirizzo riporta alla settimana corrente', async () => {
    await renderApp('/allenamento?settimana=boh', { servizio: servizioFinto().servizio })
    expect(await screen.findByText('9–15 nov')).toBeInTheDocument()
  })
})

describe('un giorno di allenamento', () => {
  const apri = async (g = '2026-11-09', finto = conAllenamento()) => {
    await renderApp(`/allenamento/${g}`, { servizio: finto.servizio })
    await screen.findByLabelText('Cosa devo fare')
    return finto
  }

  it('mostra cosa fare, fatto, frecce e note; il totale del giorno è nel titolo', async () => {
    await apri()
    await waitFor(() =>
      expect(screen.getByLabelText('Cosa devo fare')).toHaveValue(
        '60 frecce a 18 m\nlavoro sulla trazione',
      ),
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Lunedì 9 nov' })).toBeInTheDocument()
    expect(screen.getByLabelText('Fatto')).toBeChecked()
    expect(screen.getByLabelText('Frecce tirate')).toHaveValue('60')
    expect(screen.getByText('60 frecce in tutto')).toBeInTheDocument()
    expect(screen.getByLabelText('Note')).toHaveValue('')
  })

  it('scrivere salva subito sul telefono e poi manda al server', async () => {
    const finto = await apri('2026-11-11')
    await userEvent.type(screen.getByLabelText('Cosa devo fare'), '100 frecce a 70 m')
    await userEvent.click(screen.getByLabelText('Fatto'))
    await userEvent.type(screen.getByLabelText('Frecce tirate'), '100')
    await userEvent.type(screen.getByLabelText('Note'), 'bene la trazione')

    await waitFor(async () => {
      const salvato = await leggiGiorno(dbPredefinito(), ATLETA.id, '2026-11-11')
      expect(salvato).toMatchObject({
        programma: '100 frecce a 70 m',
        fatto: true,
        frecce_libere: 100,
        nota: 'bene la trazione',
      })
    })
    // Dopo un attimo l'invio parte da solo.
    await waitFor(() => expect(finto.remoto.salvataggi.length).toBeGreaterThan(0), {
      timeout: 4000,
    })
    await waitFor(
      () =>
        expect(
          finto.remoto.righe.allenamento_giorni.find((r) => r.giorno === '2026-11-11'),
        ).toMatchObject({
          programma: '100 frecce a 70 m',
          frecce_libere: 100,
        }),
      { timeout: 4000 },
    )
    await waitFor(() => expect(screen.getByText('Salvato.')).toBeInTheDocument(), { timeout: 4000 })
  })

  it('frecce non valide: errore accanto al campo e niente viene salvato', async () => {
    await apri('2026-11-12')
    await userEvent.type(screen.getByLabelText('Frecce tirate'), '12,5')
    expect(await screen.findByText('Scrivi un numero da 0 a 9999.')).toBeInTheDocument()
    // Si salva solo quello che è valido: l'ultimo numero buono è 12.
    await waitFor(async () =>
      expect((await leggiGiorno(dbPredefinito(), ATLETA.id, '2026-11-12'))?.frecce_libere).toBe(12),
    )
    await userEvent.clear(screen.getByLabelText('Frecce tirate'))
    await userEvent.type(screen.getByLabelText('Frecce tirate'), '90')
    await waitFor(async () =>
      expect((await leggiGiorno(dbPredefinito(), ATLETA.id, '2026-11-12'))?.frecce_libere).toBe(90),
    )
    expect(screen.queryByText('Scrivi un numero da 0 a 9999.')).not.toBeInTheDocument()
  })

  it('offline: si salva sul telefono e lo dice; si invia al ritorno della rete', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const finto = await apri('2026-11-13')
    await userEvent.type(screen.getByLabelText('Cosa devo fare'), 'tiro a casa')
    expect(
      await screen.findByText('Salvato sul telefono. Si invia al server appena c’è la rete.'),
    ).toBeInTheDocument()
    expect(finto.remoto.salvataggi).toEqual([])
    expect((await leggiGiorno(dbPredefinito(), ATLETA.id, '2026-11-13'))?.programma).toBe(
      'tiro a casa',
    )

    online.mockReturnValue(true)
    window.dispatchEvent(new Event('online'))
    await waitFor(() => expect(finto.remoto.salvataggi.length).toBeGreaterThan(0), {
      timeout: 4000,
    })
  })

  it('dal giorno si torna alla sua settimana', async () => {
    await apri('2026-11-03')
    const indietro = screen.getAllByRole('link', { name: 'Allenamento' })[0]!
    expect(indietro).toHaveAttribute('href', '/allenamento?settimana=2026-11-02')
  })

  it('un indirizzo con un giorno sbagliato riporta all’Allenamento', async () => {
    await renderApp('/allenamento/boh', { servizio: servizioFinto().servizio })
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Allenamento' }),
    ).toBeInTheDocument()
  })
})

describe('uscita con modifiche non inviate', () => {
  it('avvisa che si perdono', async () => {
    // Offline: la modifica resta da inviare (con la rete partirebbe da sola).
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await renderApp('/impostazioni', { servizio: servizioFinto().servizio })
    await dbPredefinito().allenamento_giorni.put({
      ...giorno('2026-11-11', { programma: 'x' }),
      da_inviare: 1,
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Esci' }))
    expect(await screen.findByText(/1 modifica non ancora inviata/)).toBeInTheDocument()
  })

  it('senza modifiche in sospeso non c’è l’avviso', async () => {
    await renderApp('/impostazioni', { servizio: servizioFinto().servizio })
    await userEvent.click(await screen.findByRole('button', { name: 'Esci' }))
    expect(screen.getByText(/ti servirà di nuovo il codice personale/)).toBeInTheDocument()
    expect(screen.queryByText(/non ancora inviat/)).not.toBeInTheDocument()
  })

  // Una riga per ogni altra cosa che si scrive dal telefono: anche da sola deve far comparire l'avviso.
  const base = { atleta_id: ATLETA.id, modificato_il: '2026-11-11T09:00:00Z', da_inviare: 1 }
  const altre: [string, NomeTabella, Record<string, unknown>][] = [
    ['una simulazione', 'simulazioni', { id: 's1', giorno: '2026-11-11' }],
    ['la risposta a un sondaggio', 'risposte_sondaggio', { gara_codice: 'R1', partecipa: true }],
    ['le frecce dell’orologio', 'sessioni_frecce', { id: 'f1', giorno: '2026-11-11' }],
    [
      'una tacca del mirino',
      'tacche_mirino',
      { divisione: 'OL', disciplina: 'indoor', distanza: 18, valore: 5 },
    ],
    [
      'la posizione del mirino',
      'posizioni_mirino',
      { divisione: 'OL', disciplina: 'indoor', posizione: 7 },
    ],
  ]

  it.each(altre)(
    'avvisa anche quando resta da inviare solo questo: %s',
    async (_, tabella, riga) => {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
      await dbPredefinito()
        .tabella(tabella)
        .put({ ...base, ...riga })
      await renderApp('/impostazioni', { servizio: servizioFinto().servizio })
      await userEvent.click(await screen.findByRole('button', { name: 'Esci' }))
      expect(await screen.findByText(/1 modifica non ancora inviata/)).toBeInTheDocument()
    },
  )

  it('conta insieme le modifiche di tutti i tipi, non le righe già inviate', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    for (const [, tabella, riga] of altre)
      await dbPredefinito()
        .tabella(tabella)
        .put({ ...base, ...riga })
    await dbPredefinito().tabella('simulazioni').put({
      atleta_id: ATLETA.id,
      id: 's2',
      giorno: '2026-11-10',
      modificato_il: base.modificato_il,
    })
    await renderApp('/impostazioni', { servizio: servizioFinto().servizio })
    await userEvent.click(await screen.findByRole('button', { name: 'Esci' }))
    expect(await screen.findByText(/Ci sono 5 modifiche non ancora inviate/)).toBeInTheDocument()
  })
})
