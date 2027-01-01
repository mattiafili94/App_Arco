/**
 * Il motore dell'aggiornamento: cosa serve dall'esterno (database e sito Fitarco) e come si passa dallo
 * stato del database a quello che serve alla pianificazione.
 */
import {
  type CondizioniFile,
  type FileScaricato,
  type RichiestaFitarco,
  type RispostaFitarco,
  type StatoGara,
} from '../fitarco/index.ts'
import { type AtletaNoto } from './atleti.ts'
import { type Lettura, type StatoPianificazione, type TipoLettura } from './pianifica.ts'
import { type NotificaInvito } from './notifiche.ts'
import { type NuovoAvvisoSistema } from './avvisi-sistema.ts'
import { type ClassificaScaricata, type FiltroClassifica } from './classifica.ts'
import { type RigaGara, type RigaInvito, type RigaPartecipazione } from './righe.ts'

// --- Cosa serve dall'esterno ---------------------------------------------------------------------

export interface GaraSalvata extends RigaGara {
  ha_invito: boolean
  url_risultati: string | null
  impronta_risultati: string | null
  /** `ETag` e `Last-Modified` del PDF salvato: servono a non riscaricarlo se non è cambiato. */
  etag_risultati?: string | null
  modificato_risultati?: string | null
}

export interface AtletaArchivio extends AtletaNoto {
  classi_ranking: Record<string, string>
  /** Ha il ruolo di tecnico regionale: servono anche le classifiche della Coppa delle Regioni. */
  tecnico_regionale?: boolean
}

export type Esito = 'ok' | 'invariato' | 'errore' | 'anomalia'

/** Lo stato "grezzo" dal database, da cui si calcola cosa leggere. */
export interface StatoArchivio {
  /** Ultime letture riuscite: data italiana "AAAA-MM-GG". */
  ultimeLetture: { tipo: string; chiave: string; letto_il: string }[]
  gare: {
    codice: string
    dal: string
    al: string
    stato: StatoGara
    in_calendario_umbria: boolean
    ha_invito: boolean
    url_risultati: string | null
    con_partecipanti: boolean
    /** null: classifica non ancora salvata. */
    classifica_provvisoria: boolean | null
  }[]
  atleti: { id: string }[]
}

export interface Archivio {
  stato(): Promise<StatoArchivio>
  accoda(letture: Lettura[]): Promise<void>
  prossime(quante: number): Promise<{ tipo: TipoLettura; chiave: string; tentativi: number }[]>
  completa(tipo: TipoLettura, chiave: string): Promise<void>
  rimanda(
    tipo: TipoLettura,
    chiave: string,
    tentativi: number,
    errore: string,
    quando: Date,
  ): Promise<void>
  registra(r: {
    tipo: TipoLettura
    chiave: string
    esito: Esito
    messaggio: string
    richieste: number
  }): Promise<void>

