/**
 * L'handicap Archery GB (schema 2023 di Jack Atkinson): un numero solo per il livello dell'atleta, che si
 * confronta tra 18 m, 25 m, outdoor, simulazioni e gare. **Più basso = meglio** (0 è un livello da nazionale).
 * Funzioni pure.
 *
 * Le formule sono quelle della libreria Python `archeryutils` (licenza MIT, © 2022 Jack Atkinson,
 * https://github.com/jatkinson1000/archeryutils; testo completo della licenza in `THIRD_PARTY_NOTICES.md` alla
 * radice della repo), portate in TypeScript senza cambiare i numeri:
 * - dispersione angolare σt(h, d) = 5·10⁻⁴ · 1,035^(h + 6) · e^(0,00365·d) (radianti), σr = d · σt (metri);
 * - punteggio medio di una freccia: punteggio massimo − Σ salto dell'anello · e^(−((r freccia + r anello) / σr)²),
 *   con diametro della freccia 9,3 mm all'indoor e 5,5 mm all'outdoor;
 * - punteggio atteso del round: somma delle frecce, **arrotondata per eccesso** come fa Archery GB;
 * - handicap dal punteggio: il numero intero più alto con cui il punteggio atteso arriva almeno al punteggio fatto
 *   (come le tabelle ufficiali). I test confrontano i numeri con le tabelle di `archeryutils`.
 *
 * Formati coperti: indoor 18 e 25 m (singolo, trispot, compound con il 10 interno) e outdoor a qualsiasi
 * distanza (122 cm e 80 cm ridotto, la X vale 10). Campagna e 3D no: il perché è in `formati.ts` (`handicap`).
 */
import { BERSAGLI, type FacciaHandicap, type SistemaPunteggio } from './formati.ts'
import {
  proveDelFormato,
  type Bersaglio,
  type DistanzaOutdoor,
  type FormatoSimulazione,
} from './segnapunti.ts'

/** Un tratto di round: tante frecce alla stessa distanza sulla stessa faccia (un "pass" di `archeryutils`). */
export interface TrattoRound {
  frecce: number
  /** In metri. */
  distanza: number
  diametroCm: number
  sistema: SistemaPunteggio
  /** All'indoor le frecce sono più grosse (9,3 mm invece di 5,5 mm). */
  indoor: boolean
}

/** Un round per l'handicap: uno o più tratti (il punteggio è la somma). */
export type RoundHandicap = readonly TrattoRound[]

// I parametri dello schema AGB 2023 (archeryutils, handicap_scheme_agb.py).
const DATUM = 6
const PASSO = 3.5
const ANGOLO_0 = 5e-4
const K_DISTANZA = 0.00365
const FRECCIA_INDOOR_M = 9.3e-3
const FRECCIA_OUTDOOR_M = 5.5e-3
/** I limiti della scala in cui si cerca l'handicap (come `archeryutils`). */
const HANDICAP_MINIMO = -75
const HANDICAP_MASSIMO = 300

/** La dispersione angolare delle frecce (in radianti) per un handicap a una distanza in metri. */
export const dispersioneAngolare = (handicap: number, distanza: number): number =>
  ANGOLO_0 * (1 + PASSO / 100) ** (handicap + DATUM) * Math.exp(K_DISTANZA * distanza)

/** Come `round(x, 6)` di Python: toglie la polvere dei calcoli con i decimali. */
const arrotonda6 = (x: number) => Math.round(x * 1e6) / 1e6

/** Gli anelli di una faccia: [diametro in metri, punti], dal più piccolo (come `gen_face_spec`). */
function anelliFaccia(sistema: SistemaPunteggio, diametroM: number): [number, number][] {
  // Quanti anelli esterni mancano: il trispot ha solo 10…6, l'80 cm ridotto solo 10…5.
  const mancanti = sistema === '10_zone_6_ring' ? 4 : sistema.startsWith('10_zone_5_ring') ? 5 : 0
  const anelli: [number, number][] = []
  const compound = sistema.endsWith('_compound')
  // Compound: il 10 è solo l'anello interno (metà del diametro del 10 normale).
  if (compound) anelli.push([arrotonda6(diametroM / 20), 10])
  for (let n = compound ? 2 : 1; n < 11 - mancanti; n++) {
    anelli.push([arrotonda6((n * diametroM) / 10), 11 - n])
  }
  return anelli
}

/** Il punteggio medio di una freccia di un tratto, per un handicap (decimale). */
export function punteggioMedioFreccia(handicap: number, tratto: TrattoRound): number {
  const raggioFreccia = (tratto.indoor ? FRECCIA_INDOOR_M : FRECCIA_OUTDOOR_M) / 2
  const sigma = tratto.distanza * dispersioneAngolare(handicap, tratto.distanza)
  const anelli = anelliFaccia(tratto.sistema, tratto.diametroCm * 0.01)
  let persi = 0
  anelli.forEach(([diametro, punti], i) => {
    const salto = punti - (anelli[i + 1]?.[1] ?? 0)
    persi += salto * Math.exp(-(((raggioFreccia + diametro / 2) / sigma) ** 2))
  })
  return anelli[0]![1] - persi
}

