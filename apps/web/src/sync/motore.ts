/**
 * Il motore della sincronizzazione (Fase 3.1): porta sul telefono le novità del server.
 * - Tutte le tabelle e le eliminazioni in una richiesta (funzione del database `cambiamenti`); se le novità
 *   sono tante, a pagine "dopo l'ultima riga ricevuta" (mai per posizione: nessuna riga saltata).
 * - Righe: si scaricano solo quelle cambiate dall'ultima volta (`aggiornato_il`), con un piccolo margine
 *   (si rileggono le ultime righe: scrivere due volte la stessa riga non fa danni).
 * - Eliminazioni: si leggono dal registro del server e si tolgono dalla copia, prima delle righe.
 * - Il primo giro scarica tutto. Un telefono fermo da troppo tempo riparte da zero: il registro delle
 *   eliminazioni non tiene tracce così vecchie.
 * Dati condivisi: solo dal server al telefono, mai il contrario.
 * Allenamento, simulazioni, sessioni del contafrecce, tacche del mirino (privati) e risposte ai sondaggi: nei due sensi. Prima si mandano al server le modifiche fatte sul telefono, poi si
 *   scaricano le novità; una riga con modifiche non ancora inviate non si sovrascrive mai con quella del
 *   server (al giro dopo il server sceglie la più recente).
 * Allenatori: iniziando a seguire un atleta si scarica anche il suo storico; smettendo, i suoi dati privati si
 *   tolgono dal telefono (vedi `allineaSeguiti`).
 */
import type {
  GiornoAllenamento,
  PosizioneMirino,
  RispostaSondaggio,
  SessioneFrecce,
  Simulazione,
  TaccaMirino,
} from '@arco/shared'
import { svuotaDb, type ArcoDb } from './db'
import type { Cambiamenti, Remoto, RichiestaCambiamenti } from './remoto'
import { chiaveDi, TABELLE, type DefinizioneTabella, type NomeTabella, type Riga } from './tabelle'

/** Quante righe al massimo (eliminazioni comprese) in una risposta del server: oltre, si richiama. */
export const LIMITE_RIGHE = 2000
/** Si rileggono le righe cambiate negli ultimi minuti prima dell'ultimo cursore (transazioni lente). */
export const MARGINE_MS = 2 * 60 * 1000
/** Oltre questi giorni senza sincronizzare si riparte da zero (il server tiene le tracce 60 giorni). */
export const GIORNI_MASSIMI_FERMO = 45

export interface EsitoSincronizzazione {
  /** Righe scritte nella copia. */
  righe: number
  /** Righe tolte dalla copia. */
  eliminate: number
  /** Il telefono era fermo da troppo tempo: è ripartito da zero. */
  daCapo: boolean
  /** Modifiche dell'allenamento mandate al server. */
  inviate: number
  /** La versione minima dell'app chiesta dal server, se l'ha detta. */
  versioneMinima: string | null
  /**
   * Il primo errore dell'invio (`null` = inviato tutto): le novità si sono scaricate lo stesso, le modifiche non
   * inviate restano sul telefono. Non è un'eccezione, così `versioneMinima` arriva comunque: un'app troppo vecchia
   * può non riuscire a inviare proprio perché deve aggiornarsi.
   */
  erroreInvio: unknown
}

const CHIAVE_ULTIMA = 'ultima'
const CHIAVE_ELIMINAZIONI = 'eliminazioni'
const chiaveCursore = (t: DefinizioneTabella) => `cursore:${t.nome}`
/** Quando si è scaricato tutto lo storico di un atleta seguito: `storico:<atleta>`. */
const PREFISSO_STORICO = 'storico:'

const PRIVATE = TABELLE.filter((t) => t.privata)

const leggiMeta = async (db: ArcoDb, chiave: string) => (await db.meta.get(chiave))?.valore
const scriviMeta = (db: ArcoDb, chiave: string, valore: number) => db.meta.put({ chiave, valore })

/** Quando è stata l'ultima sincronizzazione riuscita (ms), o `null` se non è mai successo. */
export async function ultimaSincronizzazione(db: ArcoDb): Promise<number | null> {
  return (await leggiMeta(db, CHIAVE_ULTIMA)) ?? null
}

