import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ContenitoreErrore } from './ContenitoreErrore'

let rotta = true
function Pagina() {
  if (rotta) throw new Error('rotta')
  return <p>Pagina a posto</p>
}

afterEach(() => {
  rotta = true
  vi.restoreAllMocks()
})

describe('ContenitoreErrore', () => {
  it('mostra il messaggio al posto della pagina bianca e "Riprova" rimonta la pagina', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <ContenitoreErrore>
        <Pagina />
      </ContenitoreErrore>,
    )
    expect(screen.getByRole('heading', { name: 'Qualcosa è andato storto' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: "Torna all'inizio" })).toBeInTheDocument()
    rotta = false
    await userEvent.click(screen.getByRole('button', { name: 'Riprova' }))
    expect(screen.getByText('Pagina a posto')).toBeInTheDocument()
  })

  it('cambiando pagina (chiave) l errore sparisce', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { rerender } = render(
      <ContenitoreErrore chiave="/a">
        <Pagina />
      </ContenitoreErrore>,
    )
    rotta = false
    rerender(
      <ContenitoreErrore chiave="/b">
        <Pagina />
      </ContenitoreErrore>,
    )
    expect(screen.getByText('Pagina a posto')).toBeInTheDocument()
  })

  it('senza errori mostra la pagina', () => {
    rotta = false
    render(
      <ContenitoreErrore>
        <Pagina />
      </ContenitoreErrore>,
    )
    expect(screen.getByText('Pagina a posto')).toBeInTheDocument()
  })
})
