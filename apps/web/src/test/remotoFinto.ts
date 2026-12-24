import {
  sessioneCorreggibile,
  type GiornoAllenamento,
  type PosizioneMirino,
  type RispostaSondaggio,
  type SessioneFrecce,
  type Simulazione,
  type TaccaMirino,
} from '@arco/shared'
import type { Cambiamenti, Cursore, Remoto, RichiestaCambiamenti } from '../sync/remoto'
import {
  TABELLE,
  type DefinizioneTabella,
  type Eliminazione,
  type NomeTabella,
  type Riga,
} from '../sync/tabelle'

const valore = (x: unknown) => (typeof x === 'number' ? x : String(x))

/** Ordine delle righe come nel database: prima `aggiornato_il`, poi la chiave, colonna per colonna. */
function confronta(def: DefinizioneTabella, a: Riga, b: Riga): number {
  const differenza = Date.parse(String(a.aggiornato_il)) - Date.parse(String(b.aggiornato_il))
  if (differenza !== 0) return Math.sign(differenza)
  for (const c of def.chiave) {
    const x = valore(a[c])
    const y = valore(b[c])
    if (x < y) return -1
    if (x > y) return 1
  }
  return 0
}

const stessaChiave = (def: DefinizioneTabella, a: Riga, b: Riga) =>
  def.chiave.every((c) => a[c] === b[c])

function dopoIlCursore(def: DefinizioneTabella, riga: Riga, cursore: Cursore): boolean {
  if ('dal' in cursore) {
    return Date.parse(String(riga.aggiornato_il)) >= Date.parse(String(cursore.dal))
  }
  return confronta(def, riga, cursore) > 0
}

/**
 * Server finto per i test della sincronizzazione: tiene le righe in memoria, con `aggiornato_il` e il
 * registro delle eliminazioni, e risponde come la funzione del database `cambiamenti` (cursori, limite).
 */
export class RemotoFinto implements Remoto {
  righe: Record<NomeTabella, Riga[]> = {
    atleti: [],
    gare: [],
    inviti: [],
    partecipazioni: [],
    classifiche: [],
    allenatori_atleti: [],
    allenamento_giorni: [],
    simulazioni: [],
    sondaggi: [],
    risposte_sondaggio: [],
    sessioni_frecce: [],
    tacche_mirino: [],
    posizioni_mirino: [],
  }
  registro: Eliminazione[] = []
  /** Le richieste di novità ricevute, per controllare che non si scarichi più del necessario. */
  richieste: RichiestaCambiamenti[] = []
  /** Se impostato, la richiesta successiva fallisce con questo errore (rete assente). */
  errore: Error | null = null
  /** Chiamata dopo ogni scarico di righe (per cambiare i dati del server tra una pagina e l'altra). */
  dopoScarico: ((righe: Riga[]) => void) | null = null

  /**
   * L'atleta collegato: se impostato, come sul server vero (`allenamento_accessibile`) le righe private sono solo
   * le sue e quelle degli atleti che segue. Di base si vede tutto.
   */
  io: string | null = null

  private visibile(def: (typeof TABELLE)[number], riga: Riga) {
    if (this.io === null || !def.privata || riga.atleta_id === this.io) return true
    return this.righe.allenatori_atleti.some(
      (s) => s.allenatore_id === this.io && s.atleta_id === riga.atleta_id,
    )
  }

  private prossimoId = 1

  /** La versione minima dell'app che il server dice di volere (di base non la dice). */
  versioneMinima: string | undefined

  private controllaRete() {
    if (this.errore) throw this.errore
  }

  /** Inserisce o sostituisce una riga (come un salvataggio del server). */
  scrivi(tabella: NomeTabella, riga: Riga) {
    const def = TABELLE.find((t) => t.nome === tabella)!
    const elenco = this.righe[tabella]
    const posizione = elenco.findIndex((r) => stessaChiave(def, r, riga))
    if (posizione >= 0) elenco[posizione] = riga
    else elenco.push(riga)
  }

