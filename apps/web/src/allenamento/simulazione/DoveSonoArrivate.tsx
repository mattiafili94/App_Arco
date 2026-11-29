import type { BersaglioConAnelli, Posizione, RiepilogoSimulazione, Simulazione } from '@arco/shared'
import { BersaglioTocco, type PuntoSuBersaglio } from '../../componenti/BersaglioTocco'
import styles from './Simulazione.module.css'

/** "Dove sono arrivate le frecce": un bersaglio per prova con le frecce segnate toccando (solo con gli anelli). */
export function DoveSonoArrivate({
  simulazione: s,
  riepilogo: r,
  posizioni,
  conAnelli,
}: {
  simulazione: Simulazione
  riepilogo: RiepilogoSimulazione
  posizioni: readonly (Posizione | null)[]
  conAnelli: BersaglioConAnelli | null
}) {
  return (
    <>
      {r.prove.map((p, i) => {
        const prima = r.prove.slice(0, i).reduce((t, x) => t + x.prova.frecceTotali, 0)
        const punti: PuntoSuBersaglio[] = s.frecce.flatMap((v, k) => {
          const pos = posizioni[k]
          return pos && k >= prima && k < prima + p.prova.frecceTotali
            ? [
                {
                  posizione: pos,
                  etichetta: `Freccia ${k - prima + 1}: ${v}`,
                  stato: 'prima' as const,
                },
              ]
            : []
        })
        if (punti.length === 0 || conAnelli === null) return null
        return (
          <section
            key={i}
            className={styles.mappa}
            aria-label={`Dove sono arrivate le frecce${r.prove.length > 1 ? ` · prova ${i + 1}` : ''}`}
          >
            <h2 className={`type-label ${styles.titolo}`}>
              {r.prove.length > 1
                ? `Dove sono arrivate · prova ${i + 1}`
                : 'Dove sono arrivate le frecce'}
            </h2>
            <BersaglioTocco
              bersaglio={conAnelli}
              compound={s.compound ?? false}
              punti={punti}
              etichetta={`Bersaglio con ${punti.length} frecce`}
            />
          </section>
        )
      })}
    </>
  )
}
