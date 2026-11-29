import type { unitaDiTiro, ValoreFreccia } from '@arco/shared'
import { Casella } from './Casella'
import styles from './Simulazione.module.css'

/** La volée (o passata, o piazzola) che si sta tirando: le sue frecce e i totali. */
export function VoleeInCorso({
  unita,
  frecceVolee,
  valori,
  primaDellaVolee,
  numeroVolee,
  selezionata,
  onScegli,
  solaLettura,
  testoTotali,
}: {
  unita: ReturnType<typeof unitaDiTiro>
  frecceVolee: number
  valori: readonly ValoreFreccia[]
  /** Indice della prima freccia della volée dentro tutte le frecce della simulazione. */
  primaDellaVolee: number
  numeroVolee: number
  selezionata: number | null
  onScegli(indice: number): void
  solaLettura: boolean
  testoTotali: string
}) {
  return (
    <section className={styles.volee} aria-label={`${unita.maiuscolo} in corso`}>
      <div className={styles.frecce}>
        {Array.from({ length: frecceVolee }, (_, i) => (
          <Casella
            key={i}
            valore={valori[i] ?? null}
            indice={primaDellaVolee + i}
            selezionata={selezionata === primaDellaVolee + i}
            onScegli={onScegli}
            solaLettura={solaLettura}
            etichetta={`Freccia ${i + 1} della ${unita.minuscolo} ${numeroVolee}`}
          />
        ))}
      </div>
      <p className={`type-caption ${styles.nota}`} aria-live="polite">
        {testoTotali}
      </p>
    </section>
  )
}
