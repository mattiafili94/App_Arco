import { useId, type InputHTMLAttributes } from 'react'
import styles from './Field.module.css'

export interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string
  /** Suggerimento sotto l'etichetta (es. il formato atteso). */
  hint?: string
  /**
   * Testo in sola lettura accanto al campo, piccolo e secondario (es. un valore calcolato). Chi lo usa passa
   * sempre una stringa (`''` = niente da mostrare): così il campo resta allo stesso posto e non perde il fuoco
   * quando il testo compare o sparisce mentre si scrive.
   */
  accanto?: string
  /** Errore accanto al campo: cosa non va e come correggerlo. */
  error?: string
}

/** Campo di testo (UI Top, Field): etichetta sempre visibile, errore accanto al campo. */
export function Field({ label, hint, accanto, error, className, ...input }: FieldProps) {
  const id = useId()
  const idAiuto = `${id}-aiuto`
  const idAccanto = `${id}-accanto`
  const idErrore = `${id}-errore`
  const descritto =
    [hint && idAiuto, accanto && idAccanto, error && idErrore].filter(Boolean).join(' ') ||
    undefined

  const campo = (
    <input
      {...input}
      id={id}
      className={styles.input}
      aria-invalid={error ? true : undefined}
      aria-describedby={descritto}
    />
  )

  return (
    <div className={[styles.field, className].filter(Boolean).join(' ')}>
      <label htmlFor={id} className={`type-label ${styles.label}`}>
        {label}
      </label>
      {hint && (
        <p id={idAiuto} className={`type-caption ${styles.hint}`}>
          {hint}
        </p>
      )}
      {accanto !== undefined ? (
        <div className={styles.riga}>
          {campo}
          {accanto && (
            <span id={idAccanto} className={`type-caption ${styles.accanto}`}>
              {accanto}
            </span>
          )}
        </div>
      ) : (
        campo
      )}
      {error && (
        <p id={idErrore} className={`type-caption ${styles.error}`}>
          {error}
        </p>
      )}
    </div>
  )
}
