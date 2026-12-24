import { beforeEach, describe, expect, it } from 'vitest'
import { RemotoFinto } from '../test/remotoFinto'
import { ArcoDb, svuotaDb } from './db'
import {
  contaDaInviare,
  GIORNI_MASSIMI_FERMO,
  inviaSoloModifiche,
  LIMITE_RIGHE,
  MARGINE_MS,
  sincronizza,
  ultimaSincronizzazione,
} from './motore'
import type { GiornoSalvato } from './righe'
import { TABELLE, type Riga } from './tabelle'

const ORA = Date.parse('2026-11-10T10:00:00Z')
const adesso = () => ORA
const quando = (minutiFa: number) => new Date(ORA - minutiFa * 60_000).toISOString()

const gara = (codice: string, minutiFa = 600, localita = 'Gubbio (PG)') => ({
  codice,
  dal: '2026-10-24',
  localita,
  aggiornato_il: quando(minutiFa),
})

const CATEGORIA = 'Arco Ricurvo - Senior Maschile'

let remoto: RemotoFinto
let db: ArcoDb
let contatore = 0

beforeEach(() => {
  remoto = new RemotoFinto()
  // Un database nuovo per ogni test (fake-indexeddb tiene i dati in memoria).
  db = new ArcoDb(`prova-${contatore++}`)
})

describe('primo giro', () => {
  it('scarica tutto e ricorda fino a dove è arrivato', async () => {
    remoto.scrivi('gare', gara('R1'))
    remoto.scrivi('gare', gara('R2', 300))
    remoto.scrivi('atleti', { id: 'a1', nome: 'Anna', aggiornato_il: quando(500) })
    remoto.scrivi('classifiche', {
      gara_codice: 'R1',
      categoria: CATEGORIA,
      ordine: 1,
      aggiornato_il: quando(500),
    })
    remoto.scrivi('partecipazioni', {
      atleta_id: 'a1',
      gara_codice: 'R1',
      divisione: 'OL',
      aggiornato_il: quando(500),
    })

    expect(await sincronizza(remoto, db, adesso)).toEqual({
      righe: 5,
      eliminate: 0,
      daCapo: false,
      inviate: 0,
      versioneMinima: null,
      erroreInvio: null,
    })
    expect(await db.gare.count()).toBe(2)
    expect((await db.atleti.get('a1'))?.nome).toBe('Anna')
    expect(await db.classifiche.get(['R1', CATEGORIA, 1])).toBeDefined()
    expect(await db.partecipazioni.get(['a1', 'R1', 'OL'])).toBeDefined()
    expect(await ultimaSincronizzazione(db)).toBe(ORA)
  })

  it('se chi l’ha chiesta non c’è più (app chiusa) non scrive più niente sul telefono', async () => {
    remoto.scrivi('gare', gara('R1'))
    await sincronizza(remoto, db, adesso, () => true)
    expect(await db.gare.count()).toBe(0)
    expect(await ultimaSincronizzazione(db)).toBeNull()
  })

  it('tutte le tabelle in una richiesta sola', async () => {
    remoto.scrivi('gare', gara('R1'))
    remoto.scrivi('atleti', { id: 'a1', nome: 'Anna', aggiornato_il: quando(500) })
    await sincronizza(remoto, db, adesso)
    expect(remoto.richieste).toEqual([{ cursori: {}, eliminazione: null, limite: LIMITE_RIGHE }])
  })

  it('se chi l’ha chiesta smette a metà, non scrive le pagine dopo né l’ultima sincronizzazione', async () => {
    for (let i = 0; i < LIMITE_RIGHE + 500; i++) {
      remoto.scrivi('gare', gara(`R${String(i).padStart(5, '0')}`, 3000 - i))
    }
    // Fermo subito dopo aver scritto la prima pagina.
    let controlli = 0
    await sincronizza(remoto, db, adesso, () => ++controlli > 1)
    expect(await db.gare.count()).toBe(LIMITE_RIGHE)
    // La pagina scritta ha il suo segnalibro (righe e segnalibro si scrivono insieme).
    expect((await db.meta.get('cursore:gare'))?.valore).toBe(
      Date.parse(quando(3000 - LIMITE_RIGHE + 1)),
    )
    expect(await ultimaSincronizzazione(db)).toBeNull()

    // Il giro dopo riprende da lì e arriva in fondo.
    await sincronizza(remoto, db, adesso)
    expect(await db.gare.count()).toBe(LIMITE_RIGHE + 500)
  })

  it('non applica le vecchie eliminazioni: la copia è vuota, parte dall’ultima', async () => {
    remoto.scrivi('gare', gara('R1'))
    remoto.elimina('gare', { codice: 'R0' })
    await sincronizza(remoto, db, adesso)
    expect(remoto.richieste.map((r) => r.eliminazione)).toEqual([null])
    expect((await db.meta.get('eliminazioni'))?.valore).toBe(1)
    // Il giro dopo chiede solo le eliminazioni successive.
    await sincronizza(remoto, db, adesso)
    expect(remoto.richieste[1]?.eliminazione).toBe(1)
  })

  it('tante novità: a pagine, finché il server dice che c’è altro', async () => {
    for (let i = 0; i < 2 * LIMITE_RIGHE + 500; i++) {
      remoto.scrivi('gare', gara(`R${String(i).padStart(5, '0')}`, 600 - (i % 50)))
    }
    expect((await sincronizza(remoto, db, adesso)).righe).toBe(2 * LIMITE_RIGHE + 500)
    expect(await db.gare.count()).toBe(2 * LIMITE_RIGHE + 500)
    expect(remoto.richieste).toHaveLength(3)
    // Dalla seconda pagina si chiede "dopo l'ultima riga ricevuta", con la sua chiave.
    expect(remoto.richieste[1]?.cursori.gare).toHaveProperty('codice')
  })

  it('righe con lo stesso aggiornato_il divise tra due pagine: tutte, una volta sola', async () => {
    for (let i = 0; i < LIMITE_RIGHE + 10; i++) {
      remoto.scrivi('classifiche', {
        gara_codice: 'R1',
        categoria: CATEGORIA,
        ordine: i + 1,
        aggiornato_il: quando(100),
      })
    }
    expect((await sincronizza(remoto, db, adesso)).righe).toBe(LIMITE_RIGHE + 10)
    expect(await db.classifiche.count()).toBe(LIMITE_RIGHE + 10)
    expect(remoto.richieste).toHaveLength(2)
  })

  it('non salta righe se il server ne elimina alcune tra una pagina e l’altra', async () => {
    // 2.500 gare, ognuna un minuto più recente della precedente (più vecchie del margine di 2 minuti).
    const codice = (i: number) => `R${String(i).padStart(5, '0')}`
    for (let i = 0; i < 2500; i++) remoto.scrivi('gare', gara(codice(i), 3000 - i))
    // Dopo la prima pagina di gare il server ne elimina dieci tra le prime (es. una classifica sostituita).
    let fatto = false
    remoto.dopoScarico = (righe) => {
      if (fatto || !righe.some((r) => 'codice' in r)) return
      fatto = true
      for (let i = 0; i < 10; i++) remoto.elimina('gare', { codice: codice(i) })
    }
    await sincronizza(remoto, db, adesso)
    await sincronizza(remoto, db, adesso)
    expect(await db.gare.count()).toBe(2490)
    for (let i = 10; i < 2500; i++) expect(await db.gare.get(codice(i))).toBeDefined()
  })

  it('una tabella vuota non lascia un cursore', async () => {
    await sincronizza(remoto, db, adesso)
    expect(await db.meta.get('cursore:gare')).toBeUndefined()
  })
})

