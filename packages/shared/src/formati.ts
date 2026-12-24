/**
 * I formati di gara come dati (scheda E del piano di dicembre): un modello unico da cui derivano il segnapunti
 * (`segnapunti.ts`), l'handicap (`handicap.ts`) e le regole per gli orologi (`formati-orologio.ts`).
 *
 * formato → prove (distanza, numero di volée, frecce per volée) + bersagli ammessi + conteggi in fondo
 * bersaglio → valori del tastierino + faccia per l'handicap
 *
 * Qui ci sono solo dati: le regole del segnapunti (Mattia, 11/11/2026 e 15/11/2026) sono spiegate in cima a
 * `segnapunti.ts`. Le importazioni hanno `.ts` perché questo file lo esegue anche Node (`npm run formati:orologio`).
 */
import type { Bersaglio, FormatoSimulazione, ValoreFreccia } from './segnapunti.ts'

/** Indoor (18 e 25 m), outdoor (distanza a scelta), campagna (Hunter & Field) e 3D. */
export type TipoFormato = 'indoor' | 'outdoor' | 'campagna' | '3d'

/** Una prova del formato: una serie di volée (o piazzole) alla stessa distanza. */
export interface DefinizioneProva {
  /** In metri; `'scelta'` = la distanza dell'outdoor scelta all'inizio; `null` = campagna e 3D. */
  distanza: number | 'scelta' | null
  /** Quante volée (o piazzole) ha la prova. I parziali sono sempre due metà uguali. */
  volee: number
  frecceVolee: number
}

/** Un conteggio in fondo al punteggio: l'etichetta ("10+X") e i valori che conta. */
export interface DefinizioneConteggio {
  etichetta: string
  valori: readonly ValoreFreccia[]
}

export interface DefinizioneFormato {
  etichetta: string
  tipo: TipoFormato
  /** I bersagli tra cui scegliere, il primo è quello proposto. */
  bersagli: readonly Bersaglio[]
  /** Le prove, nell'ordine in cui si tirano (il 25+18 fa prima i 25 m). */
  prove: readonly DefinizioneProva[]
  /** I due conteggi in fondo, come nei PDF Fitarco. */
  conteggi: readonly [DefinizioneConteggio, DefinizioneConteggio]
}

/**
 * Come si contano i punti di una faccia nel calcolo dell'handicap: i nomi sono quelli di `archeryutils`
 * (vedi `handicap.ts`). "5_ring" = trispot (solo 10…6), "6_ring" = 80 cm ridotto (solo 10…5), "compound" = il 10
 * è solo l'anello interno.
 */
export type SistemaPunteggio =
  '10_zone' | '10_zone_compound' | '10_zone_5_ring' | '10_zone_5_ring_compound' | '10_zone_6_ring'

/** La faccia del bersaglio vista dall'handicap. */
export interface FacciaHandicap {
  sistema: SistemaPunteggio
  /** Il sistema con l'arco compound all'indoor (il 10 vale solo l'anello interno). */
  sistemaCompound: SistemaPunteggio
  /** Diametro in cm: uno solo (outdoor) o per distanza (indoor: 40 cm a 18 m, 60 cm a 25 m). */
  diametroCm: number | Readonly<Record<number, number>>
  /** All'indoor le frecce sono più grosse: conta nel calcolo. */
  indoor: boolean
}

export interface DefinizioneBersaglio {
  etichetta: string
  /** I valori che si possono segnare, nell'ordine del tastierino. */
  valori: readonly ValoreFreccia[]
  /**
   * La faccia per l'handicap; `null` = niente handicap. **Campagna e 3D: no** (scheda E, 7/12/2026): il 3D non
   * ha formule; per la campagna `archeryutils` usa distanze medie per le piazzole a distanza sconosciuta, ha dati
   * non coerenti tra 12 e 24 piazzole (picchetto rosso, faccia da 40 cm: 20 m o 25 m) e serve il colore del
   * picchetto, che le simulazioni non salvano.
   */
  handicap: FacciaHandicap | null
}

const DIAMETRI_INDOOR = { 18: 40, 25: 60 }

