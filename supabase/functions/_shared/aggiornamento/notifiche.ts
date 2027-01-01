/**
 * Notifiche push "nuovo invito" (Fase 3.4): quando mandarle e come inviarle.
 *
 * Regole (Mattia, 10/11/2026): a tutti i telefoni registrati, solo per l'invito NUOVO di una gara
 * FUTURA. Gli inviti già salvati e quelli cambiati non mandano niente.
 *
 * Database e servizio push arrivano dall'esterno (`ArchivioNotifiche`, `Inviatore`): la funzione del
 * server passa quelli veri, i test quelli finti.
 */
import { formattaDate } from '../date.ts'
import { riconosciTipologia } from '../tipologie.ts'
import { inviaCoda, type Inviatore, type Iscrizione, type RiepilogoInvio } from './invio.ts'

/** Una notifica in coda (tabella `notifiche`). */
export interface NotificaInvito {
  gara_codice: string
  titolo: string
  testo: string
}

interface GaraPerNotifica {
  codice: string
  dal: string
  al: string
  localita: string
  tipologia: string
  stato: string
}

/** Va notificato l'invito appena letto? Solo se è nuovo e la gara non è né passata né annullata. */
export function vaNotificato(
  g: Pick<GaraPerNotifica, 'al' | 'stato'>,
  invitoGiaSalvato: boolean,
  oggi: string,
): boolean {
  return !invitoGiaSalvato && g.al >= oggi && g.stato !== 'annullata'
}

/** Il messaggio: dice solo quale gara; gli orari si leggono nell'invito, nella scheda della gara. */
export function notificaInvito(g: GaraPerNotifica): NotificaInvito {
  const tipo = riconosciTipologia(g.tipologia)?.etichetta ?? g.tipologia
  return {
    gara_codice: g.codice,
    titolo: 'Nuovo invito',
    testo: `È arrivato l'invito di ${tipo} · ${g.localita} (${formattaDate(g.dal, g.al)}). Tocca per leggerlo.`,
  }
}

// --- Invio ----------------------------------------------------------------------------------------

export interface NotificaDaInviare extends NotificaInvito {
  id: number
  creata_il: string
}

export interface ArchivioNotifiche {
  daInviare(): Promise<NotificaDaInviare[]>
  iscrizioni(): Promise<Iscrizione[]>
  segnaInviata(id: number): Promise<void>
  togliIscrizioni(endpoint: string[]): Promise<void>
}

/** Cosa riceve il telefono: il service worker apre `url` al tocco. */
export const messaggioPush = (n: NotificaInvito) =>
  JSON.stringify({ titolo: n.titolo, testo: n.testo, url: `/gare/${n.gara_codice}` })

/** Manda le notifiche in coda a tutti i telefoni registrati. */
export async function inviaNotifiche(
  archivio: ArchivioNotifiche,
  invia: Inviatore,
  adesso: Date,
): Promise<RiepilogoInvio> {
  const coda = await archivio.daInviare()
  // I telefoni sono gli stessi per tutte: si leggono una volta sola, e solo se c'è qualcosa da mandare.
  const iscrizioni = coda.length > 0 ? await archivio.iscrizioni() : []
  return inviaCoda(coda, invia, adesso, {
    creatoIl: (n) => n.creata_il,
    messaggio: messaggioPush,
    destinatari: async () => iscrizioni,
    chiudi: (n) => archivio.segnaInviata(n.id),
    togliIscrizioni: (endpoint) => archivio.togliIscrizioni(endpoint),
  })
}

// --- Avvisi del programma (Fase 7.3) --------------------------------------------------------------------

/**
 * L'avviso parte quando l'allenatore ha finito di scrivere: dall'ultima modifica deve passare almeno questo tempo
 * (tante modifiche di fila diventano un avviso solo).
 */
// Stessa attesa in `avvisi_pronti()` (migrazione 20261129140000): se cambia, cambiarla anche lì.
export const ATTESA_AVVISO_PROGRAMMA_MS = 10 * 60_000

/** Un avviso in coda (tabella `avvisi_programma`), con il nome dell'allenatore. */
export interface AvvisoProgramma {
  id: number
  atleta_id: string
  /** "Mattia Rossi". */
  allenatore: string
  /** Il lunedì della settimana ("AAAA-MM-GG"). */
  settimana: string
  creato_il: string
  ultima_modifica_il: string
}

export interface ArchivioAvvisi {
  /** Gli avvisi non ancora mandati con l'ultima modifica prima di `primaDi`. */
  avvisiDaInviare(primaDi: Date): Promise<AvvisoProgramma[]>
  /** I telefoni di un atleta con gli avvisi del programma accesi. */
  iscrizioniDi(atletaId: string): Promise<Iscrizione[]>
  segnaAvvisoInviato(id: number): Promise<void>
  togliIscrizioni(endpoint: string[]): Promise<void>
}