describe('giri successivi', () => {
  beforeEach(async () => {
    remoto.scrivi('gare', gara('R1'))
    remoto.scrivi('gare', gara('R2', 300))
    await sincronizza(remoto, db, adesso)
    remoto.richieste = []
  })

  it('senza novità: una richiesta, che rilegge solo l’ultima riga (il margine di sicurezza)', async () => {
    // L'ultima riga rientra nel margine dei 2 minuti: si riscrive uguale, senza danni.
    expect(await sincronizza(remoto, db, adesso)).toEqual({
      righe: 1,
      eliminate: 0,
      daCapo: false,
      inviate: 0,
      versioneMinima: null,
      erroreInvio: null,
    })
    expect(await db.gare.count()).toBe(2)
    const dal = new Date(ORA - 300 * 60_000 - MARGINE_MS).toISOString()
    expect(remoto.richieste).toEqual([
      { cursori: { gare: { dal } }, eliminazione: 0, limite: LIMITE_RIGHE },
    ])
  })

  it('i segnalibri delle versioni vecchie dell’app valgono: si riparte da lì, non da zero', async () => {
    // Un telefono che scaricava una tabella alla volta: per ogni tabella solo l'istante dell'ultima riga.
    const vecchio = new ArcoDb(`prova-${contatore++}`)
    await vecchio.tabella('gare').put(gara('R1'))
    await vecchio.meta.bulkPut([
      { chiave: 'cursore:gare', valore: Date.parse(quando(600)) },
      { chiave: 'eliminazioni', valore: 0 },
      { chiave: 'ultima', valore: ORA - 60_000 },
    ])
    remoto.richieste = []
    const esito = await sincronizza(remoto, vecchio, adesso)
    expect(esito.daCapo).toBe(false)
    expect(remoto.richieste).toEqual([
      {
        cursori: { gare: { dal: new Date(Date.parse(quando(600)) - MARGINE_MS).toISOString() } },
        eliminazione: 0,
        limite: LIMITE_RIGHE,
      },
    ])
    // Arriva solo la novità (R2), più la riga del margine già presente (R1): niente da capo.
    expect(esito.righe).toBe(2)
    expect(await vecchio.gare.count()).toBe(2)
  })

  it('le eliminazioni vengono prima delle righe, anche quando sono più del limite', async () => {
    // Gli inviti: una tabella senza indici in più, così il database finto del telefono resta veloce.
    const codice = (i: number) => `R${String(i).padStart(5, '0')}`
    for (let i = 0; i < LIMITE_RIGHE + 5; i++) {
      remoto.righe.inviti.push({ gara_codice: codice(i), aggiornato_il: quando(200) })
    }
    await sincronizza(remoto, db, adesso)
    for (let i = 0; i < LIMITE_RIGHE + 5; i++) remoto.elimina('inviti', { gara_codice: codice(i) })
    // Un invito eliminato e poi riscritto: deve restare.
    remoto.scrivi('inviti', { gara_codice: codice(0), aggiornato_il: quando(1) })
    remoto.richieste = []
    expect(await sincronizza(remoto, db, adesso)).toMatchObject({ eliminate: LIMITE_RIGHE + 5 })
    expect(remoto.richieste).toHaveLength(2)
    expect(await db.inviti.toArray()).toEqual([expect.objectContaining({ gara_codice: codice(0) })])
  })

  it('scarica solo le righe nuove o cambiate', async () => {
    remoto.scrivi('gare', gara('R2', 10, 'Terni (TR)'))
    remoto.scrivi('gare', gara('R3', 5))
    expect(await sincronizza(remoto, db, adesso)).toMatchObject({ righe: 2 })
    expect((await db.gare.get('R2'))?.localita).toBe('Terni (TR)')
    expect(await db.gare.count()).toBe(3)
  })

  it('rilegge anche una riga scritta "in ritardo" poco prima del cursore', async () => {
    // Transazione lunga: la riga porta una data di 1 minuto prima dell'ultima riga già scaricata.
    remoto.scrivi('gare', gara('R4', 301))
    await sincronizza(remoto, db, adesso)
    expect(await db.gare.get('R4')).toBeDefined()
  })

  it('toglie dalla copia le righe eliminate dal server', async () => {
    remoto.elimina('gare', { codice: 'R1' })
    expect(await sincronizza(remoto, db, adesso)).toMatchObject({ eliminate: 1 })
    expect(await db.gare.get('R1')).toBeUndefined()
    expect(await db.gare.get('R2')).toBeDefined()
    // La stessa eliminazione non si riapplica.
    remoto.richieste = []
    await sincronizza(remoto, db, adesso)
    expect(remoto.richieste.map((r) => r.eliminazione)).toEqual([1])
  })

  it('toglie anche le righe con chiave composta', async () => {
    remoto.scrivi('classifiche', {
      gara_codice: 'R2',
      categoria: 'C',
      ordine: 1,
      aggiornato_il: quando(250),
    })
    remoto.scrivi('classifiche', {
      gara_codice: 'R2',
      categoria: 'C',
      ordine: 2,
      aggiornato_il: quando(250),
    })
    await sincronizza(remoto, db, adesso)
    remoto.elimina('classifiche', { gara_codice: 'R2', categoria: 'C', ordine: 1 })
    await sincronizza(remoto, db, adesso)
    expect(await db.classifiche.count()).toBe(1)
    expect(await db.classifiche.get(['R2', 'C', 2])).toBeDefined()
  })

  it('una classifica sostituita (eliminata e riscritta) resta com’è sul server', async () => {
    const riga = (totale: number, minutiFa: number) => ({
      gara_codice: 'R2',
      categoria: 'C',
      ordine: 1,
      totale,
      aggiornato_il: quando(minutiFa),
    })
    remoto.scrivi('classifiche', riga(500, 250))
    await sincronizza(remoto, db, adesso)
    // Il server la sostituisce: elimina la riga e la riscrive con un totale diverso.
    remoto.elimina('classifiche', { gara_codice: 'R2', categoria: 'C', ordine: 1 })
    remoto.scrivi('classifiche', riga(520, 1))
    await sincronizza(remoto, db, adesso)
    expect((await db.classifiche.get(['R2', 'C', 1]))?.totale).toBe(520)
  })

  it('ignora le eliminazioni di tabelle che non conosce', async () => {
    remoto.registro.push({ id: 99, tabella: 'altra', chiave: { x: 1 } })
    expect(await sincronizza(remoto, db, adesso)).toMatchObject({ eliminate: 0 })
    expect((await db.meta.get('eliminazioni'))?.valore).toBe(99)
  })
})

