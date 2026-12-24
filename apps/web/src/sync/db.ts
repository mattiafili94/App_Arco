import Dexie, { type Table } from 'dexie'
import type {
  ClassificaRanking,
  Gara,
  MiaPosizione,
  Partecipazione,
  RigaClassifica,
  Sondaggio,
} from '@arco/shared'
import type {
  AtletaSalvato,
  GiornoSalvato,
  Invito,
  PosizioneSalvata,
  RispostaSalvata,
  Seguito,
  SessioneSalvata,
  SimulazioneSalvata,
  TaccaSalvata,
} from './righe'
import { TABELLE, type NomeTabella, type Riga } from './tabelle'

/** Quando e fino a dove ci si è sincronizzati: `ultima`, `eliminazioni`, `cursore:<tabella>`, `storico:<atleta>`. */
export interface Meta {
  chiave: string
  valore: number
}

/**
 * Database dell'app sul telefono (IndexedDB): la copia di tutto quello che serve per funzionare offline.
 * Gli indici servono alle schermate (le gare per data, le classifiche per gara e per atleta…).
 */
export class ArcoDb extends Dexie {
  atleti!: Table<AtletaSalvato>
  gare!: Table<Gara>
  inviti!: Table<Invito>
  partecipazioni!: Table<Partecipazione>
  classifiche!: Table<RigaClassifica>
  /** Allenamento dell'atleta (privato). Le righe con `da_inviare: 1` hanno modifiche non ancora sul server. */
  /** Chi segue chi (allenatori e atleti seguiti). */
  allenatori_atleti!: Table<Seguito>
  allenamento_giorni!: Table<GiornoSalvato>
  /** Simulazioni di gara (privato, come l'allenamento): `da_inviare: 1` segna le modifiche da mandare. */
  simulazioni!: Table<SimulazioneSalvata>
  /** Le classifiche (ranking) complete già aperte: restano disponibili offline. */
  classifiche_ranking!: Table<ClassificaRanking>
  /** I sondaggi "Partecipo / Non partecipo" delle gare. */
  sondaggi!: Table<Sondaggio>
  /** Le risposte ai sondaggi: `da_inviare: 1` segna la propria risposta non ancora sul server. */
  risposte_sondaggio!: Table<RispostaSalvata>
  /** Le sessioni del contafrecce dell'orologio (privato): `da_inviare: 1` segna le correzioni da mandare. */
  sessioni_frecce!: Table<SessioneSalvata>
  /** Le tacche del mirino (privato): `da_inviare: 1` segna le modifiche da mandare. */
  tacche_mirino!: Table<TaccaSalvata>
  /** La posizione del mirino per arco e disciplina (privato): come sopra. */
  posizioni_mirino!: Table<PosizioneSalvata>
  /** La tua riga di ogni classifica in cui compari ("La tua posizione"). */
  mie_posizioni!: Table<MiaPosizione>
  meta!: Table<Meta, string>

  constructor(nome = 'arco') {
    super(nome)
    this.version(1).stores({
      atleti: 'id',
      gare: 'codice, dal',
      inviti: 'gara_codice',
      partecipazioni: '[atleta_id+gara_codice+divisione], atleta_id, gara_codice',
      classifiche: '[gara_codice+categoria+ordine], gara_codice, atleta_id',
      ranking: '[atleta_id+tipo+divisione]',
      meta: 'chiave',
    })
    // Fase 5: classifiche complete e posizioni dell'atleta, scaricate a richiesta (non dalla sincronizzazione).
    this.version(2).stores({
      classifiche_ranking: '[tipo+divisione+classe+genere]',
      mie_posizioni: '[tipo+divisione+classe+genere]',
    })
    // Fase 6: l'allenamento si scrive anche sul telefono; `da_inviare` (1) segna le righe da mandare al server.
    this.version(3).stores({
      allenamento_giorni: '[atleta_id+giorno], atleta_id, giorno, da_inviare',
    })
    // Fase 6.3: le simulazioni di gara (segnapunti), scritte anche dal telefono.
    this.version(4).stores({
      simulazioni: 'id, atleta_id, giorno, da_inviare',
    })
    // Pulizia (11/11/2026): la vecchia tabella `ranking` non c'è più (le classifiche stanno in classifiche_ranking).
    this.version(5).stores({ ranking: null })
    // Fase 7: il ruolo allenatore (chi segue chi).
    this.version(6).stores({
      allenatori_atleti: '[allenatore_id+atleta_id], allenatore_id, atleta_id',
    })
    // Fase 3.5: il sondaggio "Partecipo / Non partecipo" delle gare.
    this.version(7).stores({
      sondaggi: 'gara_codice',
      risposte_sondaggio: '[gara_codice+atleta_id], gara_codice, atleta_id, da_inviare',
    })
    // App per l'orologio: le sessioni del contafrecce.
    this.version(8).stores({
      sessioni_frecce: 'id, [atleta_id+giorno]',
    })
    // Le sessioni del contafrecce si correggono dal telefono.
    this.version(9).stores({
      sessioni_frecce: 'id, [atleta_id+giorno], da_inviare',
    })
    // Piano di dicembre (F): le tacche del mirino, scritte anche dal telefono.
    this.version(10).stores({
      tacche_mirino: '[atleta_id+divisione+disciplina+distanza], atleta_id, da_inviare',
      posizioni_mirino: '[atleta_id+divisione+disciplina], atleta_id, da_inviare',
    })
  }

  /**
   * Una tabella sincronizzata vista come righe generiche: la usa solo il motore della sincronizzazione, che tratta
   * tutte le tabelle allo stesso modo (l'unico punto in cui il tipo delle righe si mette da parte).
   */
  tabella(nome: NomeTabella): Table<Riga> {
    return this[nome] as unknown as Table<Riga>
  }
}

/** Il database usato dall'app (uno solo per telefono). */
let predefinito: ArcoDb | null = null
export function dbPredefinito(): ArcoDb {
  predefinito ??= new ArcoDb()
  return predefinito
}

/** Toglie tutti i dati dal telefono (all'uscita): la copia non resta a chi non ha più l'accesso. */
export async function svuotaDb(db: ArcoDb): Promise<void> {
  const tabelle = [
    ...TABELLE.map((t) => db.tabella(t.nome)),
    db.meta,
    db.classifiche_ranking,
    db.mie_posizioni,
  ]
  await db.transaction('rw', tabelle, async () => {
    await Promise.all(tabelle.map((t) => t.clear()))
  })
}
