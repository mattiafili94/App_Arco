/**
 * Analisi della rosata (scheda D del piano di dicembre): dove arrivano in media le frecce e quanto sono
 * raggruppate. Funzioni pure sulle posizioni salvate quando si segna toccando il bersaglio
 * (`Simulazione.posizioni`: normalizzate, 1 = bordo esterno della faccia; x verso destra, y verso il basso).
 *
 * - **Centro della rosata**: la media delle posizioni, in cm (e a parole: "3 cm in alto e 2 a destra").
 * - **Larghezza**: la distanza media delle frecce dal centro della rosata, in cm.
 * - Solo con almeno `MINIMO_FRECCE_ROSATA` frecce con la posizione; per prova (25+18 e doppio 70 m hanno due).
 */
import { anelli, type Posizione } from './bersaglio'
import { diametroFaccia } from './formati'
import {
  eBersaglioConAnelli,
  ETICHETTE_BERSAGLIO,
  proveDelFormato,
  type BersaglioConAnelli,
  type Simulazione,
} from './segnapunti'

/** Sotto questo numero di frecce con la posizione la rosata non ha senso e non si mostra. */
export const MINIMO_FRECCE_ROSATA = 6

/** Quanti anelli ha la faccia (la X è dentro il 10: non conta). */
const numeroAnelli = (bersaglio: BersaglioConAnelli): number =>
  anelli(bersaglio).filter((a) => a.valore !== 'X').length

/**
 * Il diametro, in cm, della faccia che dà punti a una distanza (regole World Archery): quello della faccia intera
 * (`diametroFaccia`, la stessa misura dell'handicap) per la parte di anelli che si vede, su 10:
 * - singolo: 40 cm a 18 m, 60 cm a 25 m;
 * - trispot: solo i 5 anelli interni (10…6) = 20 cm a 18 m, 30 cm a 25 m;
 * - 122 cm: tutti gli anelli;
 * - 80 cm ridotto: 6 anelli (10…5) = 48 cm.
 * Una distanza indoor non prevista vale come i 18 m.
 */
export function facciaCm(bersaglio: BersaglioConAnelli, distanza: number | null): number {
  const intera = diametroFaccia(bersaglio, distanza ?? 18) ?? diametroFaccia(bersaglio, 18)!
  return (intera * numeroAnelli(bersaglio)) / 10
}

/** Da una misura normalizzata (1 = bordo della faccia) ai centimetri. */
export const normalizzatoInCm = (
  bersaglio: BersaglioConAnelli,
  distanza: number | null,
  valore: number,
): number => (valore * facciaCm(bersaglio, distanza)) / 2

/** La larghezza di un anello, normalizzata (tutti gli anelli sono larghi uguali). */
const larghezzaAnello = (bersaglio: BersaglioConAnelli): number => 1 / numeroAnelli(bersaglio)

/** Un numero con un decimale (o intero se tondo), con la virgola: "3,4". */
export const cmConVirgola = (cm: number): string =>
  String(Math.round(cm * 10) / 10).replace('.', ',')

export interface Rosata {
  /** Quante frecce con la posizione. */
  frecce: number
  /** Il centro della rosata (media delle posizioni), normalizzato. */
  centro: Posizione
  /** Lo stesso centro in cm dal centro del bersaglio: x verso destra, y verso il basso. */
  centroCm: Posizione
  /** Quanto dista il centro della rosata dal centro del bersaglio, in cm. */
  distanzaCm: number
  /** La distanza media delle frecce dal centro della rosata, in cm. */
  larghezzaCm: number
  /** "In media 3 cm in alto e 2 a destra", oppure "In media al centro". */
  frase: string
}

/** A parole dove sta il centro della rosata: "al centro" se è entro mezzo anello dal centro del bersaglio. */
export function fraseCentro(
  bersaglio: BersaglioConAnelli,
  distanza: number | null,
  centro: Posizione,
): string {
  const entro = Math.hypot(centro[0], centro[1]) <= larghezzaAnello(bersaglio) / 2
  if (entro) return 'In media al centro'
  const x = Math.round(normalizzatoInCm(bersaglio, distanza, Math.abs(centro[0])))
  const y = Math.round(normalizzatoInCm(bersaglio, distanza, Math.abs(centro[1])))
  const parti = [
    y > 0 ? `${y} cm ${centro[1] < 0 ? 'in alto' : 'in basso'}` : null,
    x > 0 ? `${x} cm ${centro[0] < 0 ? 'a sinistra' : 'a destra'}` : null,
  ].filter((p): p is string => p !== null)
  // "3 cm in alto e 2 a destra": l'unità si scrive solo la prima volta.
  return `In media ${parti.length === 2 ? `${parti[0]} e ${parti[1]!.replace(' cm', '')}` : parti[0]}`
}

