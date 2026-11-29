import { createContext, useContext } from 'react'
import type { ArcoDb } from './db'

export type FaseSincronizzazione = 'ferma' | 'in-corso' | 'errore'

export interface StatoSincronizzazione {
  fase: FaseSincronizzazione
  /** Quando la copia sul telefono è stata aggiornata l'ultima volta (ms), `null` se mai. */
  ultima: number | null
  /** Il server chiede una versione dell'app più nuova di questa: va aggiornata subito. */
  appObsoleta: boolean
}

export interface ValoreSincronizzazione {
  stato: StatoSincronizzazione
  /** Il database sul telefono, per le schermate. */
  db: ArcoDb
  /** Scarica le novità adesso (pulsante "Aggiorna"). Non fa niente se è già in corso o senza rete. */
  aggiorna(): Promise<void>
  /**
   * Segnala che sul telefono c'è una modifica da inviare (allenamento): parte subito solo l'invio delle
   * righe modificate (senza scaricare le novità), oppure appena finito il lavoro già in corso.
   * `scarica: true` per una modifica fatta direttamente sul server (es. "Atleti che segui"): serve anche
   * lo scarico delle novità, quindi parte un giro completo.
   */
  modificato(opzioni?: { scarica?: boolean }): void
}

export const Contesto = createContext<ValoreSincronizzazione | null>(null)

export function useSincronizzazione(): ValoreSincronizzazione {
  const valore = useContext(Contesto)
  if (!valore) throw new Error('useSincronizzazione va usato dentro Sincronizzazione')
  return valore
}
