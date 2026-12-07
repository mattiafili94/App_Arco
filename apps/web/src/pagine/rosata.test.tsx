import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Posizione, Simulazione, ValoreFreccia } from '@arco/shared'
import { nuovoId } from '../allenamento/simulazioni'
import { dbPredefinito } from '../sync/db'
import { renderApp } from '../test/render'
import { ATLETA, servizioFinto } from '../test/servizioFinto'

// Oggi: mercoledì 11 novembre 2026.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 10, 0))
})
afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
})

/** Sei frecce attorno a (cx, cy): il centro della rosata è (cx, cy). */
const attorno = (cx: number, cy: number, r: number): Posizione[] => [
  [cx + r, cy],
  [cx - r, cy],
  [cx, cy + r],
  [cx, cy - r],
  [cx + r, cy],
  [cx - r, cy],
]

async function salva(giorno: string, r: number, extra: Partial<Simulazione> = {}) {
  const frecce: ValoreFreccia[] = Array(6).fill('9')
  const s: Simulazione = {
    id: nuovoId(),
    atleta_id: ATLETA.id,
    giorno,
    formato: '18m',
    distanza: null,
    bersaglio: 'singolo',
    frecce,
    posizioni: attorno(0, 0.1, r),
    conclusa: false,
    eliminata: false,
    creata_il: `${giorno}T08:00:00.000Z`,
    modificato_il: `${giorno}T08:00:00.000Z`,
    ...extra,
  }
  await dbPredefinito().simulazioni.put(s)
}

const apri = async () => {
  await renderApp('/allenamento/rosata', { servizio: servizioFinto().servizio })
  await screen.findByRole('heading', { name: 'La mia rosata' })
}

describe('la pagina della rosata', () => {
  it('senza simulazioni dice che non c’è niente da mostrare', async () => {
    await apri()
    expect(await screen.findByText('Nessuna rosata in questo periodo')).toBeInTheDocument()
  })

  it('le simulazioni a tastierino (senza posizioni) non fanno rosata', async () => {
    await salva('2026-11-05', 0.05, { posizioni: undefined })
    await apri()
    expect(await screen.findByText('Nessuna rosata in questo periodo')).toBeInTheDocument()
  })

  it('una prova con le frecce di due simulazioni: bersaglio, centro, larghezza e andamento', async () => {
    await salva('2026-11-01', 0.1)
    await salva('2026-11-08', 0.05)
    await apri()
    const sezione = await screen.findByRole('region', { name: '18 m · Bersaglio singolo' })
    expect(
      within(sezione).getByRole('img', {
        name: 'Bersaglio con le 12 frecce del periodo e il centro della rosata',
      }),
    ).toBeInTheDocument()
    // Centro a 0,1 verso il basso (singolo: 20 cm per unità) = 2 cm in basso.
    expect(screen.getByText('In media 2 cm in basso')).toBeInTheDocument()
    expect(screen.getByText('12 frecce in 2 simulazioni')).toBeInTheDocument()
    // La larghezza cala (0,1 → 0,05 di raggio = 2 → 1 cm) e il grafico c'è, con la tabella per chi non lo vede.
    expect(
      screen.getByRole('group', { name: 'Larghezza della rosata, 18 m · Bersaglio singolo' }),
    ).toBeInTheDocument()
    const tabella = screen.getByRole('table', {
      name: 'Larghezza della rosata, 18 m · Bersaglio singolo',
      hidden: true,
    })
    const righe = within(tabella).getAllByRole('row', { hidden: true })
    expect(righe).toHaveLength(3)
    expect(righe[1]).toHaveTextContent('2 cm')
    expect(righe[2]).toHaveTextContent('1 cm')
  })

  it('con una sola simulazione niente grafico (non c’è un andamento)', async () => {
    await salva('2026-11-01', 0.1)
    await apri()
    await screen.findByRole('region', { name: '18 m · Bersaglio singolo' })
    expect(screen.queryByRole('group', { name: /Larghezza della rosata/ })).not.toBeInTheDocument()
  })

  it('prove diverse stanno in sezioni diverse', async () => {
    await salva('2026-11-01', 0.1)
    await salva('2026-11-02', 0.1, { bersaglio: 'trispot' })
    await salva('2026-11-03', 0.1, { formato: '70m', distanza: 70, bersaglio: '122' })
    await apri()
    expect(await screen.findByRole('region', { name: '18 m · Bersaglio singolo' })).toBeVisible()
    expect(screen.getByRole('region', { name: '18 m · Trispot' })).toBeVisible()
    expect(screen.getByRole('region', { name: '70 m · 122 cm' })).toBeVisible()
  })

  it('di base gli ultimi 30 giorni; si può scegliere un anno o tutto', async () => {
    await salva('2026-11-01', 0.1)
    await salva('2026-08-01', 0.1)
    await salva('2025-05-01', 0.1)
    await apri()
    const sezione = await screen.findByRole('region', { name: '18 m · Bersaglio singolo' })
    expect(within(sezione).getByText('6 frecce in 1 simulazione')).toBeInTheDocument()

    const periodo = screen.getByLabelText('Periodo')
    expect(
      within(periodo)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Ultimi 30 giorni', '2026', '2025', 'Tutto'])
    await userEvent.selectOptions(periodo, '2026')
    expect(await screen.findByText('12 frecce in 2 simulazioni')).toBeInTheDocument()
    await userEvent.selectOptions(periodo, 'tutto')
    expect(await screen.findByText('18 frecce in 3 simulazioni')).toBeInTheDocument()
    await userEvent.selectOptions(periodo, '2025')
    expect(await screen.findByText('6 frecce in 1 simulazione')).toBeInTheDocument()
  })

  it('le simulazioni cancellate non contano', async () => {
    await salva('2026-11-01', 0.1, { eliminata: true })
    await apri()
    expect(await screen.findByText('Nessuna rosata in questo periodo')).toBeInTheDocument()
  })

  it('dal tab Allenamento c’è il collegamento alla pagina', async () => {
    await renderApp('/allenamento', { servizio: servizioFinto().servizio })
    const link = await screen.findByRole('link', { name: /La mia rosata/ })
    expect(link).toHaveAttribute('href', '/allenamento/rosata')
  })
})