describe('telefono fermo e problemi di rete', () => {
  it('fermo da troppo tempo: riparte da zero', async () => {
    remoto.scrivi('gare', gara('R1'))
    await sincronizza(remoto, db, adesso)
    // Sul server la gara R1 è stata eliminata e la traccia è già stata ripulita (più di 60 giorni).
    remoto.righe.gare = []
    remoto.scrivi('gare', gara('R9'))
    const dopo = () => ORA + (GIORNI_MASSIMI_FERMO + 1) * 86_400_000
    expect(await sincronizza(remoto, db, dopo)).toMatchObject({ daCapo: true, righe: 1 })
    expect(await db.gare.toArray()).toHaveLength(1)
    expect(await db.gare.get('R9')).toBeDefined()
  })

  it('fermo da poco: continua normalmente', async () => {
    await sincronizza(remoto, db, adesso)
    const dopo = () => ORA + (GIORNI_MASSIMI_FERMO - 1) * 86_400_000
    expect((await sincronizza(remoto, db, dopo)).daCapo).toBe(false)
  })

  it('senza rete lancia l’errore e non segna la sincronizzazione come riuscita', async () => {
    remoto.scrivi('gare', gara('R1'))
    remoto.errore = new TypeError('rete assente')
    await expect(sincronizza(remoto, db, adesso)).rejects.toThrow('rete assente')
    expect(await ultimaSincronizzazione(db)).toBeNull()

    // Appena torna la rete si riparte, e il primo giro scarica tutto.
    remoto.errore = null
    expect((await sincronizza(remoto, db, adesso)).righe).toBe(1)
  })

  it('svuota la copia (uscita dal telefono)', async () => {
    remoto.scrivi('gare', gara('R1'))
    await sincronizza(remoto, db, adesso)
    await svuotaDb(db)
    expect(await db.gare.count()).toBe(0)
    expect(await ultimaSincronizzazione(db)).toBeNull()
  })
})

describe('contafrecce dell’orologio: dal server al telefono', () => {
  const sessione = (id: string, frecce: number, minutiFa = 30) => ({
    id,
    atleta_id: 'a1',
    giorno: '2026-11-10',
    frecce,
    arco: 'OL',
    iniziata_il: quando(120),
    modificato_il: quando(minutiFa),
    eliminata: false,
    aggiornato_il: quando(minutiFa),
  })

  it('arriva nello stesso giro delle altre tabelle, si aggiorna e si elimina', async () => {
    remoto.scrivi('gare', gara('R1'))
    remoto.scrivi('sessioni_frecce', sessione('s1', 40))
    await sincronizza(remoto, db, adesso)
    expect(remoto.richieste).toHaveLength(1)
    expect((await db.sessioni_frecce.get('s1'))?.frecce).toBe(40)

    remoto.scrivi('sessioni_frecce', sessione('s1', 90, 1))
    await sincronizza(remoto, db, adesso)
    expect((await db.sessioni_frecce.get('s1'))?.frecce).toBe(90)

    remoto.elimina('sessioni_frecce', { id: 's1' })
    await sincronizza(remoto, db, adesso)
    expect(await db.sessioni_frecce.count()).toBe(0)
  })

  it('senza correzioni non si manda niente, e all’uscita si toglie dal telefono', async () => {
    remoto.scrivi('sessioni_frecce', sessione('s1', 40))
    await sincronizza(remoto, db, adesso)
    expect(await inviaSoloModifiche(remoto, db)).toBe(0)
    await svuotaDb(db)
    expect(await db.sessioni_frecce.count()).toBe(0)
  })

  /** La correzione fatta sul telefono, ancora da inviare. */
  const correggi = async (frecce: number) => {
    const riga = (await db.sessioni_frecce.get('s1'))!
    await db.sessioni_frecce.put({ ...riga, frecce, modificato_il: quando(0), da_inviare: 1 })
  }

  it('la correzione di una sessione chiusa va al server; la copia tiene la riga che vale', async () => {
    remoto.scrivi('sessioni_frecce', { ...sessione('s1', 40), chiusa: true })
    await sincronizza(remoto, db, adesso)
    await correggi(33)
    // Intanto il server ha la riga di prima: non copre la correzione non ancora inviata.
    expect(await inviaSoloModifiche(remoto, db)).toBe(1)
    expect(remoto.correzioniSessioni).toHaveLength(1)
    expect(remoto.correzioniSessioni[0]).not.toHaveProperty('da_inviare')
    const salvata = (await db.sessioni_frecce.get('s1'))!
    expect(salvata).toMatchObject({ frecce: 33, padrone: 'telefono' })
    expect(salvata.da_inviare).toBeUndefined()
  })

  it('senza rete la correzione resta sul telefono e parte dopo', async () => {
    remoto.scrivi('sessioni_frecce', { ...sessione('s1', 40), chiusa: true })
    await sincronizza(remoto, db, adesso)
    await correggi(33)
    remoto.errore = new Error('offline')
    await expect(sincronizza(remoto, db, adesso)).rejects.toThrow('offline')
    expect(await db.sessioni_frecce.get('s1')).toMatchObject({ frecce: 33, da_inviare: 1 })
    remoto.errore = null
    await sincronizza(remoto, db, adesso)
    expect(remoto.righe.sessioni_frecce[0]).toMatchObject({ frecce: 33 })
  })

  it('se il server non la lascia correggere torna la sua riga; se non c’è più si toglie', async () => {
    remoto.scrivi('sessioni_frecce', { ...sessione('s1', 40), giorno: '2999-01-01' })
    await sincronizza(remoto, db, adesso)
    await correggi(33)
    await inviaSoloModifiche(remoto, db)
    expect(await db.sessioni_frecce.get('s1')).toMatchObject({ frecce: 40 })

    await correggi(33)
    remoto.righe.sessioni_frecce.length = 0
    await inviaSoloModifiche(remoto, db)
    expect(await db.sessioni_frecce.count()).toBe(0)
  })
})