/** La domenica della settimana che inizia il lunedì indicato. */
const domenica = (lunedi: string) =>
  new Date(Date.parse(`${lunedi}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10)

/** Cosa riceve il telefono: toccando si apre la settimana del programma. */
export function messaggioAvvisoProgramma(a: Pick<AvvisoProgramma, 'allenatore' | 'settimana'>) {
  return JSON.stringify({
    titolo: 'Programma aggiornato',
    testo: `${a.allenatore} ha aggiornato il tuo programma della settimana ${formattaDate(a.settimana, domenica(a.settimana))}. Tocca per vederlo.`,
    url: `/allenamento?settimana=${a.settimana}`,
  })
}

/** Manda gli avvisi del programma, ognuno SOLO ai telefoni dell'atleta interessato (con l'avviso acceso). */
export async function inviaAvvisiProgramma(
  archivio: ArchivioAvvisi,
  invia: Inviatore,
  adesso: Date,
): Promise<RiepilogoInvio> {
  const primaDi = new Date(adesso.getTime() - ATTESA_AVVISO_PROGRAMMA_MS)
  return inviaCoda(await archivio.avvisiDaInviare(primaDi), invia, adesso, {
    creatoIl: (a) => a.creato_il,
    messaggio: messaggioAvvisoProgramma,
    destinatari: (a) => archivio.iscrizioniDi(a.atleta_id),
    chiudi: (a) => archivio.segnaAvvisoInviato(a.id),
    togliIscrizioni: (endpoint) => archivio.togliIscrizioni(endpoint),
  })
}

// --- Avvisi dei sondaggi "Partecipo / Non partecipo" (Fase 3.5) -------------------------------------------

/** Un avviso in coda (tabella `avvisi_sondaggio`), con i dati della gara. */
export interface AvvisoSondaggio {
  id: number
  /** "aperto": a tutti (tranne chi l'ha aperto); "risposte": agli amministratori. */
  tipo: 'aperto' | 'risposte'
  gara: Omit<GaraPerNotifica, 'stato'>
  /** Il sondaggio è ancora aperto? Se nel frattempo è stato chiuso, l'avviso "aperto" non parte più. */
  aperto: boolean
  /** Chi non riceve l'avviso "aperto" (chi ha aperto il sondaggio). */
  escluso_id: string | null
  /** Quante risposte nuove (solo "risposte"). */
  risposte: number
  creato_il: string
}

export interface ArchivioSondaggi {
  avvisiSondaggioDaInviare(): Promise<AvvisoSondaggio[]>
  /** I telefoni con l'avviso acceso: "aperto" = tutti tranne `escluso_id`; "risposte" = gli amministratori. */
  destinatariSondaggio(avviso: AvvisoSondaggio): Promise<Iscrizione[]>
  segnaAvvisoSondaggioInviato(id: number): Promise<void>
  togliIscrizioni(endpoint: string[]): Promise<void>
}

/** Cosa riceve il telefono: toccando si apre la scheda della gara, dove c'è il sondaggio. */
export function messaggioAvvisoSondaggio(a: Pick<AvvisoSondaggio, 'tipo' | 'gara' | 'risposte'>) {
  const g = a.gara
  const gara = `${riconosciTipologia(g.tipologia)?.etichetta ?? g.tipologia} · ${g.localita} (${formattaDate(g.dal, g.al)})`
  const url = `/gare/${g.codice}`
  if (a.tipo === 'aperto') {
    return JSON.stringify({
      titolo: 'Partecipi alla gara?',
      testo: `È aperto il sondaggio per ${gara}. Tocca per rispondere.`,
      url,
    })
  }
  const quante = a.risposte === 1 ? '1 nuova risposta' : `${a.risposte} nuove risposte`
  return JSON.stringify({
    titolo: 'Risposte al sondaggio',
    testo: `${quante} al sondaggio di ${gara}. Tocca per vederle.`,
    url,
  })
}

/** Manda gli avvisi dei sondaggi. L'avviso "sondaggio aperto" di un sondaggio già chiuso non parte. */
export async function inviaAvvisiSondaggi(
  archivio: ArchivioSondaggi,
  invia: Inviatore,
  adesso: Date,
): Promise<RiepilogoInvio> {
  return inviaCoda(await archivio.avvisiSondaggioDaInviare(), invia, adesso, {
    creatoIl: (a) => a.creato_il,
    superato: (a) => a.tipo === 'aperto' && !a.aperto,
    messaggio: messaggioAvvisoSondaggio,
    destinatari: (a) => archivio.destinatariSondaggio(a),
    chiudi: (a) => archivio.segnaAvvisoSondaggioInviato(a.id),
    togliIscrizioni: (endpoint) => archivio.togliIscrizioni(endpoint),
  })
}
