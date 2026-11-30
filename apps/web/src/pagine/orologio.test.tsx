import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Orologio } from '@arco/shared'
import { renderApp } from '../test/render'
import { CODICE_OROLOGIO, servizioFinto } from '../test/servizioFinto'

// L'indirizzo dello store si può cambiare da un test all'altro.
const store = vi.hoisted(() => ({ link: null as string | null }))
vi.mock('./storeGarmin', () => ({
  get LINK_STORE_GARMIN() {
    return store.link
  },
}))

afterEach(() => {
  vi.restoreAllMocks()
  store.link = null
})

const comeInstallare = () => within(screen.getByRole('region', { name: 'Come installare' }))

const VECCHIO: Orologio = {
  id: 'orologio-1',
  nome: 'Orologio di prova',
  piattaforma: 'garmin',
  collegato_il: new Date().toISOString(),
  usato_il: null,
}
const USATO: Orologio = {
  ...VECCHIO,
  id: 'orologio-2',
  nome: 'Secondo di prova',
  usato_il: new Date().toISOString(),
}

async function apri(orologi: Orologio[] = []) {
  const finto = servizioFinto({ orologi })
  await renderApp('/impostazioni/orologio', { servizio: finto.servizio })
  return finto
}

const campo = () => screen.getByLabelText('Codice mostrato sull’orologio')
const collega = () => screen.getByRole('button', { name: 'Collega' })
const elenco = () => screen.getByRole('region', { name: 'Orologi collegati' })

function rete(accesa: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(accesa)
  act(() => {
    window.dispatchEvent(new Event(accesa ? 'online' : 'offline'))
  })
}

