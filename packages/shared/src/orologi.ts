// Il collegamento dell'orologio (docs/piani/orologio/): logica pura, usata dalla web app.

/** Il codice mostrato sull'orologio ha 6 caratteri (vale 10 minuti, lo controlla il server). */
export const LUNGHEZZA_CODICE_OROLOGIO = 6

/** Un orologio collegato, come lo restituisce la funzione del database `miei_orologi`. */
export interface Orologio {
  id: string
  nome: string
  piattaforma: string
  collegato_il: string
  /** `null` finché l'orologio non ha mandato niente. */
  usato_il: string | null
}

/** Quello che l'atleta scrive nel campo: senza spazi, maiuscolo, al massimo 6 caratteri. */
export const pulisciCodiceOrologio = (testo: string): string =>
  testo.replace(/\s/g, '').toUpperCase().slice(0, LUNGHEZZA_CODICE_OROLOGIO)
