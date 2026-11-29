import { useEffect, useId, useState } from 'react'
import { useAccesso } from '../../accesso/contesto'
import { Button } from '../../componenti/Button'
import { Notice } from '../../componenti/Notice'
import { useOnline } from '../../stato/useOnline'
import { useSincronizzazione } from '../../sync/contesto'
import { prendiSimulazione } from '../simulazioni'
import styles from './Simulazione.module.css'

/** Ogni quanto si chiedono le frecce nuove mentre si guarda una simulazione dell'orologio. */
export const INTERVALLO_OROLOGIO_MS = 30 * 1000

/**
 * "In corso sull'orologio": la pagina di una simulazione che l'orologio sta segnando. Finché è aperta, ogni 30
 * secondi si sincronizza (non in secondo piano; senza rete il giro non parte). L'atleta può prenderla sul
 * telefono; l'allenatore la guarda soltanto.
 */
export function SullOrologio({ id, solaLettura }: { id: string; solaLettura: boolean }) {
  const { db, aggiorna, modificato } = useSincronizzazione()
  const { servizio } = useAccesso()
  const online = useOnline()
  const motivo = useId()
  const [conferma, setConferma] = useState(false)
  const [inCorso, setInCorso] = useState(false)
  const [errore, setErrore] = useState(false)

  useEffect(() => {
    const ogniTanto = window.setInterval(() => {
      if (document.visibilityState === 'visible') void aggiorna()
    }, INTERVALLO_OROLOGIO_MS)
    return () => window.clearInterval(ogniTanto)
  }, [aggiorna])

  const prendi = async () => {
    setInCorso(true)
    setErrore(false)
    try {
      await prendiSimulazione(db, servizio.remoto, id)
      modificato({ scarica: true })
    } catch {
      setErrore(true)
    } finally {
      setInCorso(false)
    }
  }

  const continua = (
    <Button
      variant={conferma ? 'primary' : 'secondary'}
      disabled={!online}
      loading={inCorso}
      aria-describedby={online ? undefined : motivo}
      onClick={() => (conferma ? void prendi() : setConferma(true))}
    >
      Continua sul telefono
    </Button>
  )

  return (
    <div className={styles.orologio}>
      <Notice status="info">
        <strong>In corso sull’orologio</strong>
        <br />
        Le frecce arrivano qui da sole.
      </Notice>
      {!solaLettura && (
        <>
          {conferma && (
            <Notice status="warning">
              Le frecce non ancora arrivate dall’orologio andranno perse.
            </Notice>
          )}
          {errore && <Notice status="error">Non riuscito. Riprova tra poco.</Notice>}
          {continua}
          {!online && (
            <p id={motivo} className={`type-caption ${styles.nota}`}>
              Serve la rete per continuare sul telefono.
            </p>
          )}
          {conferma && (
            <Button variant="text" onClick={() => setConferma(false)}>
              Annulla
            </Button>
          )}
        </>
      )}
    </div>
  )
}
