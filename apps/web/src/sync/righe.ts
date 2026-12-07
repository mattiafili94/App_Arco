/**
 * Come sono fatte le righe salvate sul telefono (tabelle di `ArcoDb`), per le tabelle che non hanno già un tipo in
 * `@arco/shared`. In fondo, il controllo contro le colonne vere del database (vedi
 * `packages/shared/src/controllo-database.ts`): se una colonna cambia nome, `npm run check` si ferma.
 */
import type {
  CampiSenzaColonna,
  DeveEssereVuoto,
  GiornoAllenamento,
  PosizioneMirino,
  RispostaSondaggio,
  SessioneFrecce,
  Simulazione,
  TaccaMirino,
} from '@arco/shared'

/** Segno interno del telefono: `1` = la riga ha modifiche non ancora mandate al server. Non va al server. */
export interface DaInviare {
  da_inviare?: 1
}

/** Quando il server ha cambiato la riga l'ultima volta (ISO): c'è nelle righe arrivate dal server. */
export interface DalServer {
  aggiornato_il?: string
}

export type GiornoSalvato = GiornoAllenamento & DaInviare & DalServer
/**
 * Chi sta segnando la simulazione (app per l'orologio): lo decide solo il server. Manca nelle simulazioni appena
 * create sul telefono e nelle copie sincronizzate prima: vale come `telefono`.
 */
export interface PadroneSimulazione {
  padrone?: 'telefono' | 'orologio'
}

export type SimulazioneSalvata = Simulazione & PadroneSimulazione & DaInviare & DalServer
export type RispostaSalvata = RispostaSondaggio & DaInviare & DalServer
/** Una sessione del contafrecce dell'orologio: quelle chiuse si correggono anche dal telefono. */
export type SessioneSalvata = SessioneFrecce & DaInviare & DalServer

/** Una tacca del mirino e la posizione del mirino (privati): `da_inviare: 1` segna le modifiche da mandare. */
export type TaccaSalvata = TaccaMirino & DaInviare & DalServer
export type PosizioneSalvata = PosizioneMirino & DaInviare & DalServer

/** Un atleta com'è salvato sul telefono (tabella `atleti`). */
export interface AtletaSalvato {
  id: string
  matricola: string
  nome: string
  cognome: string
  ruolo: 'atleta' | 'amministratore'
  attivo: boolean
  /** Ha un link di accesso (anche se non è ancora entrato nell'app). */
  ha_accesso: boolean
  /** Ruolo allenatore (Fase 7); manca nelle copie sincronizzate prima del ruolo. */
  allenatore?: boolean
  /** Classe anagrafica Fitarco ("SM", "MF"…): serve a sapere a che distanza tira all'aperto. */
  classe?: string | null
  /** Ruolo tecnico regionale (Fase 8); come sopra. */
  tecnico_regionale?: boolean
}

/** Un invito com'è salvato sul telefono (tabella `inviti`). */
export interface Invito {
  gara_codice: string
  testo: string
  luogo: string | null
  riferimento: string | null
  email: string | null
  web: string | null
  verificato: boolean
}

/** Una riga di "chi segue chi" com'è sul telefono (tabella `allenatori_atleti`). */
export interface Seguito {
  allenatore_id: string
  atleta_id: string
}

export type ControlloPadrone = DeveEssereVuoto<CampiSenzaColonna<PadroneSimulazione, 'simulazioni'>>
export type ControlloAtleti = DeveEssereVuoto<CampiSenzaColonna<AtletaSalvato, 'atleti'>>
export type ControlloInviti = DeveEssereVuoto<CampiSenzaColonna<Invito, 'inviti'>>
export type ControlloSeguiti = DeveEssereVuoto<CampiSenzaColonna<Seguito, 'allenatori_atleti'>>
