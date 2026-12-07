/**
 * Le tacche del mirino (piano di dicembre, scheda F): per ogni atleta, per ogni arco (divisione) e disciplina, il
 * valore della tacca a ogni distanza e la posizione del mirino (l'estensione della barra). Funzioni pure.
 *
 * - Valore della tacca: un numero con due decimali (4,25).
 * - Posizione del mirino: un intero da 0 a 12, una per arco e per disciplina.
 * - L'atleta vede solo le distanze del suo arco e della sua classe; in campagna da 5 a 60 m ogni 5 m, e quelle che
 *   non ha scritto si calcolano in linea retta tra le due tacche scritte più vicine (segnate "stimata").
 * - In campagna, con almeno 3 tacche scritte a mano (tra cui 10 e 60 m), "Calcola mirini" riempie le altre distanze con la
 *   curva `tacca(d) = A + B/d + C·d` (segnate "calcolata", salvate): `calcolaMirini`. Le scritte a mano non si toccano.
 */
import { DIVISIONI, distanzaOutdoor, nomeDivisione, type Partecipazione } from './atleti'
import type { Gara } from './gare'
import { eIndoor, type Simulazione } from './segnapunti'

export type DisciplinaMirino = 'indoor' | 'outdoor' | 'campagna'

export const DISCIPLINE_MIRINO: readonly DisciplinaMirino[] = ['indoor', 'outdoor', 'campagna']

export const ETICHETTE_DISCIPLINA_MIRINO: Record<DisciplinaMirino, string> = {
  indoor: 'Indoor',
  outdoor: 'Outdoor',
  campagna: 'Campagna',
}

/** Una tacca com'è salvata sul telefono (tabella `tacche_mirino`). */
export interface TaccaMirino {
  atleta_id: string
  /** I codici di `DIVISIONI`: "OL", "CO", "AN", "AI", "LB". */
  divisione: string
  disciplina: DisciplinaMirino
  /** Metri. */
  distanza: number
  /** Da 0 a 999,99, due decimali. */
  valore: number
  nota: string
  /** "Tolta": sparisce dalle liste ma la riga resta (serve alla sincronizzazione). */
  eliminata: boolean
  /** Calcolata da "Calcola mirini" e non scritta dall'atleta; se la modifica a mano, diventa scritta (`false`). */
  calcolata: boolean
  /** Quando è stata modificata l'ultima volta (ora del telefono, ISO): vince la più recente. */
  modificato_il: string
}

/** La posizione del mirino com'è salvata sul telefono (tabella `posizioni_mirino`). */
export interface PosizioneMirino {
  atleta_id: string
  divisione: string
  disciplina: DisciplinaMirino
  /** Da 0 a 12; `null` = non impostata. */
  posizione: number | null
  modificato_il: string
}

export const POSIZIONE_MIRINO_MASSIMA = 12
/** 0, 1, … 12. */
export const POSIZIONI_MIRINO: readonly number[] = Array.from(
  { length: POSIZIONE_MIRINO_MASSIMA + 1 },
  (_, i) => i,
)

export const VALORE_TACCA_MASSIMO = 999.99
export const LUNGHEZZA_MASSIMA_NOTA_TACCA = 200

export const DISTANZE_INDOOR_MIRINO: readonly number[] = [18, 25]
/** Outdoor con classe o arco non noti: tutte le distanze. */
export const DISTANZE_OUTDOOR_MIRINO: readonly number[] = [30, 40, 50, 60, 70]
export const DISTANZA_CAMPAGNA_MINIMA = 5
export const DISTANZA_CAMPAGNA_MASSIMA = 60
/** In campagna basta una tacca ogni 5 m: in mezzo si stima a occhio. */
export const PASSO_CAMPAGNA = 5
const DISTANZE_CAMPAGNA: readonly number[] = Array.from(
  { length: (DISTANZA_CAMPAGNA_MASSIMA - DISTANZA_CAMPAGNA_MINIMA) / PASSO_CAMPAGNA + 1 },
  (_, i) => DISTANZA_CAMPAGNA_MINIMA + i * PASSO_CAMPAGNA,
)

/**
 * Le distanze che l'atleta vede per un arco e una classe. Outdoor: quella ufficiale (`distanzaOutdoor`, per
 * esempio Senior olimpico → solo 70 m) o, se non è nota, tutte.
 */