  gare(codici: string[]): Promise<GaraSalvata[]>
  gareDiAnno(anno: number): Promise<GaraSalvata[]>
  /** Gare complete: le inserisce o le aggiorna. */
  salvaGare(righe: (RigaGara & { ha_invito?: boolean })[]): Promise<void>
  /** Cambia solo alcuni campi di una gara già salvata. */
  aggiornaGara(codice: string, campi: Partial<GaraSalvata>): Promise<void>
  /** Toglie delle gare (con inviti, classifiche e sondaggi, che si cancellano con loro). */
  eliminaGare(codici: string[]): Promise<void>
  invito(codice: string): Promise<RigaInvito | null>
  salvaInvito(riga: RigaInvito): Promise<void>
  /** Mette in coda la notifica push "nuovo invito" (una sola per gara: se c'è già, non fa niente). */
  accodaNotifica(notifica: NotificaInvito): Promise<void>
  /**
   * Mette in coda un avviso del server per gli amministratori. Se per la stessa cosa (tipo e chiave) ce n'è già uno
   * di meno di 7 giorni non ne mette un altro.
   */
  accodaAvvisoSistema(avviso: NuovoAvvisoSistema): Promise<void>
  /** Solo gli atleti attivi. */
  atleti(): Promise<AtletaArchivio[]>
  aggiornaAtleta(id: string, campi: Record<string, unknown>): Promise<void>
  storico(atletaId: string): Promise<RigaPartecipazione[]>
  /** Storico di tutti, con la tipologia, delle gare iniziate da `dal` in poi (per le combinazioni di ranking). */
  storicoConTipologia(
    dal: string,
  ): Promise<{ atleta_id: string; tipologia: string; divisione: string; dal: string }[]>
  salvaStorico(atletaId: string, righe: RigaPartecipazione[]): Promise<void>
  /** I nostri atleti nello storico di una gara: uno per arco (divisione). */
  partecipanti(
    codiceGara: string,
  ): Promise<
    { atletaId: string; divisione: string; totale: number | null; posizione?: number | null }[]
  >
  /**
   * Toglie dalle classifiche delle gare iniziate prima di `primaDel` le righe degli altri atleti
   * (restano i nostri). Restituisce quante righe ha tolto.
   */
  potaClassifiche(primaDel: string): Promise<number>
  /** Toglie le gare iniziate prima di `primaDel` che nessun nostro atleta ha fatto. Quante ne ha tolte. */
  potaGare(primaDel: string): Promise<number>
  /** Righe della società 11003 senza collegamento a un atleta, nelle classifiche di queste gare. */
  righeNonCollegate(
    codiciGare: string[],
  ): Promise<
    { gara_codice: string; categoria: string; ordine: number; cognome: string; nome: string }[]
  >
  /** Collega delle righe di classifica a un atleta. */
  collegaRighe(
    righe: { gara_codice: string; categoria: string; ordine: number; atleta_id: string }[],
  ): Promise<void>
  /** Istante (ms) dell'ultima lettura fallita perché Fitarco non rispondeva, o null. */
  ultimoBlocco(): Promise<number | null>
  /** La classifica salvata è provvisoria? null se non c'è. */
  classificaProvvisoria(codiceGara: string): Promise<boolean | null>
  /** Cambia solo il segno "provvisoria" della classifica già salvata (senza toccare le righe). */
  segnaClassificaProvvisoria(codiceGara: string, provvisoria: boolean): Promise<void>
  salvaClassifica(
    codice: string,
    righe: unknown[],
    impronta: string,
    provvisoria: boolean,
  ): Promise<void>
  /** Le classifiche (ranking) complete già scaricate, con l'ultima lettura e quanti atleti avevano. */
  classificheRanking(): Promise<ClassificaSalvata[]>
  /** Salva una classifica completa (sostituisce la precedente). */
  salvaClassificaRanking(
    filtro: FiltroClassifica,
    dati: { categoria: string; totale: number; righe: unknown[] },
  ): Promise<void>
  /** Quante classifiche sono state lette da Fitarco da questo istante (diario delle letture). */
  lettureClassificheDa(da: Date): Promise<number>
}

/** Una classifica scaricata, con quanti atleti conteneva. */
export interface ClassificaSalvata extends ClassificaScaricata {
  totale: number
}

export interface Fonte {
  leggi(richiesta: RichiestaFitarco): Promise<RispostaFitarco>
  scarica(url: string, condizioni?: CondizioniFile): Promise<FileScaricato>
  readonly richiesteFatte: number
}

export interface Contesto {
  archivio: Archivio
  fonte: Fonte
  /** Data italiana di oggi, "AAAA-MM-GG". */
  oggi: string
}

/** Nel diario, l'inizio del messaggio di una lettura fallita perché Fitarco non rispondeva. */
export const PREFISSO_BLOCCO = 'Fitarco non risponde: '

/** Dopo un "Fitarco non risponde", tutte le letture si fermano per questo tempo. */
export const PAUSA_DOPO_BLOCCO_MS = 6 * 3_600_000

/** Il sito Fitarco non risponde o ci blocca: ci si ferma subito e si riprova un'altra volta. */
export class FitarcoNonRisponde extends Error {
  constructor(messaggio: string) {
    super(messaggio)
    this.name = 'FitarcoNonRisponde'
  }
}

/**
 * Giorno del primo accesso dell'amministratore: l'app "parte" qui (Mattia, 9/11/2026).
 * - Gare finite prima: si leggono (scheda gara e PDF) solo quelle fatte dai nostri atleti (storico).
 * - Gare dell'Umbria da questo giorno in poi: tutte, chiunque abbia partecipato (poi le toglie la
 *   finestra delle classifiche complete).
 */
export const DATA_AVVIO = '2026-11-07'

/** Si leggono scheda gara e PDF di questa gara? */
export function garaRilevante(g: {
  al: string
  in_calendario_umbria: boolean
  con_partecipanti: boolean
}) {
  return g.con_partecipanti || (g.in_calendario_umbria && g.al >= DATA_AVVIO)
}

/** Dallo stato del database a quello che serve a `pianificaLetture`. */
export function statoPianificazione(a: StatoArchivio, oggi: string): StatoPianificazione {
  return {
    oggi,
    ultimeLetture: new Map(a.ultimeLetture.map((l) => [`${l.tipo}|${l.chiave}`, l.letto_il])),
    gare: a.gare.map((g) => ({
      codice: g.codice,
      dal: g.dal,
      al: g.al,
      stato: g.stato,
      rilevante: garaRilevante(g),
      inCalendarioUmbria: g.in_calendario_umbria,
      haInvito: g.ha_invito,
      urlRisultati: g.url_risultati,
      risultati:
        g.classifica_provvisoria === null ? null : { provvisoria: g.classifica_provvisoria },
    })),
    atleti: a.atleti,
  }
}
