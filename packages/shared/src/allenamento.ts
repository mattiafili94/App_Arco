/**
 * L'allenamento settimanale (Fase 6.1): giorni, settimane (da lunedì a domenica), riepilogo e "copia la
 * settimana scorsa". Funzioni pure: nessun accesso a dati, rete o orologio.
 *
 * Le date sono stringhe "AAAA-MM-GG" (il giorno di calendario, senza ora né fuso).
 */
import { formattaDate } from './gare'

/** Un giorno di allenamento com'è salvato sul telefono (tabella `allenamento_giorni`). */
export interface GiornoAllenamento {
  atleta_id: string
  /** "AAAA-MM-GG". */
  giorno: string
  /** Cosa deve fare in quel giorno (testo libero). */
  programma: string
  fatto: boolean
  /** Frecce tirate liberamente (le simulazioni di gara si contano a parte). */
  frecce_libere: number
  nota: string
  /** Quando è stato modificato l'ultima volta (ora del telefono, ISO): vince la più recente. */
  modificato_il: string
  /**
   * Quando è stato cambiato il programma (ora del telefono, ISO): il programma lo possono scrivere l'atleta e i
   * suoi allenatori, e vince la modifica più recente del programma (Fase 7). Le righe vecchie non ce l'hanno.
   */
  programma_modificato_il?: string
  /** Chi ha cambiato il programma per ultimo (id dell'atleta o dell'allenatore). */
  programma_modificato_da?: string | null
}

export const FRECCE_MASSIME = 9999
export const LUNGHEZZA_MASSIMA_PROGRAMMA = 2000
export const LUNGHEZZA_MASSIMA_NOTA = 4000

const MS_GIORNO = 86_400_000
const utc = (giorno: string) => {
  const [anno, mese, g] = giorno.split('-').map(Number) as [number, number, number]
  return Date.UTC(anno, mese - 1, g)
}
const testoGiorno = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** "2026-11-10" + 7 → "2026-11-17" (anche a cavallo di mesi e anni). */
export const aggiungiGiorni = (giorno: string, n: number) =>
  testoGiorno(utc(giorno) + n * MS_GIORNO)

/** 1 = lunedì … 7 = domenica. */
export function giornoDellaSettimana(giorno: string): number {
  const d = new Date(utc(giorno)).getUTCDay()
  return d === 0 ? 7 : d
}

/** Il lunedì della settimana che contiene il giorno. */
export const inizioSettimana = (giorno: string) =>
  aggiungiGiorni(giorno, -(giornoDellaSettimana(giorno) - 1))

/** I sette giorni della settimana che inizia a `inizio` (un lunedì). */
export const giorniDellaSettimana = (inizio: string): string[] =>
  Array.from({ length: 7 }, (_, i) => aggiungiGiorni(inizio, i))

export const NOMI_GIORNI = [
  'Lunedì',
  'Martedì',
  'Mercoledì',
  'Giovedì',
  'Venerdì',
  'Sabato',
  'Domenica',
] as const

/** "Lunedì". */
export const nomeGiorno = (giorno: string) => NOMI_GIORNI[giornoDellaSettimana(giorno) - 1]!

/** "Lunedì 10 nov" (con l'anno se non è quello indicato). */
export const etichettaGiorno = (giorno: string, annoCorrente?: number) =>
  `${nomeGiorno(giorno)} ${formattaDate(giorno, giorno, annoCorrente)}`

/** "10–16 nov 2026". */
export const descriviSettimana = (inizio: string, annoCorrente?: number) =>
  formattaDate(inizio, aggiungiGiorni(inizio, 6), annoCorrente)

/** Frecce di una simulazione di gara fatta in un giorno (le conterà il segnapunti, Fase 6.3). */
export interface FrecceSimulazione {
  giorno: string
  frecce: number
}

/**
 * Una sessione del contafrecce dell'orologio (tabella `sessioni_frecce`): la scrive l'orologio; il telefono la
 * legge e, quando è chiusa, la può correggere o eliminare. Sono frecce libere in più rispetto a `frecce_libere`,
 * che scrive il telefono.
 */
export interface SessioneFrecce {
  id: string
  atleta_id: string
  /** "AAAA-MM-GG". */
  giorno: string
  frecce: number
  /** Il tipo d'arco (codici di `DIVISIONI`). */
  arco: string
  iniziata_il: string
  modificato_il: string
  /** Annullata sull'orologio o eliminata dall'app: non conta. */
  eliminata: boolean
  /** Chiusa sull'orologio. Manca nelle copie sincronizzate prima: vale come aperta. */
  chiusa?: boolean
  /** `telefono` = corretta dall'app: l'orologio non la cambia più. Lo decide il server. */
  padrone?: 'orologio' | 'telefono'
}

/** Il massimo di frecce in una sessione del contafrecce (come il vincolo del database). */
export const FRECCE_SESSIONE_MAX = 2000

/**
 * Si può correggere dall'app: chiusa sull'orologio, oppure di un giorno passato (stessa regola di
 * `correggi_sessione_frecce` sul server).
 */
export const sessioneCorreggibile = (s: Pick<SessioneFrecce, 'chiusa' | 'giorno'>, oggi: string) =>
  s.chiusa === true || s.giorno < oggi

/** Le frecce scritte in una sessione: un intero da 0 a 2000, altrimenti `null`. */
export function leggiFrecceSessione(testo: string): number | null {
  const t = testo.trim()
  if (!/^\d{1,4}$/.test(t)) return null
  const n = Number(t)
  return n <= FRECCE_SESSIONE_MAX ? n : null
}

