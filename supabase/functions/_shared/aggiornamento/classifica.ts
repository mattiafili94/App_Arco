/**
 * Classifiche (ranking) complete: quali, quando e con che limiti si chiedono a Fitarco (Fase 5).
 *
 * Regole (Mattia, 10/11/2026):
 * - cercare con i filtri, nell'app, legge solo il nostro database: mai Fitarco;
 * - Fitarco si chiama solo il lunedì alle 10:00 (una classifica per volta, a distanza di 5 minuti: è
 *   il ritmo del controllo automatico) e con il pulsante "Aggiorna";
 * - la stessa classifica si può rileggere con il pulsante al massimo ogni 6 ore.
 *
 * Funzioni pure: database e orologio arrivano dall'esterno.
 */
import { dataItaliana } from '../date.ts'
import type { TipoRanking } from '../fitarco/richieste.ts'
import type { CombinazioneRanking } from './ranking.ts'
import type { Lettura } from './pianifica.ts'

/** Le scelte dei filtri, come le conosce Fitarco. */
export const TIPI_RANKING: readonly TipoRanking[] = ['I', 'T', 'C', '3']
export const DIVISIONI_RANKING = ['OL', 'CO', 'AN', 'AI', 'LB'] as const
export const CLASSI_RANKING = ['M', 'S', 'J', 'A', 'R'] as const
export const GENERI_RANKING = ['M', 'F'] as const

/** Una classifica: tipo di gara, arco, classe e genere. */
export interface FiltroClassifica {
  tipo: TipoRanking
  divisione: string
  classe: string
  genere: 'M' | 'F'
}

/** La richiesta contiene solo valori ammessi? (Il pulsante "Aggiorna" arriva da fuori: si controlla.) */
export function filtroValido(
  f: Partial<Record<keyof FiltroClassifica, unknown>>,
): f is FiltroClassifica {
  return (
    (TIPI_RANKING as readonly unknown[]).includes(f.tipo) &&
    (DIVISIONI_RANKING as readonly unknown[]).includes(f.divisione) &&
    (CLASSI_RANKING as readonly unknown[]).includes(f.classe) &&
    (GENERI_RANKING as readonly unknown[]).includes(f.genere)
  )
}

/** "I|OL|S|M": la chiave della classifica nella lista di lavoro e nel diario. */
export const chiaveClassifica = (f: FiltroClassifica) =>
  `${f.tipo}|${f.divisione}|${f.classe}|${f.genere}`

/** Il contrario di `chiaveClassifica`; `null` se la chiave non è valida. */
export function filtroDaChiave(chiave: string): FiltroClassifica | null {
  const [tipo, divisione, classe, genere, ...altro] = chiave.split('|')
  const f = { tipo, divisione, classe, genere }
  return altro.length === 0 && filtroValido(f) ? f : null
}

/** Una classifica già scaricata: quando è stata letta da Fitarco per l'ultima volta (ISO). */
export interface ClassificaScaricata extends FiltroClassifica {
  letta_il: string
}

export { dataItaliana }

/** Ora (italiana) da cui, il lunedì, partono le letture settimanali. */
export const ORA_LETTURA_SETTIMANALE = 10

/** Priorità minima della lettura di una classifica (le altre letture: `PRIORITA` in pianifica.ts). */
const PRIORITA_CLASSIFICA = 25

/** I mesi con gare per ogni ranking, secondo il nostro calendario: negli altri la classifica è quasi ferma. */
const MESI_DI_STAGIONE: Record<TipoRanking, readonly number[]> = {
  I: [9, 10, 11, 12, 1, 2, 3],
  T: [4, 5, 6, 7, 8, 9],
  C: [3, 4, 5, 6, 7, 8, 9],
  '3': [3, 4, 5, 6, 7, 8, 9, 10],
}

/**
 * La lettura di una classifica, con la sua priorità. Il lunedì sono decine e spesso Fitarco blocca a metà (pausa di
 * 6 ore): prima quelle di stagione, che cambiano quasi ogni settimana, e a parità quelle dei nostri atleti.
 */
export function letturaClassifica(f: FiltroClassifica, nostra: boolean, giorno: string): Lettura {
  const diStagione = MESI_DI_STAGIONE[f.tipo].includes(Number(giorno.slice(5, 7)))
  return {
    tipo: 'ranking',
    chiave: chiaveClassifica(f),
    priorita: PRIORITA_CLASSIFICA + (diStagione ? 2 : 0) + (nostra ? 1 : 0),
  }
}

/**
 * Le classifiche da mettere in lista:
 * - sempre, se una delle nostre non è mai stata scaricata (così il tab funziona da subito);
 * - il lunedì dalle 10:00, quelle dei nostri atleti e quelle già scaricate con il pulsante, se non sono
 *   già state lette oggi. Il motore ne fa una per giro (il lunedì ogni 5 minuti), nell'ordine di
 *   `letturaClassifica`.
 */
