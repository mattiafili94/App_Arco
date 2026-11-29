import { useCallback, useRef, useState } from 'react'

export const MESSAGGIO_AZIONE_FALLITA = 'Non riuscito. Riprova tra poco.'

export type EsitoAzione<T> = { ok: true; valore: T } | { ok: false }

/**
 * Un'azione dell'interfaccia che richiede tempo (una chiamata al server): "occupato" mentre lavora, l'errore
 * se fallisce, e un secondo tocco mentre è in corso non fa partire niente (`esegui` restituisce `null`).
 * L'errore mostrato è il messaggio di quello lanciato, oppure `MESSAGGIO_AZIONE_FALLITA`.
 */
export function useAzione() {
  const [occupato, setOccupato] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const inCorso = useRef(false)

  const esegui = useCallback(
    async <T>(azione: () => Promise<T>): Promise<EsitoAzione<T> | null> => {
      if (inCorso.current) return null
      inCorso.current = true
      setOccupato(true)
      setErrore(null)
      try {
        return { ok: true, valore: await azione() }
      } catch (e) {
        setErrore(e instanceof Error ? e.message : MESSAGGIO_AZIONE_FALLITA)
        return { ok: false }
      } finally {
        inCorso.current = false
        setOccupato(false)
      }
    },
    [],
  )

  return { occupato, errore, esegui }
}
