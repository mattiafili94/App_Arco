import type { ValoreFreccia } from '@arco/shared'
import styles from './Simulazione.module.css'

/** Il colore della zona del bersaglio in cui cade il valore (la X e il 10 sono oro, come il bersaglio). */
const ZONA: Record<ValoreFreccia, string> = {
  X: 'oro',
  '11': 'oro',
  '10': 'oro',
  '9': 'oro',
  '8': 'rosso',
  '7': 'rosso',
  '6': 'blu',
  '5': 'blu',
  '4': 'nero',
  '3': 'nero',
  '2': 'bianco',
  '1': 'bianco',
  M: 'mancata',
}

/** La zona di un valore: oro, rosso, blu, nero, bianco o mancata. */
export const classeZona = (v: ValoreFreccia) => styles[ZONA[v]!]!
