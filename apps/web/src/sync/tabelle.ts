/**
 * Le tabelle condivise che ogni telefono tiene in copia (Fase 3.1). Le legge solo chi è membro;
 * le scrive solo il server (vedi supabase/migrations). Ogni riga ha `aggiornato_il`: si scaricano solo
 * quelle cambiate dall'ultima volta; le eliminazioni arrivano dal registro `eliminazioni`.
 */

export type NomeTabella =
  | 'atleti'
  | 'gare'
  | 'inviti'
  | 'partecipazioni'
  | 'classifiche'
  | 'allenatori_atleti'
  | 'allenamento_giorni'
  | 'simulazioni'
  | 'sondaggi'
  | 'risposte_sondaggio'
  | 'sessioni_frecce'
  | 'tacche_mirino'
  | 'posizioni_mirino'

export interface DefinizioneTabella {
  nome: NomeTabella
  /** Colonne della chiave primaria, nell'ordine usato dal database del telefono. */
  chiave: readonly string[]
  /** Colonne da scaricare (`*` = tutte). */
  colonne: string
  /**
   * Il server la fa vedere solo all'atleta e agli allenatori che lo seguono (`allenamento_accessibile`): chi può
   * vederla cambia quando si inizia o si smette di seguire qualcuno (vedi motore.ts, "allineaSeguiti").
   */
  privata?: true
}

export const TABELLE: readonly DefinizioneTabella[] = [
  {
    nome: 'atleti',
    chiave: ['id'],
    // Niente `utente_id`: il collegamento con l'accesso non serve nell'app (basta `ha_accesso`).
    colonne:
      'id, matricola, nome, cognome, ruolo, attivo, ha_accesso, allenatore, tecnico_regionale, classe, genere, aggiornato_il',
  },
  { nome: 'gare', chiave: ['codice'], colonne: '*' },
  { nome: 'inviti', chiave: ['gara_codice'], colonne: '*' },
  { nome: 'partecipazioni', chiave: ['atleta_id', 'gara_codice', 'divisione'], colonne: '*' },
  { nome: 'classifiche', chiave: ['gara_codice', 'categoria', 'ordine'], colonne: '*' },
  // Chi segue chi (Fase 7): l'allenatore vede chi segue, l'atleta chi lo segue.
  { nome: 'allenatori_atleti', chiave: ['allenatore_id', 'atleta_id'], colonne: '*' },
  // Privato: il server restituisce solo le righe dell'atleta collegato (e degli atleti che segue, se è allenatore). Si scrive anche dal telefono
  // (vedi motore.ts, "inviaModifiche").
  { nome: 'allenamento_giorni', chiave: ['atleta_id', 'giorno'], colonne: '*', privata: true },
  // Privato e scrivibile come l'allenamento: le simulazioni di gara con tutte le frecce.
  { nome: 'simulazioni', chiave: ['id'], colonne: '*', privata: true },
  // Il sondaggio "Partecipo / Non partecipo" delle gare (Fase 3.5): li vedono tutti i membri.
  { nome: 'sondaggi', chiave: ['gara_codice'], colonne: '*' },
  // Le risposte si scrivono anche dal telefono (ognuno la sua), come l'allenamento.
  { nome: 'risposte_sondaggio', chiave: ['gara_codice', 'atleta_id'], colonne: '*' },
  // Il contafrecce dell'orologio: privato come l'allenamento; lo scrive l'orologio e, per le correzioni, anche il
  // telefono. In fondo, come nella funzione `cambiamenti`.
  { nome: 'sessioni_frecce', chiave: ['id'], colonne: '*', privata: true },
  // Le tacche del mirino (privato come l'allenamento, scrive solo l'atleta): in fondo, come nella funzione `cambiamenti`.
  {
    nome: 'tacche_mirino',
    chiave: ['atleta_id', 'divisione', 'disciplina', 'distanza'],
    colonne: '*',
    privata: true,
  },
  {
    nome: 'posizioni_mirino',
    chiave: ['atleta_id', 'divisione', 'disciplina'],
    colonne: '*',
    privata: true,
  },
]

export type Riga = Record<string, unknown>

/** Un'eliminazione dal registro del server. */
export interface Eliminazione {
  id: number
  tabella: string
  chiave: Record<string, unknown>
}

/** La chiave primaria di una riga come la vuole il database del telefono. */
export function chiaveDi(def: DefinizioneTabella, valori: Record<string, unknown>): unknown {
  const parti = def.chiave.map((c) => valori[c])
  return parti.length === 1 ? parti[0] : parti
}
