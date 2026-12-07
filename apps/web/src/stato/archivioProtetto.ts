import { useEffect, useState } from 'react'

/** Chiede al browser di non cancellare la copia dei dati sul telefono. Se non si può o dice no: silenzio. */
export async function chiediArchivioProtetto(): Promise<void> {
  try {
    await navigator.storage?.persist?.()
  } catch {
    // Niente messaggi: è solo una richiesta.
  }
}

/** `true` protetta, `false` cancellabile dal browser, `null` non si sa (o non supportato). */
export function useArchivioProtetto(): boolean | null {
  const [protetto, setProtetto] = useState<boolean | null>(null)
  useEffect(() => {
    let vivo = true
    const letto = navigator.storage?.persisted?.()
    if (letto) {
      letto.then(
        (v) => vivo && setProtetto(v),
        () => {},
      )
    }
    return () => {
      vivo = false
    }
  }, [])
  return protetto
}