describe('Impostazioni → Orologio', () => {
  it('si apre da Impostazioni e ci torna', async () => {
    await renderApp('/impostazioni')
    await userEvent.click(screen.getByRole('link', { name: 'Orologio' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Orologio' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Impostazioni' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Impostazioni' })).toBeInTheDocument()
  })

  it('come installare: tre passi, e finché non c’è l’indirizzo dice "in arrivo"', async () => {
    await apri()
    const passi = comeInstallare().getAllByRole('listitem')
    expect(passi).toHaveLength(3)
    expect(passi[0]).toHaveTextContent(/Garmin Connect.*Connect IQ Store/)
    expect(passi[1]).toHaveTextContent(/Cerca “Arcieri Eugubini”.*Installa/)
    expect(passi[2]).toHaveTextContent(/Apri l’app sull’orologio.*codice/)
    expect(comeInstallare().getByText(/in arrivo sul Connect IQ Store/)).toBeInTheDocument()
    expect(comeInstallare().queryByRole('link')).not.toBeInTheDocument()
  })

  it('con l’indirizzo dello store: collegamento che si apre fuori, niente "in arrivo"', async () => {
    store.link = 'https://apps.garmin.com/apps/esempio'
    await apri()
    const link = comeInstallare().getByRole('link', { name: /Apri la pagina nello store/ })
    expect(link).toHaveAttribute('href', store.link)
    expect(link).toHaveAttribute('target', '_blank')
    expect(comeInstallare().getAllByRole('listitem')).toHaveLength(3)
    expect(screen.queryByText(/in arrivo/)).not.toBeInTheDocument()
  })

  it('senza orologi lo dice', async () => {
    await apri()
    expect(await screen.findByText('Nessun orologio collegato.')).toBeInTheDocument()
  })

  it('elenco: nome, quando è stato collegato e quando è stato usato', async () => {
    await apri([VECCHIO, USATO])
    const righe = within(await screen.findByRole('region', { name: 'Orologi collegati' }))
    const voci = await righe.findAllByRole('listitem')
    expect(voci).toHaveLength(2)
    expect(voci[0]).toHaveTextContent('Orologio di prova')
    expect(voci[0]).toHaveTextContent(/Collegato: oggi alle \d\d:\d\d/)
    expect(voci[0]).toHaveTextContent('Usato l’ultima volta: mai')
    expect(voci[1]).toHaveTextContent(/Usato l’ultima volta: oggi alle/)
  })

  it('codice giusto: maiuscole e senza spazi, collega e aggiorna l’elenco', async () => {
    const { servizio } = await apri()
    await userEvent.type(campo(), 'ab3 x9k')
    expect(campo()).toHaveValue(CODICE_OROLOGIO)
    await userEvent.click(collega())

    expect(servizio.collegaOrologio).toHaveBeenCalledWith(CODICE_OROLOGIO)
    expect(await screen.findByText('Orologio collegato.')).toBeInTheDocument()
    expect(await within(elenco()).findByText('Instinct 2X')).toBeInTheDocument()
    expect(campo()).toHaveValue('')
  })

  it('codice sbagliato o scaduto: dice di chiederne uno nuovo', async () => {
    await apri()
    await userEvent.type(campo(), 'ZZZZZZ')
    await userEvent.click(collega())
    expect(
      await screen.findByText(/Codice sbagliato o scaduto\. Sull’orologio chiedi un codice nuovo/),
    ).toBeInTheDocument()
    expect(campo()).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByText('Orologio collegato.')).not.toBeInTheDocument()
    // Appena si corregge, l'errore sparisce.
    await userEvent.type(campo(), '{Backspace}')
    expect(campo()).not.toHaveAttribute('aria-invalid')
  })

  it('codice incompleto: non chiede niente al server', async () => {
    const { servizio } = await apri()
    await userEvent.type(campo(), 'AB3')
    await userEvent.click(collega())
    expect(screen.getByText('Il codice ha 6 caratteri.')).toBeInTheDocument()
    expect(servizio.collegaOrologio).not.toHaveBeenCalled()
  })

  it('se il server non risponde mentre si collega, lo dice', async () => {
    const { servizio } = await apri()
    servizio.collegaOrologio.mockRejectedValueOnce(new Error('Non riuscito. Riprova tra poco.'))
    await userEvent.type(campo(), CODICE_OROLOGIO)
    await userEvent.click(collega())
    expect(await screen.findByRole('alert')).toHaveTextContent('Non riuscito. Riprova tra poco.')
  })

  it('scollega solo dopo la conferma', async () => {
    const { servizio } = await apri([VECCHIO])
    await userEvent.click(await screen.findByRole('button', { name: 'Scollega' }))
    expect(screen.getByText(/smette subito di mandare dati/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Annulla' }))
    expect(servizio.scollegaOrologio).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Scollega' }))
    await userEvent.click(screen.getByRole('button', { name: 'Scollega Orologio di prova' }))
    expect(servizio.scollegaOrologio).toHaveBeenCalledWith('orologio-1')
    expect(await screen.findByText('Orologio di prova scollegato.')).toBeInTheDocument()
    expect(await screen.findByText('Nessun orologio collegato.')).toBeInTheDocument()
  })

  it('se scollegare non riesce, l’orologio resta e l’errore si vede lì', async () => {
    const { servizio } = await apri([VECCHIO])
    servizio.scollegaOrologio.mockRejectedValueOnce(new Error('Non riuscito. Riprova tra poco.'))
    await userEvent.click(await screen.findByRole('button', { name: 'Scollega' }))
    await userEvent.click(screen.getByRole('button', { name: 'Scollega Orologio di prova' }))
    expect(await within(elenco()).findByRole('alert')).toHaveTextContent('Non riuscito')
    expect(within(elenco()).getByText('Orologio di prova')).toBeInTheDocument()
  })

  it('mentre carica lo dice; se non riesce si può riprovare', async () => {
    const finto = servizioFinto({ orologi: [VECCHIO] })
    let fallisci: (e: Error) => void = () => {}
    finto.servizio.mieiOrologi.mockImplementationOnce(
      () => new Promise((_, rifiuta) => (fallisci = rifiuta)),
    )
    await renderApp('/impostazioni/orologio', { servizio: finto.servizio })
    expect(screen.getByText('Carico gli orologi…')).toBeInTheDocument()
    await waitFor(() => expect(finto.servizio.mieiOrologi).toHaveBeenCalled())

    await act(async () => fallisci(new Error('Non riuscito. Riprova tra poco.')))
    expect(screen.getByRole('alert')).toHaveTextContent('Non riuscito')
    await userEvent.click(screen.getByRole('button', { name: 'Riprova' }))
    expect(await screen.findByText('Orologio di prova')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('aperta senza rete: lo dice, non chiede niente e non si può collegare', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const { servizio } = await apri([VECCHIO])
    expect(screen.getByText(/Serve la rete per vedere, collegare e scollegare/)).toBeInTheDocument()
    expect(campo()).toBeDisabled()
    expect(collega()).toBeDisabled()
    expect(screen.queryByRole('region', { name: 'Orologi collegati' })).not.toBeInTheDocument()
    expect(servizio.mieiOrologi).not.toHaveBeenCalled()

    // Torna la rete: l'elenco arriva da solo.
    rete(true)
    expect(await screen.findByText('Orologio di prova')).toBeInTheDocument()
    expect(collega()).toBeEnabled()
  })

  it('se la rete cade, l’elenco resta ma "Scollega" è disattivato', async () => {
    await apri([VECCHIO])
    await screen.findByText('Orologio di prova')
    rete(false)
    expect(screen.getByText('Orologio di prova')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Scollega' })).toBeDisabled()
    expect(collega()).toBeDisabled()
  })
})
