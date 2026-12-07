import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nuovoId } from '../allenamento/simulazioni'
import { dbPredefinito } from '../sync/db'
import type { SimulazioneSalvata } from '../sync/righe'
import { RemotoFinto } from '../test/remotoFinto'
import { renderApp } from '../test/render'
import { ATLETA, servizioFinto } from '../test/servizioFinto'

// Oggi, per tutti i test: mercoledì 7 dicembre 2026 (solo la data è finta, i timer restano veri).
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 7, 10, 0))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const AGGIORNATO = '2026-12-01T08:00:00+00:00'

/** Bruno è Senior (SM) e nell'ultima stagione ha tirato con l'arco olimpico (OL). */
function remotoConStorico(divisione = 'OL') {
  const remoto = new RemotoFinto()
  remoto.scrivi('atleti', {
    id: ATLETA.id,
    matricola: ATLETA.matricola,
    nome: ATLETA.nome,
    cognome: ATLETA.cognome,
    ruolo: 'atleta',
    attivo: true,
    ha_accesso: true,
    classe: 'SM',
    genere: 'M',
    aggiornato_il: AGGIORNATO,
  })
  remoto.scrivi('gare', {
    codice: 'G1',
    dal: '2026-10-10',
    al: '2026-10-10',
    localita: 'Gubbio (PG)',
    tipologia: '18 m',
    aggiornato_il: AGGIORNATO,
  })
  remoto.scrivi('partecipazioni', {
    atleta_id: ATLETA.id,
    gara_codice: 'G1',
    divisione,
    classe: 'SM',
    posizione: 3,
    totale: 500,
    aggiornato_il: AGGIORNATO,
  })
  return remoto
}

const apri = async (remoto = remotoConStorico()) => {
  await renderApp('/allenamento/tacche', { servizio: servizioFinto({ remoto }).servizio })
  await screen.findByRole('heading', { level: 1, name: 'Tacche del mirino' })
  // L'arco compare quando lo storico è sul telefono.
  await screen.findByRole('radio', { name: 'Ricurvo' })
  return remoto
}
const disciplina = (nome: string) => screen.getByRole('heading', { name: nome }).closest('section')!

/** Il valore calcolato accanto al campo: "1,90 calcolata". */
const CALCOLATA = /^\d+,\d\d calcolata$/

