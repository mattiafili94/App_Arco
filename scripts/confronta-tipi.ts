/**
 * Controllo della CI: i tipi salvati in `packages/shared/src/database.ts` (generati dal progetto vero con
 * `npm run tipi:db`) dicono le stesse cose di quelli generati dalle migrazioni sul Supabase di prova?
 *   node scripts/confronta-tipi.ts <tipi-di-prova.ts> packages/shared/src/database.ts
 * I due generatori scrivono in forma diversa (spazi, virgolette, a capo) e quello di prova aggiunge
 * `ComputedFields: never` e una versione di PostgREST diversa: si confronta solo il contenuto.
 */
import { readFileSync } from 'node:fs'
import { format } from 'prettier'

/**
 * Il contenuto dei tipi senza la forma: prima si riformattano allo stesso modo (prettier), poi si tolgono le righe
 * che cambiano tra i due generatori e spazi, virgolette, virgole, parentesi tonde e punti e virgola.
 */
export async function contenutoTipi(testo: string): Promise<string> {
  const formattato = await format(testo, { parser: 'typescript', quoteProps: 'consistent' })
  return formattato
    .split('\n')
    .filter((riga) => !/ComputedFields|PostgrestVersion/.test(riga))
    .join('')
    .replace(/["',;\s()]/g, '')
}

const [prova, salvati] = process.argv.slice(2)
if (!prova || !salvati) {
  console.error('Uso: node scripts/confronta-tipi.ts <tipi-di-prova.ts> <tipi-salvati.ts>')
  process.exit(2)
}
const a = await contenutoTipi(readFileSync(prova, 'utf8'))
const b = await contenutoTipi(readFileSync(salvati, 'utf8'))
if (a === b) {
  console.log('Tipi del database aggiornati.')
} else {
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  console.error(
    'I tipi del database non sono aggiornati: eseguire `npm run tipi:db` e salvare il file.',
  )
  console.error(
    `Prima differenza:\n  prova:   …${a.slice(Math.max(0, i - 80), i + 80)}\n  salvati: …${b.slice(Math.max(0, i - 80), i + 80)}`,
  )
  process.exit(1)
}
