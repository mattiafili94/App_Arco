/**
 * Genera packages/shared/generati/formati-orologio.json, le regole del segnapunti per gli orologi.
 *
 *   npm run formati:orologio          → scrive il file
 *   npm run formati:orologio:check    → controlla che il file sia aggiornato (dentro `npm run check`)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { jsonFormatiOrologio } from '../packages/shared/src/formati-orologio.ts'

const cartella = fileURLToPath(new URL('../packages/shared/generati/', import.meta.url))
const destinazione = cartella + 'formati-orologio.json'
const json = jsonFormatiOrologio()

if (process.argv.includes('--check')) {
  let attuale = ''
  try {
    attuale = readFileSync(destinazione, 'utf8')
  } catch {
    // il file non esiste ancora
  }
  if (attuale.replace(/\r\n/g, '\n') !== json) {
    console.error('formati-orologio.json non è aggiornato. Esegui: npm run formati:orologio')
    process.exit(1)
  }
  console.log('formati-orologio.json aggiornato.')
} else {
  mkdirSync(cartella, { recursive: true })
  writeFileSync(destinazione, json)
  console.log('Scritto packages/shared/generati/formati-orologio.json.')
}