export function distanzeDaMostrare(
  disciplina: DisciplinaMirino,
  divisione: string,
  classe: string | null | undefined,
): number[] {
  if (disciplina === 'indoor') return [...DISTANZE_INDOOR_MIRINO]
  if (disciplina === 'campagna') return [...DISTANZE_CAMPAGNA]
  const ufficiale = classe ? distanzaOutdoor(divisione, classe) : null
  return ufficiale === null ? [...DISTANZE_OUTDOOR_MIRINO] : [ufficiale]
}

/** Una distanza della campagna: scritta dall'atleta, calcolata in mezzo a due scritte (`stimata`) o vuota. */
export interface VoceCampagna {
  distanza: number
  valore: number | null
  stimata: boolean
}

const arrotonda = (n: number) => Math.round(n * 100) / 100

/**
 * Le tacche della campagna da 5 a 60 m, ogni 5 m. Quelle scritte restano com'sono; tra due scritte si calcolano quelle
 * mancanti (interpolazione lineare, arrotondata a due decimali) e si segnano "stimata"; prima della più vicina e
 * dopo la più lontana scritta non si stima niente.
 */
export function tacheCampagna(
  scritte: readonly { distanza: number; valore: number }[],
): VoceCampagna[] {
  const ordinate = [...scritte].sort((a, b) => a.distanza - b.distanza)
  return DISTANZE_CAMPAGNA.map((distanza) => {
    const esatta = ordinate.find((t) => t.distanza === distanza)
    if (esatta) return { distanza, valore: esatta.valore, stimata: false }
    const prima = ordinate.filter((t) => t.distanza < distanza).at(-1)
    const dopo = ordinate.find((t) => t.distanza > distanza)
    if (!prima || !dopo) return { distanza, valore: null, stimata: false }
    const quota = (distanza - prima.distanza) / (dopo.distanza - prima.distanza)
    return {
      distanza,
      valore: arrotonda(prima.valore + (dopo.valore - prima.valore) * quota),
      stimata: true,
    }
  })
}

/**
 * Per calcolare i mirini di campagna servono almeno `MINIMO_TACCHE_PER_CALCOLO` tacche scritte a mano, tra cui
 * quelle a questi metri (la curva si stima dentro i mirini veri, non fuori); quelle in mezzo a scelta
 * (Mattia, 7/12/2026: 10, 30, 60 o 10, 25, 40, 60…).
 */
export const DISTANZE_PER_CALCOLARE_MIRINI: readonly number[] = [10, 60]
export const MINIMO_TACCHE_PER_CALCOLO = 3
/** Cosa dice il pulsante finché non si può calcolare. */
export const MESSAGGIO_TACCHE_PER_CALCOLO = 'Scrivi almeno 3 tacche, tra cui quelle a 10 e a 60 m'
/** Una tacca scritta è "fuori curva" se dista dalla curva più del maggiore tra questo scarto minimo… */
export const SCARTO_MINIMO_FUORI_CURVA = 0.05
/** …e questa quota dell'escursione (tacca più alta meno tacca più bassa) delle tacche scritte. */
export const QUOTA_ESCURSIONE_FUORI_CURVA = 0.03

/** I coefficienti della formula `tacca(d) = a + b/d + c·d`. */
export interface CurvaMirino {
  a: number
  b: number
  c: number
}

const sullaCurva = (curva: CurvaMirino, distanza: number) =>
  curva.a + curva.b / distanza + curva.c * distanza

/** Un valore sulla curva a una distanza, arrotondato a due decimali (come le tacche). */
export const valoreSullaCurva = (curva: CurvaMirino, distanza: number): number =>
  arrotonda(sullaCurva(curva, distanza))

/** Si può calcolare? Almeno 3 distanze diverse scritte a mano, tra cui 10 e 60 m. */
export function siPuoCalcolareMirini(scritte: readonly { distanza: number }[]): boolean {
  return (
    DISTANZE_PER_CALCOLARE_MIRINI.every((d) => scritte.some((t) => t.distanza === d)) &&
    new Set(scritte.map((t) => t.distanza)).size >= MINIMO_TACCHE_PER_CALCOLO
  )
}