export function pianificaClassifiche(
  adesso: Date,
  nostre: readonly CombinazioneRanking[],
  scaricate: readonly ClassificaScaricata[],
): Lettura[] {
  const { giorno, settimana, ora } = dataItaliana(adesso)
  const lunedi = settimana === 1 && ora >= ORA_LETTURA_SETTIMANALE
  const lette = new Map(scaricate.map((s) => [chiaveClassifica(s), s.letta_il]))
  const lista = new Map<string, Lettura>()
  const aggiungi = (f: FiltroClassifica, nostra: boolean) => {
    const lettura = letturaClassifica(f, nostra, giorno)
    lista.set(lettura.chiave, lettura)
  }

  for (const n of nostre) {
    const chiave = chiaveClassifica(n)
    const letta = lette.get(chiave)
    if (letta === undefined || (lunedi && dataItaliana(new Date(letta)).giorno < giorno)) {
      // Quelle che servono solo alla Coppa delle Regioni non hanno nostri atleti.
      aggiungi(n, n.atleti.length > 0)
    }
  }
  if (lunedi) {
    for (const s of scaricate) {
      const daRileggere = dataItaliana(new Date(s.letta_il)).giorno < giorno
      if (daRileggere && !lista.has(chiaveClassifica(s))) aggiungi(s, false)
    }
  }
  return [...lista.values()]
}

/** Tempo minimo tra due letture della stessa classifica col pulsante "Aggiorna". */
export const ORE_TRA_LETTURE = 6
/** Quante letture di classifiche al massimo in un'ora, per tutta la compagnia (freno di sicurezza). */
export const MASSIMO_LETTURE_ORA = 10
/** Se il tetto orario è raggiunto, quanto aspettare prima di riprovare. */
const ATTESA_TETTO_MS = 15 * 60_000

export type Valutazione =
  | { consentita: true }
  | {
      consentita: false
      motivo: 'troppo-presto' | 'troppe-richieste' | 'fitarco-non-risponde'
      /** Istante (ISO) dopo il quale riprovare. */
      riprovaDopo: string
    }

/**
 * Il pulsante "Aggiorna" può leggere questa classifica da Fitarco adesso?
 * `lettaIl`: ultima lettura di questa classifica (ISO) o `null`; `lettureUltimaOra`: quante classifiche
 * sono state lette in tutto nell'ultima ora; `ultimoBlocco`: istante (ms) in cui Fitarco non ha risposto.
 */
export function valutaAggiornamento(dati: {
  adesso: Date
  lettaIl: string | null
  lettureUltimaOra: number
  ultimoBlocco: number | null
  pausaDopoBloccoMs: number
}): Valutazione {
  const ora = dati.adesso.getTime()
  const rifiuta = (
    motivo: 'troppo-presto' | 'troppe-richieste' | 'fitarco-non-risponde',
    fino: number,
  ) => ({ consentita: false, motivo, riprovaDopo: new Date(fino).toISOString() }) as const

  if (dati.ultimoBlocco !== null && ora < dati.ultimoBlocco + dati.pausaDopoBloccoMs) {
    return rifiuta('fitarco-non-risponde', dati.ultimoBlocco + dati.pausaDopoBloccoMs)
  }
  if (dati.lettaIl !== null) {
    const fino = Date.parse(dati.lettaIl) + ORE_TRA_LETTURE * 3_600_000
    if (ora < fino) return rifiuta('troppo-presto', fino)
  }
  if (dati.lettureUltimaOra >= MASSIMO_LETTURE_ORA) {
    return rifiuta('troppe-richieste', ora + ATTESA_TETTO_MS)
  }
  return { consentita: true }
}

// --- Coppa Italia delle Regioni (ruolo tecnico regionale, Mattia 15/11/2026) --------------------------------

/** Una classifica della sezione "Coppa delle Regioni", con la distanza da scrivere accanto (Targa). */
export interface ClassificaCoppa extends FiltroClassifica {
  /** Metri della Targa per questa classe e divisione; `null` per la Campagna. */
  distanza: number | null
}

const COPPA_TARGA: [divisione: string, classe: string, distanza: number][] = [
  ['OL', 'S', 70],
  ['OL', 'J', 70],
  ['OL', 'A', 60],
  ['OL', 'R', 40],
  ['CO', 'S', 50],
  ['CO', 'J', 50],
  ['CO', 'A', 50],
  ['CO', 'R', 50],
]
const COPPA_CAMPAGNA: [divisione: string, classe: string][] = [
  ['AN', 'S'],
  ['AN', 'J'],
  ['AN', 'M'],
  ['OL', 'S'],
  ['OL', 'J'],
  ['OL', 'M'],
  ['CO', 'S'],
  ['CO', 'J'],
  ['CO', 'M'],
]

/**
 * Le classifiche che servono al tecnico regionale per la Coppa Italia delle Regioni (regolamento 2024):
 * - Targa (Campionati Italiani Targa): Olimpico e Compound, Senior, Junior, Allievi e Ragazzi (niente Master);
 * - Campagna (Hunter & Field): Arco Nudo, Olimpico e Compound, Senior, Junior e Master.
 * Ognuna maschile e femminile: 34 in tutto, nell'ordine in cui le mostra l'app.
 */
export const CLASSIFICHE_COPPA_REGIONI: readonly ClassificaCoppa[] = [
  ...COPPA_TARGA.flatMap(([divisione, classe, distanza]) =>
    GENERI_RANKING.map((genere) => ({ tipo: 'T' as const, divisione, classe, genere, distanza })),
  ),
  ...COPPA_CAMPAGNA.flatMap(([divisione, classe]) =>
    GENERI_RANKING.map((genere) => ({
      tipo: 'C' as const,
      divisione,
      classe,
      genere,
      distanza: null,
    })),
  ),
]