describe('allenamento: nei due sensi', () => {
  const ATLETA = '10000000-0000-0000-0000-00000000000b'
  const riga = (giorno: string, dati: Record<string, unknown> = {}) => ({
    atleta_id: ATLETA,
    giorno,
    programma: '',
    fatto: false,
    frecce_libere: 0,
    nota: '',
    modificato_il: quando(600),
    ...dati,
  })
  /** Una modifica fatta sul telefono, in attesa di essere inviata. */
  const locale = (giorno: string, dati: Record<string, unknown> = {}) =>
    db.allenamento_giorni.put({ ...riga(giorno, dati), da_inviare: 1 })
  const chiave = (giorno: string): [string, string] => [ATLETA, giorno]

  beforeEach(() => {
    remoto.orologio = () => ORA
  })

  it('le modifiche fatte sul telefono vanno al server, che le conferma', async () => {
    await locale('2026-11-10', { programma: '60 frecce a 18 m', modificato_il: quando(5) })
    const esito = await sincronizza(remoto, db, adesso)
    expect(esito.inviate).toBe(1)
    expect(remoto.salvataggi).toHaveLength(1)
    // Il server non riceve il segno interno "da_inviare".
    expect(remoto.salvataggi[0]).not.toHaveProperty('da_inviare')
    const sulServer = remoto.righe.allenamento_giorni[0]!
    expect(sulServer).toMatchObject({
      programma: '60 frecce a 18 m',
      aggiornato_il: new Date(ORA).toISOString(),
    })
    // Sul telefono la riga non è più "da inviare" e ha la data del server.
    const salvata = (await db.allenamento_giorni.get(chiave('2026-11-10')))!
    expect(salvata.da_inviare).toBeUndefined()
    expect(salvata.aggiornato_il).toBe(new Date(ORA).toISOString())
  })

  it('niente da inviare: nessuna richiesta di salvataggio', async () => {
    remoto.scrivi('allenamento_giorni', riga('2026-11-10', { aggiornato_il: quando(500) }))
    await sincronizza(remoto, db, adesso)
    expect(remoto.salvataggi).toEqual([])
    expect((await db.allenamento_giorni.toArray()).length).toBe(1)
  })

  it('scarica l’allenamento scritto da un altro telefono', async () => {
    remoto.scrivi(
      'allenamento_giorni',
      riga('2026-11-11', { programma: 'riposo', aggiornato_il: quando(30) }),
    )
    await sincronizza(remoto, db, adesso)
    expect((await db.allenamento_giorni.get(chiave('2026-11-11')))?.programma).toBe('riposo')
  })

  it('vince la modifica più recente: se il server ne ha una più recente, il telefono si adegua', async () => {
    remoto.scrivi(
      'allenamento_giorni',
      riga('2026-11-10', {
        programma: 'dal telefono 2',
        modificato_il: quando(1),
        aggiornato_il: quando(1),
      }),
    )
    await locale('2026-11-10', { programma: 'dal telefono 1', modificato_il: quando(10) })
    await sincronizza(remoto, db, adesso)
    expect((await db.allenamento_giorni.get(chiave('2026-11-10')))?.programma).toBe(
      'dal telefono 2',
    )
  })

  it('vince la modifica più recente: se è quella del telefono, il server si adegua', async () => {
    remoto.scrivi(
      'allenamento_giorni',
      riga('2026-11-10', {
        programma: 'vecchia',
        modificato_il: quando(100),
        aggiornato_il: quando(100),
      }),
    )
    await locale('2026-11-10', { programma: 'nuova', modificato_il: quando(5) })
    await sincronizza(remoto, db, adesso)
    expect(remoto.righe.allenamento_giorni[0]!.programma).toBe('nuova')
    expect((await db.allenamento_giorni.get(chiave('2026-11-10')))?.programma).toBe('nuova')
  })

  it('una riga con modifiche non inviate non si sovrascrive col server (anche se l’invio non riesce)', async () => {
    remoto.scrivi(
      'allenamento_giorni',
      riga('2026-11-10', {
        programma: 'del server',
        aggiornato_il: quando(1),
        modificato_il: quando(1),
      }),
    )
    await locale('2026-11-10', { programma: 'scritta offline', modificato_il: quando(2) })
    remoto.salvaAllenamento = async () => {
      throw new Error('server in manutenzione')
    }
    expect((await sincronizza(remoto, db, adesso)).erroreInvio).toEqual(
      new Error('server in manutenzione'),
    )
    const rimasta = (await db.allenamento_giorni.get(chiave('2026-11-10')))!
    expect(rimasta.programma).toBe('scritta offline')
    expect(rimasta.da_inviare).toBe(1)
    // Le altre novità si scaricano comunque: l'errore si segnala dopo.
    expect(await ultimaSincronizzazione(db)).toBe(ORA)
  })

  it('un invio che fallisce non ferma gli altri', async () => {
    await locale('2026-11-10', { programma: 'a', modificato_il: quando(3) })
    await locale('2026-11-11', { programma: 'b', modificato_il: quando(2) })
    const vero = remoto.salvaAllenamento.bind(remoto)
    remoto.salvaAllenamento = async (g) => {
      if (g.giorno === '2026-11-10') throw new Error('no')
      return vero(g)
    }
    expect((await sincronizza(remoto, db, adesso)).erroreInvio).toEqual(new Error('no'))
    expect((await db.allenamento_giorni.get(chiave('2026-11-11')))?.da_inviare).toBeUndefined()
    expect((await db.allenamento_giorni.get(chiave('2026-11-10')))?.da_inviare).toBe(1)
  })

  it('modificata di nuovo mentre si inviava: resta la versione locale, da inviare al giro dopo', async () => {
    await locale('2026-11-10', { programma: 'prima', modificato_il: quando(5) })
    const vero = remoto.salvaAllenamento.bind(remoto)
    remoto.salvaAllenamento = async (g) => {
      const risposta = await vero(g)
      // L'atleta scrive ancora, mentre l'invio è in corso.
      await db.allenamento_giorni.put({
        ...riga('2026-11-10', { programma: 'dopo', modificato_il: quando(1) }),
        da_inviare: 1,
      })
      return risposta
    }
    await sincronizza(remoto, db, adesso)
    expect((await db.allenamento_giorni.get(chiave('2026-11-10')))?.programma).toBe('dopo')
    expect((await db.allenamento_giorni.get(chiave('2026-11-10')))?.da_inviare).toBe(1)

    remoto.salvaAllenamento = vero
    await sincronizza(remoto, db, adesso)
    expect(remoto.righe.allenamento_giorni[0]!.programma).toBe('dopo')
    expect((await db.allenamento_giorni.get(chiave('2026-11-10')))?.da_inviare).toBeUndefined()
  })

  it('telefono fermo da molto con modifiche da inviare: non si perde niente', async () => {
    await sincronizza(remoto, db, adesso)
    await locale('2026-11-10', { programma: 'scritta offline', modificato_il: quando(5) })
    const molto = () => ORA + (GIORNI_MASSIMI_FERMO + 1) * 86_400_000
    // Il server non risponde: non si riparte da zero (si perderebbe la modifica).
    remoto.salvaAllenamento = async () => {
      throw new Error('offline')
    }
    expect(await sincronizza(remoto, db, molto)).toMatchObject({
      daCapo: false,
      erroreInvio: new Error('offline'),
    })
    expect(await db.allenamento_giorni.get(chiave('2026-11-10'))).toMatchObject({
      programma: 'scritta offline',
      da_inviare: 1,
    })
  })

  describe('solo invio (dopo una modifica)', () => {
    it('manda le righe da inviare senza scaricare niente né toccare l’ultimo aggiornamento', async () => {
      await locale('2026-11-10', { programma: 'nuova', modificato_il: quando(5) })
      const inviate = await inviaSoloModifiche(remoto, db)
      expect(inviate).toBe(1)
      expect(remoto.salvataggi).toHaveLength(1)
      expect(remoto.salvataggi[0]).not.toHaveProperty('da_inviare')
      // Nessuna richiesta di scarico: né righe né eliminazioni.
      expect(remoto.richieste).toEqual([])
      expect(await ultimaSincronizzazione(db)).toBeNull()
      // La riga sul telefono è quella che vale sul server.
      const salvata = (await db.allenamento_giorni.get(chiave('2026-11-10')))!
      expect(salvata.da_inviare).toBeUndefined()
      expect(salvata.aggiornato_il).toBe(new Date(ORA).toISOString())
    })

    it('niente da inviare: nessuna richiesta', async () => {
      expect(await inviaSoloModifiche(remoto, db)).toBe(0)
      expect(remoto.salvataggi).toEqual([])
      expect(remoto.richieste).toEqual([])
    })

    it('un invio che fallisce si segnala, gli altri partono comunque', async () => {
      await locale('2026-11-10', { programma: 'a', modificato_il: quando(3) })
      await locale('2026-11-11', { programma: 'b', modificato_il: quando(2) })
      const vero = remoto.salvaAllenamento.bind(remoto)
      remoto.salvaAllenamento = async (g) => {
        if (g.giorno === '2026-11-10') throw new Error('no')
        return vero(g)
      }
      await expect(inviaSoloModifiche(remoto, db)).rejects.toThrow('no')
      expect((await db.allenamento_giorni.get(chiave('2026-11-11')))?.da_inviare).toBeUndefined()
      expect((await db.allenamento_giorni.get(chiave('2026-11-10')))?.da_inviare).toBe(1)
    })

    it('modificata di nuovo mentre si inviava: resta la versione locale, da inviare', async () => {
      await locale('2026-11-10', { programma: 'prima', modificato_il: quando(5) })
      const vero = remoto.salvaAllenamento.bind(remoto)
      remoto.salvaAllenamento = async (g) => {
        const risposta = await vero(g)
        await db.allenamento_giorni.put({
          ...riga('2026-11-10', { programma: 'dopo', modificato_il: quando(1) }),
          da_inviare: 1,
        })
        return risposta
      }
      await inviaSoloModifiche(remoto, db)
      const rimasta = (await db.allenamento_giorni.get(chiave('2026-11-10')))!
      expect(rimasta.programma).toBe('dopo')
      expect(rimasta.da_inviare).toBe(1)
    })
  })

  it('all’uscita la copia dell’allenamento si svuota con tutto il resto', async () => {
    await locale('2026-11-10', { programma: 'x' })
    await svuotaDb(db)
    expect(await db.allenamento_giorni.count()).toBe(0)
  })
})

