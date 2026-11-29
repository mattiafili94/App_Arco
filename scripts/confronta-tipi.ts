/**
 * Controllo della CI: i tipi salvati in `packages/shared/src/database.ts` (generati dal progetto vero con
 * `npm run tipi:db`) sono aggiornati rispetto alle migrazioni? Si confrontano con quelli generati dal Supabase di
 * prova della CI:
 *   node scripts/confronta-tipi.ts <tipi-di-prova.ts> packages/shared/src/database.ts
 * I due generatori hanno versioni diverse e scrivono alcuni tipi in modo diverso (es. `NonNullable<Json>` o `Json`):
 * per questo si confronta solo l'elenco di tabelle, viste, colonne e funzioni dello schema `public`, che è quello
 * che serve al controllo dei tipi dell'app (`packages/shared/src/controllo-database.ts`).
 */
import { readFileSync } from 'node:fs'
import { format } from 'prettier'

/**
 * L'elenco ordinato di "tabella.colonna", "vista.colonna" e "funzione:nome" dello schema `public`. Prima si
 * riformatta il testo con prettier, così i due generatori hanno la stessa indentazione: schema a 2 spazi, gruppi
 * (Tables, Views, Functions) a 4, nomi a 6, `Row` a 8, colonne a 10.
 */
export async function elencoSchema(testo: string): Promise<string[]> {
  const righe = (await format(testo, { parser: 'typescript' })).split('\n')
  const elenco: string[] = []
  let dentroPublic = false
  let gruppo = ''
  let nome = ''
  let dentroRow = false
  for (const riga of righe) {
    if (/^ {2}public: \{$/.test(riga)) dentroPublic = true
    else if (dentroPublic && /^ {2}\}/.test(riga)) dentroPublic = false
    if (!dentroPublic) continue
    const g = /^ {4}(\w+): \{/.exec(riga)
    if (g) gruppo = g[1]!
    const n = /^ {6}"?(\w+)"?: /.exec(riga)
    if (n) {
      nome = n[1]!
      if (gruppo === 'Functions') elenco.push(`funzione:${nome}`)
    }
    if (/^ {8}Row: \{/.test(riga)) dentroRow = true
    else if (dentroRow && /^ {8}\}/.test(riga)) dentroRow = false
    const c = /^ {10}"?(\w+)"?\??: /.exec(riga)
    if (dentroRow && c && (gruppo === 'Tables' || gruppo === 'Views'))
      elenco.push(`${nome}.${c[1]}`)
  }
  return [...new Set(elenco)].sort()
}

const [prova, salvati] = process.argv.slice(2)
if (!prova || !salvati) {
  console.error('Uso: node scripts/confronta-tipi.ts <tipi-di-prova.ts> <tipi-salvati.ts>')
  process.exit(2)
}
const atteso = await elencoSchema(readFileSync(prova, 'utf8'))
const salvato = await elencoSchema(readFileSync(salvati, 'utf8'))
if (atteso.length === 0) {
  console.error(
    'Nei tipi di prova non ho trovato lo schema public: il formato del generatore è cambiato?',
  )
  process.exit(1)
}
const mancano = atteso.filter((x) => !salvato.includes(x))
const inPiu = salvato.filter((x) => !atteso.includes(x))
if (mancano.length === 0 && inPiu.length === 0) {
  console.log(`Tipi del database aggiornati (${atteso.length} tra colonne e funzioni).`)
} else {
  console.error(
    'I tipi del database non sono aggiornati: eseguire `npm run tipi:db` e salvare il file.',
  )
  if (mancano.length) console.error(`Mancano nei tipi salvati: ${mancano.join(', ')}`)
  if (inPiu.length) console.error(`Non ci sono più nel database: ${inPiu.join(', ')}`)
  process.exit(1)
}
