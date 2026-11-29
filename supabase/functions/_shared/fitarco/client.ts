/**
 * Client "educato" per Fitarco:
 * - una richiesta alla volta, con una pausa tra una e l'altra;
 * - nessun nuovo tentativo automatico: se il sito non risponde ci si ferma e si riprova un altro giorno;
 * - client HTTP standard: MAI aggiungere User-Agent o intestazioni "da browser" (regola in CLAUDE.md).
 */
import { leggiRisposta, type RichiestaFitarco, type RispostaFitarco } from './richieste.ts'

export interface OpzioniClient {
  /** Il `fetch` da usare (nei test uno finto). */
  fetch?: typeof fetch
  /** Pausa minima tra la fine di una richiesta e l'inizio della successiva. */
  pausaMs?: number
  /** Tempo massimo di attesa di una risposta. */
  timeoutMs?: number
  /** Orologio e attesa (nei test finti). */
  adesso?: () => number
  attendi?: (ms: number) => Promise<void>
}

export interface ClientFitarco {
  leggi(richiesta: RichiestaFitarco): Promise<RispostaFitarco>
  /**
   * Scarica un file (PDF dei risultati) con le stesse regole: niente cache in memoria, sono file grandi.
   * Con le `condizioni` del file già salvato manda solo le intestazioni di cache standard
   * (`If-None-Match`, `If-Modified-Since`): se il file non è cambiato (304) non scarica niente.
   */
  scarica(url: string, condizioni?: CondizioniFile): Promise<FileScaricato>
  /** Quante richieste sono davvero partite verso Fitarco (per i controlli e i test). */
  readonly richiesteFatte: number
}

/** `ETag` e `Last-Modified` con cui il file è stato salvato l'ultima volta. */
export interface CondizioniFile {
  etag?: string | null
  ultimaModifica?: string | null
}

export type FileScaricato =
  | ({ ok: true; dati: Uint8Array } & CondizioniFile)
  | { ok: true; invariato: true }
  | { ok: false; motivo: 'rete' | 'http'; dettaglio: string }

export const PAUSA_PREDEFINITA_MS = 2000
export const TIMEOUT_PREDEFINITO_MS = 30 * 1000

const attesaVera = (ms: number) => new Promise<void>((fine) => setTimeout(fine, ms))

export function creaClientFitarco(opzioni: OpzioniClient = {}): ClientFitarco {
  const {
    fetch: f = globalThis.fetch,
    pausaMs = PAUSA_PREDEFINITA_MS,
    timeoutMs = TIMEOUT_PREDEFINITO_MS,
    adesso = Date.now,
    attendi = attesaVera,
  } = opzioni

  let coda: Promise<unknown> = Promise.resolve()
  let ultimaFine: number | null = null
  let richiesteFatte = 0

  /** Una richiesta alla volta, con la pausa dopo la precedente e un tempo massimo. */
  async function educata<T>(
    fai: (segnale: AbortSignal) => Promise<T>,
    seErrore: (errore: unknown) => T,
  ): Promise<T> {
    if (ultimaFine !== null) {
      const mancano = ultimaFine + pausaMs - adesso()
      if (mancano > 0) await attendi(mancano)
    }
    const stop = new AbortController()
    const timer = setTimeout(() => stop.abort(), timeoutMs)
    richiesteFatte++
    try {
      return await fai(stop.signal)
    } catch (errore) {
      return seErrore(errore)
    } finally {
      clearTimeout(timer)
      ultimaFine = adesso()
    }
  }

  function inCoda<T>(lavoro: () => Promise<T>): Promise<T> {
    const risultato = coda.then(lavoro)
    coda = risultato.catch(() => undefined)
    return risultato
  }

  async function esegui({ url, corpo }: RichiestaFitarco): Promise<RispostaFitarco> {
    return educata<RispostaFitarco>(
      async (signal) => {
        const risposta = await f(url, { method: 'POST', body: corpo, signal })
        const testo = await risposta.text()
        if (!risposta.ok) return { ok: false, motivo: 'http', dettaglio: String(risposta.status) }
        return leggiRisposta(testo)
      },
      (errore) => ({ ok: false, motivo: 'rete', dettaglio: String(errore) }),
    )
  }

  return {
    leggi(richiesta) {
      return inCoda(() => esegui(richiesta))
    },
    scarica(url, condizioni) {
      const headers: Record<string, string> = {}
      if (condizioni?.etag) headers['If-None-Match'] = condizioni.etag
      if (condizioni?.ultimaModifica) headers['If-Modified-Since'] = condizioni.ultimaModifica
      const condizionata = Object.keys(headers).length > 0
      return inCoda(() =>
        educata<FileScaricato>(
          async (signal) => {
            const risposta = await f(url, condizionata ? { headers, signal } : { signal })
            if (risposta.status === 304 && condizionata) return { ok: true, invariato: true }
            const dati = new Uint8Array(await risposta.arrayBuffer())
            if (!risposta.ok)
              return { ok: false, motivo: 'http', dettaglio: String(risposta.status) }
            const etag = risposta.headers.get('ETag')
            const ultimaModifica = risposta.headers.get('Last-Modified')
            return {
              ok: true,
              dati,
              ...(etag ? { etag } : {}),
              ...(ultimaModifica ? { ultimaModifica } : {}),
            }
          },
          (errore) => ({ ok: false, motivo: 'rete', dettaglio: String(errore) }),
        ),
      )
    },
    get richiesteFatte() {
      return richiesteFatte
    },
  }
}