  /** Elimina una riga e lascia la traccia nel registro. */
  elimina(tabella: NomeTabella, chiave: Record<string, unknown>) {
    const def = TABELLE.find((t) => t.nome === tabella)!
    const i = this.righe[tabella].findIndex((r) => stessaChiave(def, r, chiave))
    if (i >= 0) this.righe[tabella].splice(i, 1)
    this.registro.push({ id: this.prossimoId++, tabella, chiave })
  }

  /**
   * Come la funzione del database `cambiamenti`: prima le eliminazioni, poi le righe di ogni tabella in ordine
   * (`aggiornato_il`, chiave), dopo il cursore, fino al limite complessivo.
   */
  async cambiamenti(richiesta: RichiestaCambiamenti): Promise<Cambiamenti> {
    this.controllaRete()
    this.richieste.push(JSON.parse(JSON.stringify(richiesta)) as RichiestaCambiamenti)
    const { cursori, eliminazione, limite } = richiesta
    let altro = false
    let eliminazioni: Eliminazione[] = []
    let ultima: number
    if (eliminazione === null) {
      ultima = this.registro.at(-1)?.id ?? 0
    } else {
      const nuove = this.registro.filter((e) => e.id > eliminazione)
      eliminazioni = nuove.slice(0, limite)
      altro = nuove.length > limite
      ultima = eliminazioni.at(-1)?.id ?? eliminazione
    }
    let resto = limite - eliminazioni.length
    const tabelle: Cambiamenti['tabelle'] = {}
    for (const def of TABELLE) {
      if (resto === 0) {
        altro = true
        break
      }
      const cursore = cursori[def.nome]
      const dopo = this.righe[def.nome]
        .filter((r) => this.visibile(def, r) && (!cursore || dopoIlCursore(def, r, cursore)))
        .sort((a, b) => confronta(def, a, b))
      const righe = dopo.slice(0, resto)
      if (dopo.length > resto) altro = true
      if (righe.length > 0) {
        const ultimaRiga = righe[righe.length - 1]!
        const colonne = ['aggiornato_il', ...def.chiave]
        tabelle[def.nome] = {
          righe,
          cursore: Object.fromEntries(colonne.map((c) => [c, ultimaRiga[c]])),
        }
      }
      resto -= righe.length
    }
    this.dopoScarico?.(Object.values(tabelle).flatMap((t) => t.righe))
    return {
      tabelle,
      eliminazioni,
      ultima_eliminazione: ultima,
      altro,
      ...(this.versioneMinima === undefined ? {} : { versione_minima: this.versioneMinima }),
    }
  }

  /** Le richieste di salvataggio dell'allenamento ricevute, nell'ordine. */
  salvataggi: GiornoAllenamento[] = []
  /** Le richieste di salvataggio delle simulazioni ricevute, nell'ordine. */
  salvataggiSimulazioni: Simulazione[] = []
  /** Le risposte ai sondaggi ricevute, nell'ordine. */
  salvataggiRisposte: RispostaSondaggio[] = []
  /** L'ora del server (per `aggiornato_il` delle righe scritte dal telefono). */
  orologio: () => number = Date.now

  /** Come il server vero: vince la modifica più recente; a parità resta quella già salvata. */
  private salvaPiuRecente(tabella: NomeTabella, riga: Riga & { modificato_il: string }): Riga {
    const def = TABELLE.find((t) => t.nome === tabella)!
    const esistente = this.righe[tabella].find((r) => stessaChiave(def, r, riga))
    if (
      esistente &&
      Date.parse(String(esistente.modificato_il)) >= Date.parse(riga.modificato_il)
    ) {
      return esistente
    }
    const nuova: Riga = { ...riga, aggiornato_il: new Date(this.orologio()).toISOString() }
    this.scrivi(tabella, nuova)
    return nuova
  }

  async salvaAllenamento(giorno: GiornoAllenamento): Promise<Riga> {
    this.controllaRete()
    this.salvataggi.push({ ...giorno })
    return this.salvaPiuRecente(
      'allenamento_giorni',
      giorno as unknown as Riga & { modificato_il: string },
    )
  }