/** Il punteggio atteso di un round per un handicap: arrotondato per eccesso (AGB) o, a richiesta, decimale. */
export function punteggioAtteso(
  handicap: number,
  round: RoundHandicap,
  arrotondato = true,
): number {
  const totale = round.reduce((s, t) => s + t.frecce * punteggioMedioFreccia(handicap, t), 0)
  return arrotondato ? Math.ceil(totale) : totale
}

/** Il punteggio massimo del round (tutti 10). */
export const punteggioMassimo = (round: RoundHandicap): number =>
  round.reduce((s, t) => s + t.frecce * 10, 0)

/**
 * L'handicap del punteggio massimo: si scende a passi di 1 e poi di 0,01 finché il punteggio atteso non
 * arrotonda più al massimo (come `_get_max_score_handicap` di `archeryutils`), poi si arrotonda per difetto.
 */
function handicapDelMassimo(round: RoundHandicap): number {
  const soglia = punteggioMassimo(round) - 1
  let h = HANDICAP_MINIMO
  let passo = 1
  while (punteggioAtteso(h, round, false) > soglia) h += passo
  h -= 1.01 * passo
  passo /= 100
  while (punteggioAtteso(h, round, false) > soglia) h += passo
  h -= passo
  return Math.floor(h) + 0
}

/**
 * L'handicap (intero) di un punteggio su un round, come nelle tabelle Archery GB. `null` se il punteggio è zero,
 * negativo o più alto del massimo (non ha un handicap).
 */
export function handicapDaPunteggio(punteggio: number, round: RoundHandicap): number | null {
  const massimo = punteggioMassimo(round)
  if (round.length === 0 || punteggio <= 0 || punteggio > massimo) return null
  if (punteggio === massimo) return handicapDelMassimo(round)
  // L'handicap decimale con cui il punteggio atteso (non arrotondato) è esattamente il punteggio fatto.
  // Il punteggio atteso scende quando l'handicap sale: si dimezza l'intervallo finché non è minuscolo.
  let basso = HANDICAP_MINIMO
  let alto = HANDICAP_MASSIMO
  for (let i = 0; i < 100 && alto - basso > 1e-10; i++) {
    const medio = (basso + alto) / 2
    if (punteggioAtteso(medio, round, false) > punteggio) basso = medio
    else alto = medio
  }
  // Poi l'intero più alto che dà ancora almeno quel punteggio (come `handicap_from_score` con `int_prec`).
  // `+ 0` toglie il "-0" che `Math.ceil` dà tra -1 e 0.
  let h = Math.ceil((basso + alto) / 2) + 0
  while (h < HANDICAP_MASSIMO && punteggioAtteso(h + 1, round) >= punteggio) h++
  return h
}

/** Il diametro della faccia a una distanza (indoor: 40 cm a 18 m, 60 cm a 25 m). `null` se non è previsto. */
function diametroFaccia(faccia: FacciaHandicap, distanza: number): number | null {
  if (typeof faccia.diametroCm === 'number') return faccia.diametroCm
  return faccia.diametroCm[distanza] ?? null
}

/** Una prova di un formato vista dall'handicap. */
export interface FormaProvaHandicap {
  bersaglio: Bersaglio
  /** In metri. */
  distanza: number | null
  frecce: number
  /** Arco compound: all'indoor il 10 vale solo l'anello interno. */
  compound?: boolean
}

/**
 * Il round per l'handicap di una prova (una distanza, un bersaglio). `null` se non ha handicap: campagna, 3D,
 * o una distanza indoor diversa da 18 e 25 m.
 */
export function roundDellaProva(p: FormaProvaHandicap): RoundHandicap | null {
  const faccia = BERSAGLI[p.bersaglio].handicap
  if (faccia === null || p.distanza === null || p.frecce <= 0) return null
  const diametroCm = diametroFaccia(faccia, p.distanza)
  if (diametroCm === null) return null
  return [
    {
      frecce: p.frecce,
      distanza: p.distanza,
      diametroCm,
      sistema: p.compound ? faccia.sistemaCompound : faccia.sistema,
      indoor: faccia.indoor,
    },
  ]
}

/** Una simulazione (o una gara con lo stesso formato) vista dall'handicap. */
export interface FormaSimulazioneHandicap {
  formato: FormatoSimulazione
  /** Solo outdoor (senza: 70 m, come nel segnapunti). */
  distanza: DistanzaOutdoor | null
  bersaglio: Bersaglio
  compound?: boolean
}

/**
 * I round per l'handicap di ogni prova del formato (il 25+18 e il doppio ne hanno due: i record sono per prova).
 * `null` se il formato non ha handicap (campagna e 3D).
 */
export function roundDelleProve(s: FormaSimulazioneHandicap): RoundHandicap[] | null {
  const rounds = proveDelFormato(s.formato, s.distanza).map((p) =>
    roundDellaProva({
      bersaglio: s.bersaglio,
      distanza: p.distanza,
      frecce: p.frecceTotali,
      ...(s.compound === undefined ? {} : { compound: s.compound }),
    }),
  )
  return rounds.every((r): r is RoundHandicap => r !== null) ? rounds : null
}

/** Il round per l'handicap di tutto il formato (le prove una dopo l'altra). `null` per campagna e 3D. */
export function roundDelFormato(s: FormaSimulazioneHandicap): RoundHandicap | null {
  return roundDelleProve(s)?.flat() ?? null
}