describe('simulazioni: nei due sensi, come l’allenamento', () => {
  const ATLETA = '10000000-0000-0000-0000-00000000000b'
  const ID = '20000000-0000-0000-0000-000000000001'
  const simulazione = (dati: Record<string, unknown> = {}) => ({
    id: ID,
    atleta_id: ATLETA,
    giorno: '2026-11-12',
    formato: '18m',
    distanza: null,
    bersaglio: 'trispot',
    frecce: ['10', '9'],
    conclusa: false,
    eliminata: false,
    creata_il: quando(60),
    modificato_il: quando(30),
    ...dati,
  })
  const locale = (dati: Record<string, unknown> = {}) =>
    db.tabella('simulazioni').put({ ...simulazione(dati), da_inviare: 1 })

  beforeEach(() => {
    remoto.orologio = () => ORA
  })

  it('la simulazione fatta sul telefono va al server, senza il segno "da_inviare"', async () => {
    await locale({ frecce: ['10', '9', 'M'], modificato_il: quando(5) })
    const esito = await sincronizza(remoto, db, adesso)
    expect(esito.inviate).toBe(1)
    expect(remoto.salvataggiSimulazioni).toHaveLength(1)
    expect(remoto.salvataggiSimulazioni[0]).not.toHaveProperty('da_inviare')
    expect(remoto.righe.simulazioni[0]).toMatchObject({ id: ID, frecce: ['10', '9', 'M'] })
    const salvata = (await db.simulazioni.get(ID))!
    expect(salvata.da_inviare).toBeUndefined()
    expect(salvata.aggiornato_il).toBe(new Date(ORA).toISOString())
  })

  it('scarica le simulazioni fatte su un altro telefono', async () => {
    remoto.scrivi('simulazioni', simulazione({ aggiornato_il: quando(10) }))
    await sincronizza(remoto, db, adesso)
    expect((await db.simulazioni.get(ID))?.frecce).toEqual(['10', '9'])
  })

  it('vince la modifica più recente, in tutti e due i sensi', async () => {
    remoto.scrivi(
      'simulazioni',
      simulazione({ frecce: ['10'], modificato_il: quando(1), aggiornato_il: quando(1) }),
    )
    await locale({ frecce: ['10', '9', '8'], modificato_il: quando(10) })
    await sincronizza(remoto, db, adesso)
    // Il server aveva una modifica più recente: il telefono si adegua.
    expect((await db.simulazioni.get(ID))?.frecce).toEqual(['10'])

    await locale({ frecce: ['10', '9'], modificato_il: quando(0) })
    await sincronizza(remoto, db, adesso)
    expect(remoto.righe.simulazioni[0]!.frecce).toEqual(['10', '9'])
  })

  it('una simulazione con modifiche non inviate non si sovrascrive col server', async () => {
    remoto.scrivi(
      'simulazioni',
      simulazione({ frecce: ['1'], modificato_il: quando(1), aggiornato_il: quando(1) }),
    )
    await locale({ frecce: ['10', '9', '8'], modificato_il: quando(2) })
    remoto.salvaSimulazione = async () => {
      throw new Error('server in manutenzione')
    }
    expect((await sincronizza(remoto, db, adesso)).erroreInvio).toEqual(
      new Error('server in manutenzione'),
    )
    const rimasta = (await db.simulazioni.get(ID))!
    expect(rimasta.frecce).toEqual(['10', '9', '8'])
    expect(rimasta.da_inviare).toBe(1)
  })

  it('allenamento e simulazioni partono insieme; se una tabella fallisce l’altra arriva lo stesso', async () => {
    await db.allenamento_giorni.put({
      atleta_id: ATLETA,
      giorno: '2026-11-12',
      programma: 'x',
      fatto: false,
      frecce_libere: 0,
      nota: '',
      modificato_il: quando(5),
      da_inviare: 1,
    })
    await locale({ modificato_il: quando(5) })
    remoto.salvaSimulazione = async () => {
      throw new Error('no')
    }
    expect((await sincronizza(remoto, db, adesso)).erroreInvio).toEqual(new Error('no'))
    expect(remoto.righe.allenamento_giorni).toHaveLength(1)
    expect((await db.simulazioni.get(ID))?.da_inviare).toBe(1)
  })

  it('all’uscita le simulazioni si svuotano con tutto il resto', async () => {
    await locale()
    await svuotaDb(db)
    expect(await db.simulazioni.count()).toBe(0)
  })
})