/** Le sessioni da mostrare (non eliminate), dalla prima tirata. */
export const sessioniVisibili = <T extends Pick<SessioneFrecce, 'eliminata' | 'iniziata_il'>>(
  sessioni: readonly T[],
): T[] =>
  sessioni
    .filter((s) => !s.eliminata)
    .sort((a, b) => Date.parse(a.iniziata_il) - Date.parse(b.iniziata_il))

type SessioneContata = Pick<SessioneFrecce, 'giorno' | 'frecce' | 'eliminata'>

/** Le frecce contate dall'orologio nelle sessioni date (quelle annullate no). */
export const frecceDellOrologio = (sessioni: readonly SessioneContata[]) =>
  sessioni.reduce((somma, s) => (s.eliminata ? somma : somma + s.frecce), 0)

/** "40", o "40 + 120 dall’orologio" se ci sono anche frecce contate dall'orologio. */
export const descriviFrecceLibere = (libere: number, orologio: number) =>
  orologio > 0 ? `${libere} + ${orologio} dall’orologio` : String(libere)

/**
 * Le frecce di un giorno: quelle libere (scritte sul telefono e contate dall'orologio) più quelle delle
 * simulazioni (senza contarle due volte).
 */
export const frecceDelGiorno = (
  g: Pick<GiornoAllenamento, 'frecce_libere'> | undefined,
  frecceSimulazioni = 0,
  frecceOrologio = 0,
) => (g?.frecce_libere ?? 0) + frecceSimulazioni + frecceOrologio

export interface RiepilogoSettimana {
  /** Scritte sul telefono. */
  frecceLibere: number
  /** Contate dall'orologio (in più rispetto a quelle scritte). */
  frecceOrologio: number
  frecceSimulazioni: number
  frecceTotali: number
  /** Giorni in cui c'è stato allenamento: spunta, frecce libere, orologio o una simulazione. */
  giorniAllenati: number
}

/** Il riepilogo di una settimana: frecce libere, in gara e totali, giorni allenati. */
export function riepilogoSettimana(
  giorni: readonly GiornoAllenamento[],
  simulazioni: readonly FrecceSimulazione[] = [],
  sessioni: readonly SessioneContata[] = [],
): RiepilogoSettimana {
  const frecceLibere = giorni.reduce((somma, g) => somma + g.frecce_libere, 0)
  const frecceSimulazioni = simulazioni.reduce((somma, s) => somma + s.frecce, 0)
  const frecceOrologio = frecceDellOrologio(sessioni)
  const allenati = new Set<string>()
  for (const g of giorni) if (g.fatto || g.frecce_libere > 0) allenati.add(g.giorno)
  for (const s of simulazioni) if (s.frecce > 0) allenati.add(s.giorno)
  for (const s of sessioni) if (!s.eliminata && s.frecce > 0) allenati.add(s.giorno)
  return {
    frecceLibere,
    frecceOrologio,
    frecceSimulazioni,
    frecceTotali: frecceLibere + frecceOrologio + frecceSimulazioni,
    giorniAllenati: allenati.size,
  }
}

/**
 * "Copia la settimana scorsa": dai programmi della settimana precedente, quelli da scrivere in questa.
 * Si copia solo il programma (non spunte, frecce o note) e solo nei giorni che non ne hanno già uno:
 * niente si sovrascrive.
 */
export function copiaProgrammaSettimana(
  precedente: readonly Pick<GiornoAllenamento, 'giorno' | 'programma'>[],
  attuale: readonly Pick<GiornoAllenamento, 'giorno' | 'programma'>[],
): { giorno: string; programma: string }[] {
  const presenti = new Set(attuale.filter((g) => g.programma !== '').map((g) => g.giorno))
  return precedente
    .filter((g) => g.programma !== '')
    .map((g) => ({ giorno: aggiungiGiorni(g.giorno, 7), programma: g.programma }))
    .filter((c) => !presenti.has(c.giorno))
    .sort((a, b) => a.giorno.localeCompare(b.giorno))
}

/** Le frecce scritte a mano: un numero intero da 0 a 9999 (vuoto = 0); `null` se non va bene. */
export function leggiFrecce(testo: string): number | null {
  const pulito = testo.trim()
  if (pulito === '') return 0
  if (!/^\d+$/.test(pulito)) return null
  const n = Number(pulito)
  return n <= FRECCE_MASSIME ? n : null
}

/**
 * "Copia il programma su altri atleti" (Fase 7, allenatore): i programmi dei giorni di una settimana, da scrivere
 * negli stessi giorni di un altro atleta. I giorni dove l'altro atleta ha già un programma si lasciano com'erano,
 * a meno di `sostituisci`; i programmi uguali non si riscrivono.
 */
export function programmiDaCopiare(
  sorgente: readonly Pick<GiornoAllenamento, 'giorno' | 'programma'>[],
  destinazione: readonly Pick<GiornoAllenamento, 'giorno' | 'programma'>[],
  sostituisci: boolean,
): { giorno: string; programma: string }[] {
  const presenti = new Map(destinazione.map((g) => [g.giorno, g.programma]))
  return sorgente
    .filter((g) => g.programma.trim() !== '')
    .filter((g) => {
      const attuale = presenti.get(g.giorno) ?? ''
      if (attuale === g.programma) return false
      return sostituisci || attuale.trim() === ''
    })
    .map((g) => ({ giorno: g.giorno, programma: g.programma }))
    .sort((a, b) => a.giorno.localeCompare(b.giorno))
}