/** Le tabelle che si scrivono anche dal telefono, e come si salva una riga sul server. */
const SCRIVIBILI: {
  nome: NomeTabella
  /** La riga che vale sul server; `null` = non c'è (la copia sul telefono si toglie). */
  salva: (remoto: Remoto, riga: Riga) => Promise<Riga | null>
}[] = [
  {
    nome: 'allenamento_giorni',
    salva: (remoto, riga) => remoto.salvaAllenamento(riga as unknown as GiornoAllenamento),
  },
  {
    nome: 'simulazioni',
    salva: (remoto, riga) => remoto.salvaSimulazione(riga as unknown as Simulazione),
  },
  {
    // La risposta a un sondaggio ormai chiuso non si salva: il server non ne ha, e il telefono la toglie.
    nome: 'risposte_sondaggio',
    salva: (remoto, riga) => remoto.salvaRisposta(riga as unknown as RispostaSondaggio),
  },
  {
    // La correzione di una sessione del contafrecce. Una sessione che non c'è più si toglie anche dal telefono.
    nome: 'sessioni_frecce',
    salva: (remoto, riga) => remoto.correggiSessione(riga as unknown as SessioneFrecce),
  },
  {
    nome: 'tacche_mirino',
    salva: (remoto, riga) => remoto.salvaTacca(riga as unknown as TaccaMirino),
  },
  {
    nome: 'posizioni_mirino',
    salva: (remoto, riga) => remoto.salvaPosizioneMirino(riga as unknown as PosizioneMirino),
  },
]

const eScrivibile = (nome: string) => SCRIVIBILI.some((s) => s.nome === nome)

/** Quante righe scritte sul telefono, di qualsiasi tipo, non sono ancora arrivate al server. */
export async function contaDaInviare(db: ArcoDb): Promise<number> {
  const conti = await Promise.all(
    SCRIVIBILI.map(({ nome }) => db.tabella(nome).where('da_inviare').equals(1).count()),
  )
  return conti.reduce((totale, n) => totale + n, 0)
}

/**
 * Manda al server le modifiche fatte sul telefono (allenamento, simulazioni): una riga alla volta. Il server
 * fa vincere la modifica più recente e restituisce la riga che vale: il telefono la tiene com'è. Se la riga
 * è stata modificata di nuovo mentre si inviava, resta quella locale (e si invia al giro dopo).
 * Se un invio fallisce si prosegue con gli altri e l'errore si segnala alla fine.
 */
async function inviaModifiche(
  remoto: Remoto,
  db: ArcoDb,
): Promise<{ inviate: number; errore: unknown }> {
  let inviate = 0
  let errore: unknown = null
  for (const { nome, salva } of SCRIVIBILI) {
    const def = TABELLE.find((t) => t.nome === nome)!
    const tabella = db.tabella(nome)
    const sporche = await tabella.where('da_inviare').equals(1).toArray()
    for (const riga of sporche) {
      // Il server non riceve il segno interno "da_inviare".
      const dati = { ...riga }
      delete dati.da_inviare
      try {
        const vincente = await salva(remoto, dati)
        await db.transaction('rw', tabella, async () => {
          const chiave = chiaveDi(def, riga) as string
          const attuale = await tabella.get(chiave)
          if (!attuale || attuale.modificato_il !== riga.modificato_il) return
          if (vincente) await tabella.put(vincente)
          else await tabella.delete(chiave)
        })
        inviate++
      } catch (e) {
        errore ??= e
      }
    }
  }
  return { inviate, errore }
}

/**
 * Solo l'invio delle modifiche fatte sul telefono, senza scaricare le novità (dopo una modifica locale).
 * Restituisce quante righe sono state inviate; se un invio fallisce lo segnala alla fine, dopo aver provato
 * le altre. Non tocca "ultimo aggiornamento": quello cambia solo con un giro completo.
 */
export async function inviaSoloModifiche(remoto: Remoto, db: ArcoDb): Promise<number> {
  const { inviate, errore } = await inviaModifiche(remoto, db)
  if (errore !== null) throw errore
  return inviate
}

/**
 * Scarica le novità di tutte le tabelle e le eliminazioni: una richiesta (o poche, se le novità sono tante).
 * - Il segnalibro di ogni tabella (`cursore:<tabella>`) è l'istante dell'ultima riga ricevuta, come nelle
 *   versioni dell'app che scaricavano una tabella alla volta: un telefono aggiornato riparte da lì, senza
 *   ricominciare da zero. All'inizio di un giro si chiede da quell'istante meno il margine.
 * - Tra una pagina e l'altra dello stesso giro si rimanda il cursore del server ("dopo l'ultima riga ricevuta").
 * - Ogni risposta si scrive tutta insieme (eliminazioni, poi righe, poi segnalibri), o niente se chi ha
 *   chiesto la sincronizzazione non c'è più.
 */