/**
 * La curva `A + B/d + C·d` (B/d: l'occhio sopra la freccia; C·d: la caduta) che passa meglio per le tacche scritte:
 * minimi quadrati (con tre tacche è esatta). `null` con meno di tre distanze diverse.
 */
export function adattaCurvaMirino(
  scritte: readonly { distanza: number; valore: number }[],
): CurvaMirino | null {
  if (new Set(scritte.map((t) => t.distanza)).size < 3) return null
  // Equazioni normali 3×3: (XᵀX) · [a, b, c] = Xᵀy, con X = [1, 1/d, d] per ogni tacca.
  const m: number[][] = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]
  for (const { distanza: d, valore: y } of scritte) {
    const riga = [1, 1 / d, d]
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) m[i]![j]! += riga[i]! * riga[j]!
      m[i]![3]! += riga[i]! * y
    }
  }
  // Eliminazione di Gauss con il pivot più grande.
  for (let i = 0; i < 3; i++) {
    let pivot = i
    for (let r = i + 1; r < 3; r++) if (Math.abs(m[r]![i]!) > Math.abs(m[pivot]![i]!)) pivot = r
    if (Math.abs(m[pivot]![i]!) < 1e-12) return null
    ;[m[i], m[pivot]] = [m[pivot]!, m[i]!]
    for (let r = i + 1; r < 3; r++) {
      const f = m[r]![i]! / m[i]![i]!
      for (let c = i; c < 4; c++) m[r]![c]! -= f * m[i]![c]!
    }
  }
  const x = [0, 0, 0]
  for (let i = 2; i >= 0; i--) {
    let somma = m[i]![3]!
    for (let c = i + 1; c < 3; c++) somma -= m[i]![c]! * x[c]!
    x[i] = somma / m[i]![i]!
  }
  return x.every(Number.isFinite) ? { a: x[0]!, b: x[1]!, c: x[2]! } : null
}

/** Lo scarto massimo dalla curva che si tollera: il maggiore tra 0,05 e il 3% dell'escursione delle tacche scritte. */
export function sogliaFuoriCurva(valori: readonly number[]): number {
  const escursione = valori.length === 0 ? 0 : Math.max(...valori) - Math.min(...valori)
  return Math.max(SCARTO_MINIMO_FUORI_CURVA, QUOTA_ESCURSIONE_FUORI_CURVA * escursione)
}

/** Una tacca scritta lontana dalla curva: quella che ha scritto e quella che la curva si aspetta. */
export interface TaccaFuoriCurva {
  distanza: number
  valore: number
  atteso: number
}

export interface RisultatoCalcoloMirini {
  /** Le distanze di campagna (5…60) senza tacca scritta, con il valore calcolato. */
  calcolate: { distanza: number; valore: number }[]
  /** Con più di tre tacche scritte: quelle che si discostano dalla curva. Solo da guardare, mai cambiate. */
  fuoriCurva: TaccaFuoriCurva[]
}

/**
 * "Calcola mirini": dalle tacche scritte a mano (almeno 3, tra cui 10 e 60 m) la curva dei minimi quadrati, i valori
 * delle distanze di campagna senza tacca scritta e le tacche scritte fuori curva. `null` se non bastano.
 * Non propone valori che il database non ammette (negativi o sopra 999,99).
 */
export function calcolaMirini(
  scritte: readonly { distanza: number; valore: number }[],
): RisultatoCalcoloMirini | null {
  if (!siPuoCalcolareMirini(scritte)) return null
  const curva = adattaCurvaMirino(scritte)
  if (!curva) return null
  const calcolate = DISTANZE_CAMPAGNA.filter((d) => !scritte.some((t) => t.distanza === d))
    .map((distanza) => ({ distanza, valore: valoreSullaCurva(curva, distanza) }))
    .filter((c) => c.valore >= 0 && c.valore <= VALORE_TACCA_MASSIMO)
  const soglia = sogliaFuoriCurva(scritte.map((t) => t.valore))
  const fuoriCurva =
    scritte.length > MINIMO_TACCHE_PER_CALCOLO
      ? [...scritte]
          .sort((a, b) => a.distanza - b.distanza)
          .filter((t) => Math.abs(t.valore - sullaCurva(curva, t.distanza)) > soglia)
          .map((t) => ({
            distanza: t.distanza,
            valore: t.valore,
            atteso: valoreSullaCurva(curva, t.distanza),
          }))
      : []
  return { calcolate, fuoriCurva }
}