describe('tacche del mirino: la pagina', () => {
  it('dal tab Allenamento c’è la riga che porta alle tacche', async () => {
    await renderApp('/allenamento', { servizio: servizioFinto().servizio })
    await userEvent.click(await screen.findByRole('link', { name: /Tacche del mirino/ }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Tacche del mirino' }),
    ).toBeInTheDocument()
  })

  it('l’arco è quello dello storico, e si può aggiungerne un altro', async () => {
    await apri()
    expect(screen.getByRole('radio', { name: 'Ricurvo' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByRole('radio', { name: 'Compound' })).not.toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Aggiungi arco'), 'CO')
    await userEvent.click(screen.getByRole('button', { name: 'Aggiungi arco' }))
    expect(screen.getByRole('radio', { name: 'Compound' })).toHaveAttribute('aria-checked', 'true')
  })

  it('senza storico non c’è nessun arco: lo si aggiunge', async () => {
    await renderApp('/allenamento/tacche', { servizio: servizioFinto().servizio })
    expect(await screen.findByText('Nessun arco')).toBeInTheDocument()
  })

  it('mostra solo le distanze del suo arco e della sua classe', async () => {
    await apri()
    // Senior olimpico: all'aperto solo 70 m.
    const outdoor = within(disciplina('Outdoor'))
    expect(outdoor.getByLabelText('70 m')).toBeInTheDocument()
    // La classe arriva con gli atleti: prima le distanze sono tutte.
    await waitFor(() => expect(outdoor.queryByLabelText('60 m')).not.toBeInTheDocument())
    // Indoor: 18 e 25 m. Campagna: da 5 a 60 m, ogni 5 m.
    const indoor = within(disciplina('Indoor'))
    expect(indoor.getByLabelText('18 m')).toBeInTheDocument()
    expect(indoor.getByLabelText('25 m')).toBeInTheDocument()
    const campagna = within(disciplina('Campagna'))
    expect(campagna.getByLabelText('5 m')).toBeInTheDocument()
    expect(campagna.getByLabelText('60 m')).toBeInTheDocument()
    expect(campagna.queryByLabelText('61 m')).not.toBeInTheDocument()
    expect(campagna.queryByLabelText('7 m')).not.toBeInTheDocument()
  })

  it('il valore si salva subito sul telefono, con due decimali, e poi va al server', async () => {
    const remoto = await apri()
    await userEvent.type(within(disciplina('Outdoor')).getByLabelText('70 m'), '4,25')
    await waitFor(async () =>
      expect(await dbPredefinito().tacche_mirino.toArray()).toMatchObject([
        { divisione: 'OL', disciplina: 'outdoor', distanza: 70, valore: 4.25, da_inviare: 1 },
      ]),
    )
    await waitFor(() => expect(remoto.righe.tacche_mirino).toHaveLength(1), { timeout: 4000 })
    expect(remoto.righe.tacche_mirino[0]).toMatchObject({ valore: 4.25 })
  })

  it('un valore sbagliato dice cosa correggere e non si salva', async () => {
    await apri()
    await userEvent.type(within(disciplina('Outdoor')).getByLabelText('70 m'), '4,255')
    expect(
      screen.getByText('Scrivi un numero da 0 a 999,99, con al massimo due decimali.'),
    ).toBeInTheDocument()
    // Resta l'ultimo valore valido: il terzo decimale non si salva.
    await waitFor(async () =>
      expect(await dbPredefinito().tacche_mirino.toArray()).toMatchObject([{ valore: 4.25 }]),
    )
  })

  it('cancellando il valore la tacca si toglie', async () => {
    await apri()
    const campo = within(disciplina('Outdoor')).getByLabelText('70 m')
    await userEvent.type(campo, '4')
    await waitFor(async () => expect(await dbPredefinito().tacche_mirino.count()).toBe(1))
    await userEvent.clear(campo)
    await waitFor(async () =>
      expect(await dbPredefinito().tacche_mirino.toArray()).toMatchObject([{ eliminata: true }]),
    )
  })

  it('la posizione del mirino si sceglie da 0 a 12 e si salva', async () => {
    await apri()
    const scelta = within(disciplina('Indoor')).getByLabelText('Posizione del mirino')
    expect(within(scelta).getAllByRole('option')).toHaveLength(14)
    await userEvent.selectOptions(scelta, '7')
    await waitFor(async () =>
      expect(await dbPredefinito().posizioni_mirino.toArray()).toMatchObject([
        { divisione: 'OL', disciplina: 'indoor', posizione: 7, da_inviare: 1 },
      ]),
    )
  })

  it('campagna: le tacche in mezzo a due scritte si calcolano e sono segnate "stimata"', async () => {
    await apri()
    const campagna = within(disciplina('Campagna'))
    await userEvent.type(campagna.getByLabelText('5 m'), '3')
    await userEvent.type(campagna.getByLabelText('15 m'), '4')
    expect(await campagna.findByText('Stimata: 3,50')).toBeInTheDocument()
    // Oltre l'ultima scritta niente stima.
    expect(campagna.getAllByText(/^Stimata:/)).toHaveLength(1)
    expect(campagna.getByLabelText('10 m')).toHaveValue('')
  })

  describe('campagna: "Calcola mirini"', () => {
    // Una curva vera: tacca(d) = 1 + 10/d + 0,02·d.
    const vera = (d: number) => Math.round((1 + 10 / d + 0.02 * d) * 100) / 100
    const scrivi = async (distanze: number[]) => {
      const campagna = within(disciplina('Campagna'))
      for (const d of distanze) {
        await userEvent.type(campagna.getByLabelText(`${d} m`), String(vera(d)).replace('.', ','))
      }
      // Il campo è già salvato quando la tacca è sul telefono.
      await waitFor(async () =>
        expect(await dbPredefinito().tacche_mirino.count()).toBe(distanze.length),
      )
    }
    const pulsante = () =>
      within(disciplina('Campagna')).getByRole('button', { name: 'Calcola mirini' })

    it('è spento finché non ci sono almeno 3 tacche con 10 e 60 m, e dice perché', async () => {
      await apri()
      const campagna = within(disciplina('Campagna'))
      expect(pulsante()).toBeDisabled()
      expect(
        campagna.getByText('Scrivi almeno 3 tacche, tra cui quelle a 10 e a 60 m'),
      ).toBeInTheDocument()
      await scrivi([10, 60])
      expect(pulsante()).toBeDisabled()
      // Quella in mezzo a scelta: 25 m invece di 30.
      await userEvent.type(campagna.getByLabelText('25 m'), String(vera(25)).replace('.', ','))
      await waitFor(() => expect(pulsante()).toBeEnabled())
      expect(
        campagna.queryByText('Scrivi almeno 3 tacche, tra cui quelle a 10 e a 60 m'),
      ).not.toBeInTheDocument()
    })

    it('mostra le altre distanze "calcolata" accanto al campo vuoto, e le salva "da inviare"', async () => {
      await apri()
      await scrivi([10, 30, 60])
      await userEvent.click(pulsante())
      const campagna = within(disciplina('Campagna'))
      // 9 distanze calcolate, ognuna con il valore e la scritta accanto al campo (testo, non solo colore).
      await waitFor(() => expect(campagna.getAllByText(CALCOLATA)).toHaveLength(9))
      // Il campo resta vuoto: è per la tacca vera.
      const campo20 = campagna.getByLabelText<HTMLInputElement>('20 m')
      expect(campo20).toHaveValue('')
      const righe = await dbPredefinito().tacche_mirino.toArray()
      const riga20 = righe.find((r) => r.distanza === 20)!
      expect(riga20.valore).toBeCloseTo(vera(20), 1)
      // Accanto al campo dei 20 m c'è proprio il suo valore calcolato.
      expect(campo20).toHaveAccessibleDescription(
        `${riga20.valore.toFixed(2).replace('.', ',')} calcolata`,
      )
      expect(righe).toHaveLength(12)
      expect(righe.filter((r) => r.calcolata)).toHaveLength(9)
      expect(righe.filter((r) => r.calcolata).every((r) => r.da_inviare === 1)).toBe(true)
      expect(await campagna.findByText('Calcolate 9 tacche.')).toBeInTheDocument()
    })

    it('le tacche scritte a mano non si toccano, nemmeno ricalcolando', async () => {
      await apri()
      await scrivi([10, 20, 30, 60])
      const prima = (await dbPredefinito().tacche_mirino.toArray()).filter((r) => !r.calcolata)
      await userEvent.click(pulsante())
      await within(disciplina('Campagna')).findByText('Calcolate 8 tacche.')
      await userEvent.click(pulsante())
      const dopo = await dbPredefinito().tacche_mirino.toArray()
      for (const r of prima) {
        expect(dopo.find((x) => x.distanza === r.distanza)).toEqual(r)
      }
      expect(dopo.filter((r) => r.calcolata).map((r) => r.distanza)).not.toContain(20)
    })

    it('ricalcolando si aggiornano solo le calcolate', async () => {
      await apri()
      await scrivi([10, 30, 60])
      await userEvent.click(pulsante())
      const campagna = within(disciplina('Campagna'))
      await campagna.findByText('Calcolate 9 tacche.')
      const prima = (await dbPredefinito().tacche_mirino.toArray()).find((r) => r.distanza === 20)!
      // Niente è cambiato: niente da aggiornare.
      await userEvent.click(pulsante())
      expect(await campagna.findByText('Niente da aggiornare.')).toBeInTheDocument()
      expect(
        (await dbPredefinito().tacche_mirino.toArray()).find((r) => r.distanza === 20),
      ).toEqual(prima)
      // Cambia una tacca scritta: le calcolate si aggiornano.
      await userEvent.clear(campagna.getByLabelText('60 m'))
      await userEvent.type(campagna.getByLabelText('60 m'), '3')
      await waitFor(async () =>
        expect(
          (await dbPredefinito().tacche_mirino.toArray()).find((r) => r.distanza === 60)?.valore,
        ).toBe(3),
      )
      await userEvent.click(pulsante())
      await waitFor(async () =>
        expect(
          (await dbPredefinito().tacche_mirino.toArray()).find((r) => r.distanza === 20)?.valore,
        ).not.toBe(prima.valore),
      )
    })

    it('se scrivi a mano una calcolata, diventa scritta a mano', async () => {
      await apri()
      await scrivi([10, 30, 60])
      await userEvent.click(pulsante())
      const campagna = within(disciplina('Campagna'))
      await campagna.findByText('Calcolate 9 tacche.')
      const campo = campagna.getByLabelText('20 m')
      expect(campo).toHaveValue('')
      await userEvent.type(campo, '2,5')
      await waitFor(async () =>
        expect(
          (await dbPredefinito().tacche_mirino.toArray()).find((r) => r.distanza === 20),
        ).toMatchObject({ valore: 2.5, calcolata: false, eliminata: false }),
      )
      await waitFor(() => expect(campagna.getAllByText(CALCOLATA)).toHaveLength(8))
      expect(campo).toHaveValue('2,5')
      // Ricalcolando, la sua tacca resta com'è.
      await userEvent.click(pulsante())
      expect(
        (await dbPredefinito().tacche_mirino.toArray()).find((r) => r.distanza === 20),
      ).toMatchObject({ valore: 2.5, calcolata: false })
    })

    it('con più di tre tacche segnala quella fuori curva, senza cambiarla', async () => {
      await apri()
      await scrivi([10, 20, 30, 60])
      const storta45 = Math.round((vera(45) + 0.6) * 100) / 100
      const campagna = within(disciplina('Campagna'))
      expect(campagna.queryByText(/^Fuori curva/)).not.toBeInTheDocument()
      // Una tacca a 45 m molto storta.
      await userEvent.type(campagna.getByLabelText('45 m'), String(storta45).replace('.', ','))
      // L'avviso è accanto alla riga della tacca storta (una curva tirata da un'altra può far scattare altre righe).
      await waitFor(() =>
        expect(campagna.getByLabelText('45 m')).toHaveAccessibleDescription(
          /^Fuori curva: attesa circa \d,\d\d\. Controllala$/,
        ),
      )
      const storta = (await dbPredefinito().tacche_mirino.toArray()).find((r) => r.distanza === 45)
      expect(storta).toMatchObject({
        valore: storta45,
        calcolata: false,
      })
    })

    it('arriva dal server segnata "calcolata" e si vede', async () => {
      const remoto = remotoConStorico()
      remoto.scrivi('tacche_mirino', {
        atleta_id: ATLETA.id,
        divisione: 'OL',
        disciplina: 'campagna',
        distanza: 25,
        valore: 3.1,
        nota: '',
        eliminata: false,
        calcolata: true,
        modificato_il: '2026-12-01T08:00:00.000Z',
        aggiornato_il: AGGIORNATO,
      })
      await apri(remoto)
      const campagna = within(disciplina('Campagna'))
      expect(await campagna.findByText('3,10 calcolata')).toBeInTheDocument()
      expect(campagna.getByLabelText('25 m')).toHaveValue('')
    })
  })

  it('le tacche arrivate dal server si vedono nei campi', async () => {
    const remoto = remotoConStorico()
    remoto.scrivi('tacche_mirino', {
      atleta_id: ATLETA.id,
      divisione: 'OL',
      disciplina: 'outdoor',
      distanza: 70,
      valore: 4.5,
      nota: '',
      eliminata: false,
      calcolata: false,
      modificato_il: '2026-12-01T08:00:00.000Z',
      aggiornato_il: AGGIORNATO,
    })
    await apri(remoto)
    await waitFor(() =>
      expect(within(disciplina('Outdoor')).getByLabelText('70 m')).toHaveValue('4,50'),
    )
  })
})

describe('tacche del mirino: sotto il titolo di una simulazione', () => {
  const GIORNO = '2026-12-07'
  const simulazione = (dati: Partial<SimulazioneSalvata>): SimulazioneSalvata => ({
    id: nuovoId(),
    atleta_id: ATLETA.id,
    giorno: GIORNO,
    formato: '70m',
    distanza: 70,
    bersaglio: '122',
    frecce: [],
    conclusa: false,
    eliminata: false,
    creata_il: '2026-12-07T08:00:00.000Z',
    modificato_il: '2026-12-07T08:00:00.000Z',
    ...dati,
  })
  const conTacca = (distanza: number, disciplina: 'indoor' | 'outdoor', valore: number) => {
    const remoto = new RemotoFinto()
    remoto.scrivi('tacche_mirino', {
      atleta_id: ATLETA.id,
      divisione: 'OL',
      disciplina,
      distanza,
      valore,
      nota: '',
      eliminata: false,
      calcolata: false,
      modificato_il: '2026-12-01T08:00:00.000Z',
      aggiornato_il: AGGIORNATO,
    })
    return remoto
  }
  const apriSimulazione = async (s: SimulazioneSalvata, remoto: RemotoFinto) => {
    await dbPredefinito().simulazioni.put(s)
    await renderApp(`/allenamento/${s.giorno}/simulazione/${s.id}`, {
      servizio: servizioFinto({ remoto }).servizio,
    })
    await screen.findByRole('group', { name: 'Valore della freccia' })
  }

  it('la tacca della distanza della simulazione', async () => {
    await apriSimulazione(simulazione({}), conTacca(70, 'outdoor', 4.25))
    expect(await screen.findByText('Tacca del mirino · 70 m: 4,25')).toBeInTheDocument()
  })

  it('indoor: la tacca di quella distanza', async () => {
    await apriSimulazione(
      simulazione({ formato: '18m', distanza: null, bersaglio: 'trispot' }),
      conTacca(18, 'indoor', 3.1),
    )
    expect(await screen.findByText('Tacca del mirino · 18 m: 3,10')).toBeInTheDocument()
  })

  it('senza tacca scritta non si mostra niente', async () => {
    await apriSimulazione(simulazione({}), conTacca(60, 'outdoor', 5))
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByText(/Tacca del mirino/)).not.toBeInTheDocument()
  })
})