async function scaricaNovita(
  remoto: Remoto,
  db: ArcoDb,
  fermato: () => boolean,
  /** Le tabelle da scaricare tutte, come se non ci fosse il segnalibro. */
  dallInizio: readonly DefinizioneTabella[] = [],
): Promise<{ righe: number; eliminate: number; versioneMinima: string | null }> {
  const cursori: RichiestaCambiamenti['cursori'] = {}
  for (const def of TABELLE) {
    if (dallInizio.includes(def)) continue
    const istante = await leggiMeta(db, chiaveCursore(def))
    if (istante !== undefined)
      cursori[def.nome] = { dal: new Date(istante - MARGINE_MS).toISOString() }
  }
  // Senza segnalibro delle eliminazioni è il primo giro: niente da togliere, il server dice fin dove arriva.
  let eliminazione = (await leggiMeta(db, CHIAVE_ELIMINAZIONI)) ?? null
  let righe = 0
  let eliminate = 0
  let versioneMinima: string | null = null
  for (;;) {
    const risposta = await remoto.cambiamenti({ cursori, eliminazione, limite: LIMITE_RIGHE })
    // Chiusa l'app (o la schermata) nel frattempo: non si scrive più niente.
    if (fermato()) break
    versioneMinima = risposta.versione_minima ?? versioneMinima
    const scritte = await applicaRisposta(db, risposta, eliminazione)
    righe += scritte.righe
    eliminate += scritte.eliminate
    if (!risposta.altro) break
    for (const def of TABELLE) {
      const pagina = risposta.tabelle[def.nome]
      if (pagina) cursori[def.nome] = pagina.cursore
    }
    eliminazione = risposta.ultima_eliminazione
  }
  return { righe, eliminate, versioneMinima }
}

/** Scrive una risposta del server nella copia: prima le eliminazioni, poi le righe, poi i segnalibri. */
async function applicaRisposta(
  db: ArcoDb,
  risposta: Cambiamenti,
  /** Il segnalibro delle eliminazioni prima di questa risposta (`null` = primo giro). */
  eliminazione: number | null,
): Promise<{ righe: number; eliminate: number }> {
  const vuota =
    risposta.eliminazioni.length === 0 &&
    Object.values(risposta.tabelle).every((t) => t.righe.length === 0)
  // Niente di nuovo (il caso più comune): non c'è niente da scrivere.
  if (vuota && risposta.ultima_eliminazione === eliminazione) return { righe: 0, eliminate: 0 }
  const tabelle = [...TABELLE.map((t) => db.tabella(t.nome)), db.meta]
  return db.transaction('rw', tabelle, async () => {
    let eliminate = 0
    // Prima le eliminazioni: una riga eliminata e riscritta torna com'è sul server.
    for (const def of TABELLE) {
      const chiavi = risposta.eliminazioni
        .filter((e) => e.tabella === def.nome)
        .map((e) => chiaveDi(def, e.chiave) as string)
      if (chiavi.length > 0) await db.tabella(def.nome).bulkDelete(chiavi)
      eliminate += chiavi.length
    }
    let righe = 0
    for (const def of TABELLE) {
      const pagina = risposta.tabelle[def.nome]?.righe ?? []
      if (pagina.length === 0) continue
      await db.tabella(def.nome).bulkPut(await senzaModificheLocali(db, def, pagina))
      righe += pagina.length
      // Il segnalibro: l'istante della riga più recente ricevuta.
      const quando = pagina.reduce((massimo, r) => {
        const t = Date.parse(String(r.aggiornato_il))
        return t > massimo ? t : massimo
      }, -Infinity)
      const prima = await leggiMeta(db, chiaveCursore(def))
      if (Number.isFinite(quando) && (prima === undefined || quando > prima)) {
        await scriviMeta(db, chiaveCursore(def), quando)
      }
    }
    await scriviMeta(db, CHIAVE_ELIMINAZIONI, risposta.ultima_eliminazione)
    return { righe, eliminate }
  })
}