/** "4,25" o "4.25" → 4.25. Da 0 a 999,99 con al massimo due decimali; altrimenti `null`. */
export function leggiValoreTacca(testo: string): number | null {
  const t = testo.trim().replace(',', '.')
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null
  const n = Number(t)
  return n <= VALORE_TACCA_MASSIMO ? n : null
}

/** 4.25 → "4,25"; 3 → "3,00". */
export const formattaValoreTacca = (valore: number): string => valore.toFixed(2).replace('.', ',')

/** Quante stagioni indietro (oltre a quella in corso) contano per "gli archi dell'atleta". */
const STAGIONI_PRECEDENTI = 2

/**
 * Gli archi dell'atleta: quelli dello storico delle ultime stagioni (la in corso e le due prima), il più usato per
 * ultimo per primo. Solo i codici che il database ammette (`DIVISIONI`).
 */
export function archiDallaStoria(
  partecipazioni: readonly Pick<Partecipazione, 'gara_codice' | 'divisione'>[],
  gare: readonly Pick<Gara, 'codice' | 'dal'>[],
  oggi: string,
): string[] {
  const primoAnno = Number(oggi.slice(0, 4)) - STAGIONI_PRECEDENTI
  const dataGara = new Map(gare.map((g) => [g.codice, g.dal]))
  const ultima = new Map<string, string>()
  for (const p of partecipazioni) {
    const dal = dataGara.get(p.gara_codice)
    if (!dal || Number(dal.slice(0, 4)) < primoAnno || !(p.divisione in DIVISIONI)) continue
    if ((ultima.get(p.divisione) ?? '') < dal) ultima.set(p.divisione, dal)
  }
  return [...ultima.entries()].sort((a, b) => (a[1] < b[1] ? 1 : -1)).map(([d]) => d)
}

/** Le tacche da mostrare sotto il titolo di una simulazione. */
export interface TaccaDellaSimulazione {
  divisione: string
  distanza: number
  valore: number
}

/**
 * Le tacche della distanza (o delle due distanze, per il 25+18) di una simulazione. Indoor e outdoor; campagna e
 * 3D non hanno una distanza sola. La simulazione non dice che arco si usa, ma indoor dice se è compound: se
 * c'è lo si usa per scegliere, altrimenti si mostrano le tacche di tutti gli archi che le hanno.
 */
export function tacchePerSimulazione(
  tacche: readonly TaccaMirino[],
  s: Pick<Simulazione, 'formato' | 'distanza'> & { compound?: boolean },
): TaccaDellaSimulazione[] {
  let disciplina: DisciplinaMirino
  let distanze: number[]
  if (s.formato === '18m') [disciplina, distanze] = ['indoor', [18]]
  else if (s.formato === '25m') [disciplina, distanze] = ['indoor', [25]]
  else if (s.formato === '25+18m') [disciplina, distanze] = ['indoor', [25, 18]]
  else if (s.formato === '70m' || s.formato === 'doppio70m') {
    if (s.distanza === null) return []
    ;[disciplina, distanze] = ['outdoor', [s.distanza]]
  } else return []
  const conArco = eIndoor(s.formato) && s.compound !== undefined
  return distanze.flatMap((distanza) =>
    tacche
      .filter(
        (t) =>
          !t.eliminata &&
          t.disciplina === disciplina &&
          t.distanza === distanza &&
          (!conArco || (t.divisione === 'CO') === s.compound),
      )
      .map((t) => ({ divisione: t.divisione, distanza, valore: t.valore })),
  )
}

/**
 * Le tacche sotto il titolo di una simulazione: "70 m: 4,25", o con il nome dell'arco quando ce n'è più di uno
 * ("18 m (Ricurvo): 3,10 · 18 m (Compound): 6,00"). Vuoto se non c'è nessuna tacca.
 */
export function descriviTacche(tacche: readonly TaccaDellaSimulazione[]): string {
  const conArco = new Set(tacche.map((t) => t.divisione)).size > 1
  return tacche
    .map(
      (t) =>
        `${t.distanza} m${conArco ? ` (${nomeDivisione(t.divisione)})` : ''}: ${formattaValoreTacca(t.valore)}`,
    )
    .join(' · ')
}
