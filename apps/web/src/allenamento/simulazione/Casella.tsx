import type { ValoreFreccia } from '@arco/shared'
import { classeZona } from './zone'
import styles from './Simulazione.module.css'

/** Un valore segnato (nella volée o nell'elenco): è un pulsante, per poterlo correggere. */
export function Casella({
  valore,
  indice,
  selezionata,
  onScegli,
  etichetta,
  solaLettura = false,
}: {
  valore: ValoreFreccia | null
  indice: number
  selezionata: boolean
  onScegli(indice: number): void
  etichetta: string
  /** Solo da guardare (l'allenatore): niente correzioni. */
  solaLettura?: boolean
}) {
  if (valore !== null && solaLettura) {
    return (
      <span className={`${styles.casella} ${classeZona(valore)}`}>
        <span className="visually-hidden">{`${etichetta}: `}</span>
        {valore}
      </span>
    )
  }
  if (valore === null) {
    return (
      <span className={`${styles.casella} ${styles.vuota}`} aria-hidden="true">
        –
      </span>
    )
  }
  return (
    <button
      type="button"
      className={`${styles.casella} ${classeZona(valore)} ${selezionata ? styles.scelta : ''}`}
      aria-label={`${etichetta}: ${valore}. Tocca per correggere.`}
      aria-pressed={selezionata}
      onClick={() => onScegli(indice)}
    >
      {valore}
    </button>
  )
}