/** Le righe del server da scrivere: quelle con modifiche locali non ancora inviate restano come sono. */
async function senzaModificheLocali(
  db: ArcoDb,
  def: DefinizioneTabella,
  righe: Riga[],
): Promise<Riga[]> {
  if (!eScrivibile(def.nome)) return righe
  const locali = await db.tabella(def.nome).bulkGet(righe.map((r) => chiaveDi(def, r) as string))
  return righe.filter((_, i) => !locali[i]?.da_inviare)
}

/**
 * I dati privati seguono chi si segue (Fase 7). Il server li fa vedere all'allenatore da quando inizia a seguire un
 * atleta, ma le righe già scritte hanno una data più vecchia del segnalibro e da sole non arriverebbero; e quando
 * smette di seguirlo non sono eliminate, quindi resterebbero sul telefono.
 * Toglie le righe private di chi non è né l'atleta collegato né un atleta che segue, anche se da inviare (il server
 * le rifiuterebbe sempre). Restituisce gli atleti seguiti di cui manca ancora lo storico.
 */
async function allineaSeguiti(db: ArcoDb, io: string): Promise<string[]> {
  const tabelle = PRIVATE.map((t) => db.tabella(t.nome))
  return db.transaction('rw', [...tabelle, db.allenatori_atleti, db.meta], async () => {
    const seguiti = (await db.allenatori_atleti.where('allenatore_id').equals(io).toArray()).map(
      (s) => s.atleta_id,
    )
    const visibili = new Set<unknown>([io, ...seguiti])
    for (const tabella of tabelle) {
      const estranee = await tabella.filter((r) => !visibili.has(r.atleta_id)).primaryKeys()
      if (estranee.length > 0) await tabella.bulkDelete(estranee)
    }
    // Chi non si segue più: se si ricomincia, lo storico va scaricato di nuovo.
    const scaricati = (await db.meta
      .where('chiave')
      .startsWith(PREFISSO_STORICO)
      .primaryKeys()) as string[]
    const attuali = new Set(seguiti.map((id) => PREFISSO_STORICO + id))
    const vecchi = scaricati.filter((chiave) => !attuali.has(chiave))
    if (vecchi.length > 0) await db.meta.bulkDelete(vecchi)
    return seguiti.filter((id) => !scaricati.includes(PREFISSO_STORICO + id))
  })
}

/**
 * Un giro completo: invio delle modifiche, poi scarico delle novità. Se non si riesce a scaricare lancia l'errore;
 * se non riesce solo un invio lo riporta in `erroreInvio`.
 */
export async function sincronizza(
  remoto: Remoto,
  db: ArcoDb,
  adesso: () => number = Date.now,
  /** Vero quando chi ha chiesto la sincronizzazione non c'è più: da lì non si scrive più niente. */
  fermato: () => boolean = () => false,
  /** L'atleta collegato (id); `null` = non si sa ancora: i dati di chi si segue non si toccano. */
  io: string | null = null,
): Promise<EsitoSincronizzazione> {
  // Prima le modifiche fatte sul telefono (anche dopo tanto tempo: non si perdono mai).
  const invio = await inviaModifiche(remoto, db)
  const ultima = await leggiMeta(db, CHIAVE_ULTIMA)
  const daCapo =
    ultima !== undefined &&
    invio.errore === null &&
    adesso() - ultima > GIORNI_MASSIMI_FERMO * 86_400_000
  if (daCapo) await svuotaDb(db)

  // Senza segnalibri delle tabelle private arriva già tutto, anche lo storico di chi si segue.
  const segnalibri = await db.meta.bulkGet(PRIVATE.map(chiaveCursore))
  const storicoCompreso = segnalibri.every((s) => s === undefined)
  let { righe, eliminate, versioneMinima } = await scaricaNovita(remoto, db, fermato)
  if (io !== null && !fermato()) {
    const senzaStorico = await allineaSeguiti(db, io)
    if (senzaStorico.length > 0 && !storicoCompreso) {
      const storico = await scaricaNovita(remoto, db, fermato, PRIVATE)
      righe += storico.righe
      eliminate += storico.eliminate
      versioneMinima = storico.versioneMinima ?? versioneMinima
    }
    if (!fermato()) {
      await db.meta.bulkPut(
        senzaStorico.map((id) => ({ chiave: PREFISSO_STORICO + id, valore: adesso() })),
      )
    }
  }
  if (!fermato()) await scriviMeta(db, CHIAVE_ULTIMA, adesso())
  return {
    righe,
    eliminate,
    daCapo,
    inviate: invio.inviate,
    versioneMinima,
    erroreInvio: invio.errore,
  }
}
