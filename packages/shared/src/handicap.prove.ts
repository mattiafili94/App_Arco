/**
 * L'handicap delle prove delle gare vere (scheda E, parte 2): da una `ProvaGara` (famiglia, distanza, arco,
 * punteggio) al numero Archery GB. Funzioni pure; le formule sono in `handicap.ts`.
 *
 * Le prove delle gare non dicono che faccia si è usata, quindi si **assume** (Mattia, 7/12/2026: meglio un
 * handicap quasi sempre giusto che niente):
 * - indoor: bersaglio singolo da 40 cm a 18 m e da 60 cm a 25 m, 60 frecce; compound = il 10 vale solo l'anello
 *   interno;
 * - outdoor: 72 frecce; compound sulla faccia da 80 cm ridotta, gli altri archi sulla faccia da 122 cm;
 * - nessun handicap per campagna, 3D, outdoor sotto i 30 m e indoor a distanze diverse da 18 e 25 m.
 */
import type { ProvaGara } from './atleti'
import { handicapDaPunteggio, roundDellaProva, type RoundHandicap } from './handicap'

const FRECCE_INDOOR = 60
const FRECCE_OUTDOOR = 72
/** Sotto questa distanza all'outdoor non c'è un round di riferimento (gare dei più piccoli). */
const DISTANZA_OUTDOOR_MINIMA = 30

type DatiProva = Pick<ProvaGara, 'famiglia' | 'prova' | 'divisione'>

/** Il round per l'handicap di una prova di gara; `null` se non ha handicap. */
export function roundDellaProvaDiGara(p: DatiProva): RoundHandicap | null {
  if (p.famiglia !== 'indoor' && p.famiglia !== 'outdoor') return null
  const distanza = Number(/^(\d+)m$/.exec(p.prova)?.[1])
  if (!Number.isFinite(distanza)) return null
  const compound = p.divisione === 'CO'
  if (p.famiglia === 'indoor') {
    return roundDellaProva({ bersaglio: 'singolo', distanza, frecce: FRECCE_INDOOR, compound })
  }
  if (distanza < DISTANZA_OUTDOOR_MINIMA) return null
  return roundDellaProva({
    bersaglio: compound ? '80' : '122',
    distanza,
    frecce: FRECCE_OUTDOOR,
    compound,
  })
}

/** L'handicap (intero, più basso = meglio) di una prova di gara; `null` se non ne ha. */
export function handicapDellaProva(p: DatiProva & Pick<ProvaGara, 'totale'>): number | null {
  const round = roundDellaProvaDiGara(p)
  return round ? handicapDaPunteggio(p.totale, round) : null
}

export interface ProvaConHandicap {
  prova: ProvaGara
  handicap: number
}

/** Le prove che hanno un handicap, dalla più vecchia alla più recente. */
export function proveConHandicap(prove: readonly ProvaGara[]): ProvaConHandicap[] {
  return prove
    .flatMap((prova) => {
      const handicap = handicapDellaProva(prova)
      return handicap === null ? [] : [{ prova, handicap }]
    })
    .sort(
      (a, b) =>
        a.prova.data.localeCompare(b.prova.data) ||
        a.prova.gara_codice.localeCompare(b.prova.gara_codice),
    )
}

/**
 * Il miglior handicap (il più basso; a parità il primo ottenuto), di tutta la carriera o di un anno. `null`
 * se non ci sono prove con handicap.
 */
export function migliorHandicap(
  prove: readonly ProvaConHandicap[],
  anno?: number,
): ProvaConHandicap | null {
  let migliore: ProvaConHandicap | null = null
  for (const p of prove) {
    if (anno !== undefined && !p.prova.data.startsWith(`${anno}-`)) continue
    if (
      migliore === null ||
      p.handicap < migliore.handicap ||
      (p.handicap === migliore.handicap && p.prova.data < migliore.prova.data)
    ) {
      migliore = p
    }
  }
  return migliore
}
