import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MESSAGGIO_AZIONE_FALLITA, useAzione } from './useAzione'

const rinviata = <T,>() => {
  let risolvi!: (v: T) => void
  let rifiuta!: (e: unknown) => void
  const promessa = new Promise<T>((ok, no) => {
    risolvi = ok
    rifiuta = no
  })
  return { promessa, risolvi, rifiuta }
}

describe('useAzione', () => {
  it('è occupato mentre lavora e restituisce il valore', async () => {
    const { result } = renderHook(() => useAzione())
    const lavoro = rinviata<number>()
    let esito: Awaited<ReturnType<typeof result.current.esegui<number>>> = null
    let fine!: Promise<void>
    act(() => {
      fine = result.current.esegui(() => lavoro.promessa).then((e) => void (esito = e))
    })
    expect(result.current.occupato).toBe(true)
    await act(async () => {
      lavoro.risolvi(7)
      await fine
    })
    expect(result.current.occupato).toBe(false)
    expect(result.current.errore).toBeNull()
    expect(esito).toEqual({ ok: true, valore: 7 })
  })

  it('un secondo tocco mentre lavora non fa partire niente', async () => {
    const { result } = renderHook(() => useAzione())
    const lavoro = rinviata<void>()
    let chiamate = 0
    let fine!: Promise<unknown>
    act(() => {
      fine = result.current.esegui(() => {
        chiamate++
        return lavoro.promessa
      })
    })
    let secondo: unknown
    await act(async () => {
      secondo = await result.current.esegui(async () => {
        chiamate++
      })
    })
    expect(secondo).toBeNull()
    expect(chiamate).toBe(1)
    await act(async () => {
      lavoro.risolvi()
      await fine
    })
  })

  it('se fallisce mostra il messaggio dell’errore, e il tentativo dopo lo toglie', async () => {
    const { result } = renderHook(() => useAzione())
    await act(async () => {
      expect(
        await result.current.esegui(async () => {
          throw new Error('Serve la rete.')
        }),
      ).toEqual({ ok: false })
    })
    expect(result.current.errore).toBe('Serve la rete.')
    expect(result.current.occupato).toBe(false)
    await act(async () => {
      await result.current.esegui(async () => 1)
    })
    expect(result.current.errore).toBeNull()
  })

  it('un errore senza messaggio dice "non riuscito"', async () => {
    const { result } = renderHook(() => useAzione())
    await act(async () => {
      await result.current.esegui(async () => {
        throw 'boh'
      })
    })
    expect(result.current.errore).toBe(MESSAGGIO_AZIONE_FALLITA)
  })
})