/** Il centro e la larghezza di un insieme di frecce; `null` con meno di `MINIMO_FRECCE_ROSATA` posizioni. */
export function analisiRosata(
  bersaglio: BersaglioConAnelli,
  distanza: number | null,
  posizioni: readonly (Posizione | null)[],
): Rosata | null {
  const punti = posizioni.filter((p): p is Posizione => p !== null)
  if (punti.length < MINIMO_FRECCE_ROSATA) return null
  const n = punti.length
  const centro: Posizione = [
    punti.reduce((t, p) => t + p[0], 0) / n,
    punti.reduce((t, p) => t + p[1], 0) / n,
  ]
  const larghezza =
    punti.reduce((t, p) => t + Math.hypot(p[0] - centro[0], p[1] - centro[1]), 0) / n
  return {
    frecce: n,
    centro,
    centroCm: [
      normalizzatoInCm(bersaglio, distanza, centro[0]),
      normalizzatoInCm(bersaglio, distanza, centro[1]),
    ],
    distanzaCm: normalizzatoInCm(bersaglio, distanza, Math.hypot(centro[0], centro[1])),
    larghezzaCm: normalizzatoInCm(bersaglio, distanza, larghezza),
    frase: fraseCentro(bersaglio, distanza, centro),
  }
}

/** La rosata di una prova di una simulazione. */
export interface RosataProva {
  /** Indice della prova (0 = la prima). */
  prova: number
  distanza: number | null
  /** Le posizioni della prova (solo quelle segnate toccando il bersaglio). */
  posizioni: Posizione[]
  /** `null` con meno di 6 frecce con la posizione. */
  rosata: Rosata | null
}

/** Le rosate di una simulazione, una per prova. Vuoto se il bersaglio non si tocca (campagna e 3D). */
export function rosateDiSimulazione(
  s: Pick<Simulazione, 'formato' | 'distanza' | 'bersaglio' | 'posizioni'>,
): RosataProva[] {
  if (!eBersaglioConAnelli(s.bersaglio)) return []
  const bersaglio = s.bersaglio
  let da = 0
  return proveDelFormato(s.formato, s.distanza).map((prova, i) => {
    const posizioni = (s.posizioni ?? [])
      .slice(da, da + prova.frecceTotali)
      .filter((p): p is Posizione => p !== null)
    da += prova.frecceTotali
    return {
      prova: i,
      distanza: prova.distanza,
      posizioni,
      rosata: analisiRosata(bersaglio, prova.distanza, posizioni),
    }
  })
}

/** Una rosata di una simulazione (una riga del grafico). */
export interface RigaRosata {
  /** Identifica la riga: simulazione e prova. */
  id: string
  simulazioneId: string
  giorno: string
  prova: number
  rosata: Rosata
  posizioni: Posizione[]
}

/** Le rosate nel tempo di uno stesso tipo di prova (stesso bersaglio, stessa distanza, compound o no). */
export interface GruppoRosata {
  /** "singolo|18". */
  chiave: string
  bersaglio: BersaglioConAnelli
  distanza: number | null
  /** "18 m · Bersaglio singolo". */
  nome: string
  /** Dalla più vecchia alla più recente. */
  righe: RigaRosata[]
  /** Tutte le frecce delle righe, insieme. */
  posizioni: Posizione[]
  /** La rosata di tutte le frecce insieme. */
  insieme: Rosata
}

/**
 * Le rosate delle simulazioni fatte tra `da` e `a` (giorni "AAAA-MM-GG", estremi compresi; `null` = senza
 * limite), raggruppate per tipo di prova: stesso bersaglio e stessa distanza. Il bersaglio da 122 cm a 70 m e a
 * 50 m sono due gruppi, perché la larghezza non si confronta. Solo le prove con almeno 6 frecce con la posizione.
 */
export function rosateNelTempo(
  simulazioni: readonly Simulazione[],
  da: string | null = null,
  a: string | null = null,
): GruppoRosata[] {
  const ordinate = simulazioni
    .filter((s) => !s.eliminata && (da === null || s.giorno >= da) && (a === null || s.giorno <= a))
    .sort((x, y) => x.giorno.localeCompare(y.giorno) || x.creata_il.localeCompare(y.creata_il))
  const gruppi = new Map<string, Omit<GruppoRosata, 'insieme'>>()
  for (const s of ordinate) {
    if (!eBersaglioConAnelli(s.bersaglio)) continue
    for (const r of rosateDiSimulazione(s)) {
      if (r.rosata === null) continue
      const compound = s.compound === true
      const chiave = `${s.bersaglio}|${r.distanza ?? ''}${compound ? '|compound' : ''}`
      const gruppo = gruppi.get(chiave) ?? {
        chiave,
        bersaglio: s.bersaglio,
        distanza: r.distanza,
        nome: `${r.distanza === null ? '' : `${r.distanza} m · `}${ETICHETTE_BERSAGLIO[s.bersaglio]}${compound ? ' · Compound' : ''}`,
        righe: [],
        posizioni: [],
      }
      gruppo.righe.push({
        id: `${s.id}-${r.prova}`,
        simulazioneId: s.id,
        giorno: s.giorno,
        prova: r.prova,
        rosata: r.rosata,
        posizioni: r.posizioni,
      })
      gruppo.posizioni.push(...r.posizioni)
      gruppi.set(chiave, gruppo)
    }
  }
  return [...gruppi.values()]
    .map((g) => ({ ...g, insieme: analisiRosata(g.bersaglio, g.distanza, g.posizioni)! }))
    .sort((x, y) => x.nome.localeCompare(y.nome))
}
