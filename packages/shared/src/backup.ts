/**
 * Logica del backup settimanale (workflow `.github/workflows/backup.yml`):
 * nome dei file e rotazione delle copie. Niente rete né segreti qui.
 */

/** Quante copie restano nel bucket. */
export const COPIE_DA_TENERE = 8

const PREFISSO = 'arco-'
const ESTENSIONE = '.tar.gpg'
const MODELLO = /^arco-(\d{4})-(\d{2})-(\d{2})T(\d{2})(\d{2})Z\.tar\.gpg$/

/** Nome del file di una copia: ordinabile come testo (dalla più vecchia alla più nuova). */
export function nomeCopia(quando: Date): string {
  const p = (n: number, c = 2) => String(n).padStart(c, '0')
  return (
    `${PREFISSO}${p(quando.getUTCFullYear(), 4)}-${p(quando.getUTCMonth() + 1)}-${p(quando.getUTCDate())}` +
    `T${p(quando.getUTCHours())}${p(quando.getUTCMinutes())}Z${ESTENSIONE}`
  )
}

/**
 * Quali file cancellare: tutte le copie con il nostro nome tranne le ultime `tenere`.
 * I file con altri nomi non si toccano mai.
 */
export function copieDaCancellare(nomi: readonly string[], tenere = COPIE_DA_TENERE): string[] {
  const nostre = nomi.filter((n) => MODELLO.test(n)).sort()
  return nostre.slice(0, Math.max(0, nostre.length - Math.max(1, tenere)))
}
