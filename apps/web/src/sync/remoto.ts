import type {
  GiornoAllenamento,
  PosizioneMirino,
  RispostaSondaggio,
  SessioneFrecce,
  Simulazione,
  TaccaMirino,
} from '@arco/shared'
import type { Eliminazione, NomeTabella, Riga } from './tabelle'

/**
 * Da dove riprendere una tabella:
 * - `{ dal }`: le righe cambiate da quell'istante (data ISO), all'inizio di un giro;
 * - altrimenti il cursore restituito dal server (`aggiornato_il` e chiave dell'ultima riga ricevuta): le righe
 *   dopo quella. Il telefono lo rimanda com'è, senza toccarlo.
 * Una tabella senza cursore si scarica tutta.
 */
export type Cursore = { dal: string } | Record<string, unknown>

/** Una richiesta delle novità di tutte le tabelle (funzione del database `cambiamenti`). */
export interface RichiestaCambiamenti {
  cursori: Partial<Record<NomeTabella, Cursore>>
  /** `id` dell'ultima eliminazione già applicata; `null` = primo giro (nessuna eliminazione da togliere). */
  eliminazione: number | null
  /** Quante righe al massimo (eliminazioni comprese) in una risposta. */
  limite: number
}

/** Le novità di tutte le tabelle, in una risposta. */
export interface Cambiamenti {
  /** Solo le tabelle con righe nuove, in ordine (`aggiornato_il` e chiave), con il cursore dell'ultima. */
  tabelle: Partial<Record<NomeTabella, { righe: Riga[]; cursore: Cursore }>>
  /** Le eliminazioni nuove, dalla più vecchia. Vanno applicate prima delle righe. */
  eliminazioni: Eliminazione[]
  /** Fin dove arriva il registro delle eliminazioni (da rimandare alla richiesta dopo). */
  ultima_eliminazione: number
  /** C'è altro da scaricare: si richiama con i cursori nuovi. */
  altro: boolean
  /** La versione più vecchia dell'app ancora ammessa (assente nei server e nei finti più vecchi). */
  versione_minima?: string
}

/** Cosa serve alla sincronizzazione dal server. L'implementazione vera usa Supabase; i test una finta. */
export interface Remoto {
  /**
   * Le novità di tutte le tabelle e le eliminazioni in una richiesta, a pagine "dopo l'ultima riga ricevuta"
   * (mai per posizione: se il server cambia righe tra una pagina e l'altra, nessuna viene saltata).
   */
  cambiamenti(richiesta: RichiestaCambiamenti): Promise<Cambiamenti>
  /**
   * Salva un giorno di allenamento. Se sul server c'è già una modifica più recente, resta quella.
   * Restituisce la riga che vale adesso (con `aggiornato_il` del server).
   */
  salvaAllenamento(giorno: GiornoAllenamento): Promise<Riga>
  /** Come `salvaAllenamento`, per una simulazione di gara: vince la modifica più recente. */
  salvaSimulazione(simulazione: Simulazione): Promise<Riga>
  /**
   * "Continua sul telefono": la simulazione che l'orologio sta segnando passa al telefono (ripetibile).
   * Restituisce la riga che vale adesso, con le frecce arrivate al server.
   */
  prendiSimulazione(id: string): Promise<Riga>
  /**
   * Salva la propria risposta a un sondaggio: vince la più recente. Restituisce la risposta che vale adesso, o
   * `null` se non ce n'è (il sondaggio era già chiuso: la risposta non si è salvata).
   */
  salvaRisposta(risposta: RispostaSondaggio): Promise<Riga | null>
  /**
   * Corregge (o elimina) una sessione del contafrecce chiusa: vince la modifica più recente. Restituisce la riga
   * che vale adesso, o `null` se la sessione non c'è più.
   */
  correggiSessione(sessione: SessioneFrecce): Promise<Riga | null>
  /** Salva (o toglie) una tacca del mirino: vince la modifica più recente. Restituisce la riga che vale adesso. */
  salvaTacca(tacca: TaccaMirino): Promise<Riga>
  /** Salva la posizione del mirino: vince la modifica più recente. Restituisce la riga che vale adesso. */
  salvaPosizioneMirino(posizione: PosizioneMirino): Promise<Riga>
}