export const BERSAGLI: Readonly<Record<Bersaglio, DefinizioneBersaglio>> = {
  singolo: {
    etichetta: 'Bersaglio singolo',
    valori: ['10', '9', '8', '7', '6', '5', '4', '3', '2', '1', 'M'],
    handicap: {
      sistema: '10_zone',
      sistemaCompound: '10_zone_compound',
      diametroCm: DIAMETRI_INDOOR,
      indoor: true,
    },
  },
  trispot: {
    etichetta: 'Trispot',
    valori: ['10', '9', '8', '7', '6', 'M'],
    handicap: {
      sistema: '10_zone_5_ring',
      sistemaCompound: '10_zone_5_ring_compound',
      diametroCm: DIAMETRI_INDOOR,
      indoor: true,
    },
  },
  '122': {
    etichetta: '122 cm',
    valori: ['X', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1', 'M'],
    // All'outdoor la X vale 10 per tutti: il compound non cambia niente.
    handicap: { sistema: '10_zone', sistemaCompound: '10_zone', diametroCm: 122, indoor: false },
  },
  '80': {
    etichetta: '80 cm ridotto',
    valori: ['X', '10', '9', '8', '7', '6', '5', 'M'],
    handicap: {
      sistema: '10_zone_6_ring',
      sistemaCompound: '10_zone_6_ring',
      diametroCm: 80,
      indoor: false,
    },
  },
  campagna: {
    etichetta: 'Bersagli da campagna',
    valori: ['6', '5', '4', '3', '2', '1', 'M'],
    handicap: null,
  },
  '3d': { etichetta: 'Sagome 3D', valori: ['11', '10', '8', '5', 'M'], handicap: null },
}

/**
 * Il diametro in cm della faccia intera (tutti e 10 gli anelli) a una distanza: all'indoor 40 cm a 18 m e 60 cm a
 * 25 m. `null` se non è previsto. Lo usano l'handicap e la rosata.
 */
export function diametroFaccia(bersaglio: Bersaglio, distanza: number): number | null {
  const diametro = BERSAGLI[bersaglio].handicap?.diametroCm
  return (typeof diametro === 'object' ? diametro[distanza] : diametro) ?? null
}

// Indoor: 20 volée da 3 = 60 frecce. Outdoor: 12 volée da 6 = 72 frecce.
// Campagna e 3D: 3 frecce a piazzola; 12+12 e 3D = 24 piazzole, 24+24 = 48 piazzole (non si divide).
const INDOOR = { volee: 20, frecceVolee: 3 }
const OUTDOOR = { distanza: 'scelta', volee: 12, frecceVolee: 6 } as const
const PIAZZOLE_24 = { distanza: null, volee: 24, frecceVolee: 3 }

const CONTEGGI_INDOOR = [
  { etichetta: '10', valori: ['10'] },
  { etichetta: '9', valori: ['9'] },
] as const satisfies DefinizioneFormato['conteggi']
const CONTEGGI_OUTDOOR = [
  { etichetta: '10+X', valori: ['10', 'X'] },
  { etichetta: 'X', valori: ['X'] },
] as const satisfies DefinizioneFormato['conteggi']
const CONTEGGI_CAMPAGNA = [
  { etichetta: '6', valori: ['6'] },
  { etichetta: '5', valori: ['5'] },
] as const satisfies DefinizioneFormato['conteggi']

const INDOOR_BERSAGLI = ['singolo', 'trispot'] as const
const OUTDOOR_BERSAGLI = ['122', '80'] as const

/** Tutti i formati ufficiali, nell'ordine in cui si propongono. */
export const FORMATI_GARA: Readonly<Record<FormatoSimulazione, DefinizioneFormato>> = {
  '18m': {
    etichetta: '18 m',
    tipo: 'indoor',
    bersagli: INDOOR_BERSAGLI,
    prove: [{ distanza: 18, ...INDOOR }],
    conteggi: CONTEGGI_INDOOR,
  },
  '25m': {
    etichetta: '25 m',
    tipo: 'indoor',
    bersagli: INDOOR_BERSAGLI,
    prove: [{ distanza: 25, ...INDOOR }],
    conteggi: CONTEGGI_INDOOR,
  },
  '25+18m': {
    etichetta: '25+18 m',
    tipo: 'indoor',
    bersagli: INDOOR_BERSAGLI,
    prove: [
      { distanza: 25, ...INDOOR },
      { distanza: 18, ...INDOOR },
    ],
    conteggi: CONTEGGI_INDOOR,
  },
  '70m': {
    etichetta: 'Round 70/60/50 m',
    tipo: 'outdoor',
    bersagli: OUTDOOR_BERSAGLI,
    prove: [OUTDOOR],
    conteggi: CONTEGGI_OUTDOOR,
  },
  doppio70m: {
    etichetta: 'Doppio round 70/60/50 m',
    tipo: 'outdoor',
    bersagli: OUTDOOR_BERSAGLI,
    prove: [OUTDOOR, OUTDOOR],
    conteggi: CONTEGGI_OUTDOOR,
  },
  '12+12': {
    etichetta: 'Campagna 12+12',
    tipo: 'campagna',
    bersagli: ['campagna'],
    prove: [PIAZZOLE_24],
    conteggi: CONTEGGI_CAMPAGNA,
  },
  '24+24': {
    etichetta: 'Campagna 24+24',
    tipo: 'campagna',
    bersagli: ['campagna'],
    prove: [{ ...PIAZZOLE_24, volee: 48 }],
    conteggi: CONTEGGI_CAMPAGNA,
  },
  '3d': {
    etichetta: '3D',
    tipo: '3d',
    bersagli: ['3d'],
    prove: [PIAZZOLE_24],
    conteggi: [
      { etichetta: '11', valori: ['11'] },
      { etichetta: '10', valori: ['10'] },
    ],
  },
}

/** Le distanze dell'outdoor tra cui scegliere: 70 m, 60 m (Master/Allievi) o 50 m (compound e altri). */
export const DISTANZE_SCELTA = [70, 60, 50] as const
