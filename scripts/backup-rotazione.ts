/**
 * Usato dal workflow del backup: legge dall'ingresso i nomi dei file nel bucket (uno per riga)
 * e scrive quelli da cancellare. `--nome` scrive invece il nome della copia di adesso.
 */
import { copieDaCancellare, nomeCopia } from '../packages/shared/src/backup.ts'

if (process.argv.includes('--nome')) {
  console.log(nomeCopia(new Date()))
} else {
  let testo = ''
  for await (const pezzo of process.stdin) testo += String(pezzo)
  const nomi = testo
    .split('\n')
    .map((r) => r.trim())
    .filter(Boolean)
  for (const nome of copieDaCancellare(nomi)) console.log(nome)
}
