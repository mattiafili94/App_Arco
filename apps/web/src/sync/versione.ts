/**
 * Versione minima dell'app (pulizia, PR 5): il server dice qual è la versione più vecchia ancora ammessa
 * (`configurazione.versione_minima`, la restituisce `cambiamenti`). Un'app più vecchia si aggiorna da sola.
 */

/** "1.2.3" → [1, 2, 3]; ciò che non è un numero conta 0 (una versione illeggibile non blocca mai l'app). */
function numeri(versione: string): number[] {
  return versione.split('.').map((p) => {
    const n = Number.parseInt(p, 10)
    return Number.isFinite(n) ? n : 0
  })
}

/** La versione dell'app è più vecchia della minima richiesta dal server? */
export function eObsoleta(versioneApp: string, minima: string | null | undefined): boolean {
  if (!minima) return false
  const a = numeri(versioneApp)
  const m = numeri(minima)
  for (let i = 0; i < Math.max(a.length, m.length); i++) {
    const x = a[i] ?? 0
    const y = m[i] ?? 0
    if (x !== y) return x < y
  }
  return false
}