describe('risposte ai sondaggi: nei due sensi, ognuno la sua', () => {
  const sondaggio = (aperto: boolean) => ({
    gara_codice: 'R1',
    aperto,
    aperto_da: 'admin',
    aperto_il: quando(100),
    chiuso_il: aperto ? null : quando(5),
    aggiornato_il: quando(aperto ? 100 : 5),
  })
  const risposta = (partecipa: boolean, minutiFa: number) => ({
    gara_codice: 'R1',
    atleta_id: 'a1',
    partecipa,
    modificato_il: quando(minutiFa),
  })

  it('la risposta data sul telefono va al server e torna con l’ora del server', async () => {
    remoto.scrivi('sondaggi', sondaggio(true))
    await db.risposte_sondaggio.put({ ...risposta(true, 1), da_inviare: 1 })
    const esito = await sincronizza(remoto, db, adesso)
    expect(esito.inviate).toBe(1)
    expect(remoto.salvataggiRisposte).toEqual([risposta(true, 1)])
    const salvata = await db.risposte_sondaggio.get(['R1', 'a1'])
    expect(salvata?.da_inviare).toBeUndefined()
    expect(salvata?.aggiornato_il).toBeDefined()
  })

  it('scarica le risposte di tutti e i sondaggi', async () => {
    remoto.scrivi('sondaggi', sondaggio(true))
    remoto.scrivi('risposte_sondaggio', {
      ...risposta(false, 10),
      atleta_id: 'b2',
      aggiornato_il: quando(10),
    })
    await sincronizza(remoto, db, adesso)
    expect(await db.sondaggi.count()).toBe(1)
    expect((await db.risposte_sondaggio.get(['R1', 'b2']))?.partecipa).toBe(false)
  })

  it('risposta data offline a un sondaggio poi chiuso: non si salva e sparisce dal telefono', async () => {
    remoto.scrivi('sondaggi', sondaggio(false))
    await db.risposte_sondaggio.put({ ...risposta(true, 1), da_inviare: 1 })
    await sincronizza(remoto, db, adesso)
    expect(await db.risposte_sondaggio.get(['R1', 'a1'])).toBeUndefined()
    expect(remoto.righe.risposte_sondaggio).toEqual([])
  })

  it('a sondaggio chiuso resta la risposta che c’era sul server', async () => {
    remoto.scrivi('sondaggi', sondaggio(false))
    remoto.scrivi('risposte_sondaggio', { ...risposta(false, 30), aggiornato_il: quando(30) })
    await db.risposte_sondaggio.put({ ...risposta(true, 1), da_inviare: 1 })
    await sincronizza(remoto, db, adesso)
    const r = await db.risposte_sondaggio.get(['R1', 'a1'])
    expect(r?.partecipa).toBe(false)
    expect(r?.da_inviare).toBeUndefined()
  })

  it('riporta la versione minima chiesta dal server', async () => {
    const remoto = new RemotoFinto()
    expect((await sincronizza(remoto, db, adesso)).versioneMinima).toBeNull()
    remoto.versioneMinima = '0.3.0'
    expect((await sincronizza(remoto, db, adesso)).versioneMinima).toBe('0.3.0')
  })

  it('riporta la versione minima anche se un invio non riesce, insieme all’errore', async () => {
    const remoto = new RemotoFinto()
    remoto.scrivi('gare', { codice: 'R1', dal: '2026-10-24', aggiornato_il: quando(1) })
    remoto.versioneMinima = '99.0.0'
    remoto.salvaAllenamento = async () => {
      throw new Error('funzione tolta')
    }
    await db.allenamento_giorni.put({
      atleta_id: 'a1',
      giorno: '2026-11-12',
      programma: 'x',
      fatto: false,
      frecce_libere: 0,
      nota: '',
      modificato_il: quando(5),
      da_inviare: 1,
    })
    expect(await sincronizza(remoto, db, adesso)).toEqual({
      righe: 1,
      eliminate: 0,
      daCapo: false,
      inviate: 0,
      versioneMinima: '99.0.0',
      erroreInvio: new Error('funzione tolta'),
    })
    expect((await db.allenamento_giorni.toArray())[0]?.da_inviare).toBe(1)
  })
})

