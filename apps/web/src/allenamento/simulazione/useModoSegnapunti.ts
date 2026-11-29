import { useState } from 'react'

export type Modo = 'tastierino' | 'bersaglio'
const CHIAVE_MODO = 'arco.segnapunti.modo'

/** Come si segnano le frecce: tastierino o bersaglio. Il telefono si ricorda l'ultima scelta. */
export function useModoSegnapunti(): [Modo, (m: Modo) => void] {
  const [modo, setModo] = useState<Modo>(() => {
    try {
      return localStorage.getItem(CHIAVE_MODO) === 'bersaglio' ? 'bersaglio' : 'tastierino'
    } catch {
      return 'tastierino'
    }
  })
  const imposta = (m: Modo) => {
    setModo(m)
    try {
      localStorage.setItem(CHIAVE_MODO, m)
    } catch {
      // Senza memoria del browser (finestra privata) la scelta vale solo per questa pagina.
    }
  }
  return [modo, imposta]
}