  /** Come il server vero: si salva solo se il sondaggio è aperto; senza risposta restituisce `null`. */
  async salvaRisposta(risposta: RispostaSondaggio): Promise<Riga | null> {
    this.controllaRete()
    this.salvataggiRisposte.push({ ...risposta })
    const aperto = this.righe.sondaggi.some(
      (s) => s.gara_codice === risposta.gara_codice && s.aperto,
    )
    if (aperto)
      return this.salvaPiuRecente(
        'risposte_sondaggio',
        risposta as unknown as Riga & { modificato_il: string },
      )
    return (
      this.righe.risposte_sondaggio.find(
        (r) => r.gara_codice === risposta.gara_codice && r.atleta_id === risposta.atleta_id,
      ) ?? null
    )
  }

  async salvaSimulazione(simulazione: Simulazione): Promise<Riga> {
    this.controllaRete()
    this.salvataggiSimulazioni.push({ ...simulazione })
    // Come il server: finché la sta segnando l'orologio il telefono non la cambia.
    const esistente = this.righe.simulazioni.find((r) => r.id === simulazione.id)
    if (esistente?.padrone === 'orologio') return esistente
    return this.salvaPiuRecente(
      'simulazioni',
      simulazione as unknown as Riga & { modificato_il: string },
    )
  }

  /** Le tacche e le posizioni del mirino ricevute, nell'ordine. */
  salvataggiTacche: TaccaMirino[] = []
  salvataggiPosizioni: PosizioneMirino[] = []

  async salvaTacca(tacca: TaccaMirino): Promise<Riga> {
    this.controllaRete()
    this.salvataggiTacche.push({ ...tacca })
    return this.salvaPiuRecente(
      'tacche_mirino',
      tacca as unknown as Riga & { modificato_il: string },
    )
  }

  async salvaPosizioneMirino(posizione: PosizioneMirino): Promise<Riga> {
    this.controllaRete()
    this.salvataggiPosizioni.push({ ...posizione })
    return this.salvaPiuRecente(
      'posizioni_mirino',
      posizione as unknown as Riga & { modificato_il: string },
    )
  }

  /** Le correzioni delle sessioni del contafrecce ricevute, nell'ordine. */
  correzioniSessioni: SessioneFrecce[] = []

  /** Come `correggi_sessione_frecce`: solo chiuse o di un giorno passato; poi la sessione è del telefono. */
  async correggiSessione(sessione: SessioneFrecce): Promise<Riga | null> {
    this.controllaRete()
    this.correzioniSessioni.push({ ...sessione })
    const riga = this.righe.sessioni_frecce.find((r) => r.id === sessione.id)
    if (!riga) return null
    const oggi = new Date(this.orologio()).toISOString().slice(0, 10)
    if (!sessioneCorreggibile(riga as unknown as SessioneFrecce, oggi)) return riga
    if (Date.parse(String(riga.modificato_il)) >= Date.parse(sessione.modificato_il)) return riga
    const nuova: Riga = {
      ...riga,
      frecce: sessione.frecce,
      eliminata: sessione.eliminata,
      modificato_il: sessione.modificato_il,
      padrone: 'telefono',
      aggiornato_il: new Date(this.orologio()).toISOString(),
    }
    this.scrivi('sessioni_frecce', nuova)
    return nuova
  }

  /** Le simulazioni prese dal telefono ("Continua sul telefono"), nell'ordine. */
  simulazioniPrese: string[] = []

  /** Come `prendi_simulazione` del server: la simulazione passa al telefono (ripetibile). */
  async prendiSimulazione(id: string): Promise<Riga> {
    this.controllaRete()
    const riga = this.righe.simulazioni.find((r) => r.id === id)
    if (!riga) throw new Error('Accesso non valido')
    this.simulazioniPrese.push(id)
    if (riga.padrone !== 'orologio') return riga
    const nuova: Riga = {
      ...riga,
      padrone: 'telefono',
      aggiornato_il: new Date(this.orologio()).toISOString(),
    }
    this.scrivi('simulazioni', nuova)
    return nuova
  }
}