describe('tacche del mirino: nei due sensi, private come l’allenamento', () => {
  const ATLETA = '10000000-0000-0000-0000-00000000000c'
  const tacca = (distanza: number, valore: number, dati: Record<string, unknown> = {}) => ({
    atleta_id: ATLETA,
    divisione: 'OL',
    disciplina: 'outdoor' as const,
    distanza,
    valore,
    nota: '',
    eliminata: false,
    calcolata: false,
    modificato_il: quando(600),
    ...dati,
  })
  const posizione = (valore: number | null, dati: Record<string, unknown> = {}) => ({
    atleta_id: ATLETA,
    divisione: 'OL',
    disciplina: 'outdoor' as const,
    posizione: valore,
    modificato_il: quando(600),
    ...dati,
  })
  const chiaveTacca = (distanza: number): [string, string, string, number] => [
    ATLETA,
    'OL',
    'outdoor',
    distanza,
  ]

  beforeEach(() => {
    remoto.orologio = () => ORA
  })

  it('la tacca scritta sul telefono va al server, senza il segno "da_inviare", e torna con la sua data', async () => {
    await db.tacche_mirino.put({ ...tacca(70, 4.25, { modificato_il: quando(5) }), da_inviare: 1 })
    const esito = await sincronizza(remoto, db, adesso)
    expect(esito.inviate).toBe(1)
    expect(remoto.salvataggiTacche).toHaveLength(1)
    expect(remoto.salvataggiTacche[0]).not.toHaveProperty('da_inviare')
    expect(remoto.righe.tacche_mirino[0]).toMatchObject({ valore: 4.25, distanza: 70 })
    const salvata = (await db.tacche_mirino.get(chiaveTacca(70)))!
    expect(salvata.da_inviare).toBeUndefined()
    expect(salvata.aggiornato_il).toBe(new Date(ORA).toISOString())
  })

  it('una tacca calcolata va al server segnata "calcolata", e torna così', async () => {
    await db.tacche_mirino.put({
      ...tacca(25, 3.8, { calcolata: true, modificato_il: quando(5) }),
      da_inviare: 1,
    })
    await sincronizza(remoto, db, adesso)
    expect(remoto.salvataggiTacche[0]).toMatchObject({ distanza: 25, calcolata: true })
    expect((await db.tacche_mirino.get(chiaveTacca(25)))?.calcolata).toBe(true)
  })

  it('la posizione del mirino va al server allo stesso modo', async () => {
    await db.posizioni_mirino.put({ ...posizione(7, { modificato_il: quando(5) }), da_inviare: 1 })
    expect((await sincronizza(remoto, db, adesso)).inviate).toBe(1)
    expect(remoto.righe.posizioni_mirino[0]).toMatchObject({ posizione: 7 })
    const salvata = (await db.posizioni_mirino.get([ATLETA, 'OL', 'outdoor']))!
    expect(salvata.da_inviare).toBeUndefined()
  })

  it('una tacca tolta arriva al server come riga eliminata', async () => {
    await db.tacche_mirino.put({
      ...tacca(70, 4.25, { eliminata: true, modificato_il: quando(5) }),
      da_inviare: 1,
    })
    await sincronizza(remoto, db, adesso)
    expect(remoto.righe.tacche_mirino[0]).toMatchObject({ eliminata: true })
  })

  it('scarica le tacche scritte da un altro telefono, e le toglie se l’atleta sparisce', async () => {
    remoto.scrivi('tacche_mirino', tacca(70, 4.25, { aggiornato_il: quando(500) }))
    remoto.scrivi('posizioni_mirino', posizione(3, { aggiornato_il: quando(500) }))
    await sincronizza(remoto, db, adesso)
    expect((await db.tacche_mirino.get(chiaveTacca(70)))?.valore).toBe(4.25)
    expect((await db.posizioni_mirino.get([ATLETA, 'OL', 'outdoor']))?.posizione).toBe(3)
    expect(remoto.salvataggiTacche).toEqual([])

    remoto.elimina('tacche_mirino', {
      atleta_id: ATLETA,
      divisione: 'OL',
      disciplina: 'outdoor' as const,
      distanza: 70,
    })
    await sincronizza(remoto, db, adesso)
    expect(await db.tacche_mirino.count()).toBe(0)
  })

  it('vince la modifica più recente: se il server ne ha una più recente, il telefono si adegua', async () => {
    remoto.scrivi(
      'tacche_mirino',
      tacca(70, 5, { modificato_il: quando(1), aggiornato_il: quando(1) }),
    )
    await db.tacche_mirino.put({ ...tacca(70, 4, { modificato_il: quando(30) }), da_inviare: 1 })
    await sincronizza(remoto, db, adesso)
    expect((await db.tacche_mirino.get(chiaveTacca(70)))?.valore).toBe(5)
  })

  it('una tacca con modifiche non inviate non si sovrascrive col server (anche se l’invio non riesce)', async () => {
    remoto.scrivi('tacche_mirino', tacca(70, 5, { aggiornato_il: quando(1) }))
    await db.tacche_mirino.put({ ...tacca(70, 4, { modificato_il: quando(0) }), da_inviare: 1 })
    remoto.errore = new Error('rete')
    await expect(sincronizza(remoto, db, adesso)).rejects.toThrow('rete')
    expect(await db.tacche_mirino.get(chiaveTacca(70))).toMatchObject({ valore: 4, da_inviare: 1 })
  })

  it('all’uscita le tacche si svuotano con tutto il resto', async () => {
    await db.tacche_mirino.put(tacca(70, 4.25))
    await db.posizioni_mirino.put(posizione(1))
    await svuotaDb(db)
    expect(await db.tacche_mirino.count()).toBe(0)
    expect(await db.posizioni_mirino.count()).toBe(0)
  })
})

describe('allenatore: i dati privati seguono chi si segue', () => {
  const COACH = 'coach'
  let remoto: RemotoFinto
  const giro = (io: string | null = COACH) => sincronizza(remoto, db, adesso, undefined, io)
  const giorno = (atleta_id: string, data: string, minuti: number, altro: Riga = {}) => ({
    atleta_id,
    giorno: data,
    programma: 'x',
    fatto: true,
    frecce_libere: 10,
    nota: '',
    modificato_il: quando(minuti),
    aggiornato_il: quando(minuti),
    ...altro,
  })
  const segue = (atleta_id: string, minuti = 0) =>
    remoto.scrivi('allenatori_atleti', {
      allenatore_id: COACH,
      atleta_id,
      aggiornato_il: quando(minuti),
    })
  const nonSegue = (atleta_id: string) =>
    remoto.elimina('allenatori_atleti', { allenatore_id: COACH, atleta_id })
  /** Una riga di Anna in ogni tabella privata, scritta molto prima di quelle dell'allenatore. */
  const storicoDiAnna = () => {
    const base = { atleta_id: 'anna', modificato_il: quando(20_000), aggiornato_il: quando(20_000) }
    remoto.scrivi('allenamento_giorni', giorno('anna', '2026-10-01', 20_000))
    remoto.scrivi('simulazioni', { ...base, id: 'sim-anna', giorno: '2026-10-01' })
    remoto.scrivi('sessioni_frecce', { ...base, id: 'ses-anna', giorno: '2026-10-01' })
    remoto.scrivi('tacche_mirino', {
      ...base,
      divisione: 'OL',
      disciplina: 'targa',
      distanza: 18,
      valore: 5,
    })
    remoto.scrivi('posizioni_mirino', { ...base, divisione: 'OL', disciplina: 'targa' })
  }
  const PRIVATE = TABELLE.filter((t) => t.privata).map((t) => t.nome)
  const righeDi = async (atleta: string) =>
    Object.fromEntries(
      await Promise.all(
        PRIVATE.map(async (t) => [
          t,
          await db
            .tabella(t)
            .filter((r) => r.atleta_id === atleta)
            .count(),
        ]),
      ),
    ) as Record<string, number>
  const UNA_PER_TABELLA = Object.fromEntries(PRIVATE.map((t) => [t, 1]))
  const NESSUNA = Object.fromEntries(PRIVATE.map((t) => [t, 0]))

  beforeEach(() => {
    remoto = new RemotoFinto()
    remoto.io = COACH
    storicoDiAnna()
    // L'allenatore ha già allenamenti suoi, più recenti: il segnalibro è oltre lo storico di Anna.
    remoto.scrivi('allenamento_giorni', giorno(COACH, '2026-11-09', 100))
  })

  it('iniziando a seguire un atleta arriva anche il suo storico, nello stesso giro', async () => {
    await giro()
    expect(await righeDi('anna')).toEqual(NESSUNA)
    segue('anna')
    await giro()
    expect(await righeDi('anna')).toEqual(UNA_PER_TABELLA)
  })

  it('lo storico si scarica una volta sola', async () => {
    await giro()
    segue('anna')
    await giro()
    const prima = remoto.richieste.length
    await giro()
    expect(remoto.richieste).toHaveLength(prima + 1)
    expect(remoto.richieste.at(-1)!.cursori.allenamento_giorni).toBeDefined()
  })

  it('al primo giro in assoluto basta una richiesta', async () => {
    segue('anna')
    await giro()
    expect(await righeDi('anna')).toEqual(UNA_PER_TABELLA)
    expect(remoto.richieste).toHaveLength(1)
    await giro()
    expect(remoto.richieste).toHaveLength(2)
  })

  it('se la rete cade mentre arriva lo storico, si riprende al giro dopo', async () => {
    await giro()
    segue('anna')
    const vero = remoto.cambiamenti.bind(remoto)
    let chiamate = 0
    remoto.cambiamenti = async (r) => {
      if (++chiamate === 2) throw new Error('rete caduta')
      return vero(r)
    }
    await expect(giro()).rejects.toThrow('rete caduta')
    // Manca la tabella in cui l'allenatore ha già righe sue (le altre non avevano ancora il segnalibro).
    expect((await righeDi('anna')).allenamento_giorni).toBe(0)
    await giro()
    expect(await righeDi('anna')).toEqual(UNA_PER_TABELLA)
  })

  it('smettendo di seguire, i suoi dati privati spariscono; quelli dell’allenatore restano', async () => {
    segue('anna')
    await giro()
    await db.allenamento_giorni.put({
      ...(giorno(COACH, '2026-11-10', 1) as unknown as GiornoSalvato),
      da_inviare: 1,
    })
    remoto.salvaAllenamento = async () => {
      throw new Error('offline')
    }
    nonSegue('anna')
    await giro()
    expect(await righeDi('anna')).toEqual(NESSUNA)
    expect(await db.allenamento_giorni.where('atleta_id').equals(COACH).count()).toBe(2)
    expect((await db.allenamento_giorni.get([COACH, '2026-11-10'] as never))?.da_inviare).toBe(1)
  })

  it('ricominciando a seguire, lo storico torna', async () => {
    segue('anna')
    await giro()
    nonSegue('anna')
    await giro()
    segue('anna')
    await giro()
    expect(await righeDi('anna')).toEqual(UNA_PER_TABELLA)
  })

  it('un telefono già in uso si sistema da solo: storico mancante e dati rimasti', async () => {
    // Come lo lasciava la versione di prima: segue Anna senza storico, e ha ancora i dati di Bea.
    segue('anna')
    await giro(null)
    await db.allenamento_giorni.where('atleta_id').equals('anna').delete()
    await db.allenamento_giorni.put(giorno('bea', '2026-10-05', 9000) as unknown as GiornoSalvato)
    await giro()
    expect((await righeDi('anna')).allenamento_giorni).toBe(1)
    expect(await righeDi('bea')).toEqual(NESSUNA)
  })

  it('un programma non inviato per chi non si segue più si toglie: il server lo rifiuterebbe sempre', async () => {
    segue('anna')
    await giro()
    await db.allenamento_giorni.update(['anna', '2026-10-01'] as never, { da_inviare: 1 })
    remoto.salvaAllenamento = async () => {
      throw new Error('42501')
    }
    nonSegue('anna')
    expect((await giro()).erroreInvio).toEqual(new Error('42501'))
    expect((await giro()).erroreInvio).toBeNull()
  })

  it('l’atleta che un allenatore smette di seguire tiene i suoi dati', async () => {
    segue('anna')
    remoto.io = 'anna'
    await giro('anna')
    nonSegue('anna')
    await giro('anna')
    expect(await righeDi('anna')).toEqual(UNA_PER_TABELLA)
  })
})

describe('contaDaInviare', () => {
  it('conta ogni tabella che sul telefono può avere modifiche da inviare', async () => {
    expect(await contaDaInviare(db)).toBe(0)
    const scrivibili = db.tables.filter((t) => t.schema.idxByName.da_inviare)
    expect(scrivibili.length).toBeGreaterThan(0)
    for (const t of scrivibili) {
      const chiave = [t.schema.primKey.keyPath!].flat()
      await t.put({ ...Object.fromEntries(chiave.map((c) => [c, 'a'])), da_inviare: 1 })
      await t.put(Object.fromEntries(chiave.map((c) => [c, 'b'])))
    }
    expect(await contaDaInviare(db)).toBe(scrivibili.length)
  })
})
