import {
  aggiungiGiorni,
  calcolaMirini,
  copiaProgrammaSettimana,
  giorniDellaSettimana,
  programmiDaCopiare,
  sessioneCorreggibile,
  type DisciplinaMirino,
  type GiornoAllenamento,
  type SessioneFrecce,
  type TaccaMirino,
} from '@arco/shared'
import { oggi as oggiIn } from '../gare/dati'
import type { ArcoDb } from '../sync/db'

/** I campi di un giorno che si possono cambiare (l'allenatore cambia solo il programma). */
export type CampiGiorno = Partial<
  Pick<GiornoAllenamento, 'programma' | 'fatto' | 'frecce_libere' | 'nota'>
>

const chiave = (atletaId: string, giorno: string): [string, string] => [atletaId, giorno]

/** Un istante dopo `prima` (ISO), anche se l'orologio del telefono è indietro: due modifiche non si confondono. */
const dopo = (adesso: Date, prima: string | undefined) =>
  new Date(Math.max(adesso.getTime(), (prima ? Date.parse(prima) : 0) + 1)).toISOString()

/** Un giorno com'è sul telefono; `undefined` se non c'è ancora niente. */
export async function leggiGiorno(db: ArcoDb, atletaId: string, giorno: string) {
  return (await db.allenamento_giorni.get(chiave(atletaId, giorno))) as
    GiornoAllenamento | undefined
}

/**
 * Salva sul telefono la modifica di un giorno e lo segna "da inviare" al server (lo fa la sincronizzazione).
 * - Chi scrive è `autore`: l'atleta stesso (di base) o un suo allenatore, che cambia solo il programma.
 * - Le modifiche dell'atleta ("fatto", frecce, nota) hanno la loro data (`modificato_il`), il programma la sua
 *   (`programma_modificato_il`) con il suo autore: così atleta e allenatore non si cancellano a vicenda.
 * - Le date crescono sempre: due modifiche nello stesso istante non si confondono.
 */
export async function salvaGiorno(
  db: ArcoDb,
  atletaId: string,
  giorno: string,
  campi: CampiGiorno,
  adesso: Date = new Date(),
  autore: string = atletaId,
): Promise<GiornoAllenamento> {
  return db.transaction('rw', db.allenamento_giorni, async () => {
    const attuale = await leggiGiorno(db, atletaId, giorno)
    const proprio = autore === atletaId
    // L'allenatore cambia solo il programma: gli altri campi restano quelli dell'atleta.
    const validi: CampiGiorno = proprio
      ? campi
      : campi.programma === undefined
        ? {}
        : { programma: campi.programma }
    const nuovo: GiornoAllenamento = {
      atleta_id: atletaId,
      giorno,
      programma: '',
      fatto: false,
      frecce_libere: 0,
      nota: '',
      ...attuale,
      ...validi,
      // Un giorno creato dall'allenatore resta "del 1970" per l'atleta: ogni sua modifica vince.
      modificato_il: proprio
        ? dopo(adesso, attuale?.modificato_il)
        : (attuale?.modificato_il ?? new Date(0).toISOString()),
    }
    if (validi.programma !== undefined) {
      nuovo.programma_modificato_il = dopo(adesso, attuale?.programma_modificato_il)
      nuovo.programma_modificato_da = autore
    }
    // `aggiornato_il` (ora del server) resta quello che c'era (arriva con `...attuale`): lo cambia solo il server.
    await db.allenamento_giorni.put({ ...nuovo, da_inviare: 1 })
    return nuovo
  })
}

/**
 * "Copia la settimana scorsa": i programmi della settimana precedente si scrivono in quella che inizia a
 * `inizio`, nei giorni che non ne hanno già uno. Restituisce quanti programmi ha copiato.
 */
export async function copiaSettimanaScorsa(
  db: ArcoDb,
  atletaId: string,
  inizio: string,
  adesso: Date = new Date(),
  autore: string = atletaId,
): Promise<number> {
  const prima = giorniDellaSettimana(aggiungiGiorni(inizio, -7))
  const dopoSettimana = giorniDellaSettimana(inizio)
  const copie = copiaProgrammaSettimana(
    await leggiGiorni(db, atletaId, prima),
    await leggiGiorni(db, atletaId, dopoSettimana),
  )
  for (const c of copie)
    await salvaGiorno(db, atletaId, c.giorno, { programma: c.programma }, adesso, autore)
  return copie.length
}

async function leggiGiorni(db: ArcoDb, atletaId: string, giorni: string[]) {
  return (await Promise.all(giorni.map((g) => leggiGiorno(db, atletaId, g)))).filter(
    (g): g is GiornoAllenamento => g !== undefined,
  )
}

/**
 * "Copia il programma su…" (allenatore): il programma della settimana di un atleta si scrive negli stessi giorni
 * degli altri atleti scelti. I giorni dove hanno già un programma si sostituiscono solo con `sostituisci`.
 * Restituisce quanti programmi ha scritto in tutto.
 */
export async function copiaProgrammaSuAtleti(
  db: ArcoDb,
  sorgente: string,
  destinatari: readonly string[],
  inizio: string,
  sostituisci: boolean,
  autore: string,
  adesso: Date = new Date(),
): Promise<number> {
  const giorni = giorniDellaSettimana(inizio)
  const daCopiare = await leggiGiorni(db, sorgente, giorni)
  let scritti = 0
  for (const atleta of destinatari) {
    if (atleta === sorgente) continue
    const copie = programmiDaCopiare(daCopiare, await leggiGiorni(db, atleta, giorni), sostituisci)
    for (const c of copie) {
      await salvaGiorno(db, atleta, c.giorno, { programma: c.programma }, adesso, autore)
      scritti++
    }
  }
  return scritti
}

/** Cosa si può cambiare di una sessione del contafrecce. */
export type CampiSessione = Partial<Pick<SessioneFrecce, 'frecce' | 'eliminata'>>

/**
 * Corregge (o elimina) sul telefono una sessione del contafrecce chiusa e la segna "da inviare": da qui è del
 * telefono e l'orologio non la cambia più. Quelle ancora aperte non si toccano (restituisce `false`).
 */
export async function correggiSessione(
  db: ArcoDb,
  id: string,
  campi: CampiSessione,
  adesso: Date = new Date(),
): Promise<boolean> {
  return db.transaction('rw', db.sessioni_frecce, async () => {
    const attuale = await db.sessioni_frecce.get(id)
    if (!attuale || attuale.eliminata || !sessioneCorreggibile(attuale, oggiIn())) return false
    await db.sessioni_frecce.put({
      ...attuale,
      ...campi,
      modificato_il: dopo(adesso, attuale.modificato_il),
      padrone: 'telefono',
      da_inviare: 1,
    })
    return true
  })
}

/** Cosa si può cambiare di una tacca: il valore (`null` = toglierla) e la nota. */
export interface CampiTacca {
  valore: number | null
  nota?: string
}

/**
 * Salva sul telefono una tacca del mirino e la segna "da inviare". Con `valore: null` la tacca si toglie (la riga
 * resta "eliminata": serve alla sincronizzazione); se non c'era niente, non si scrive niente. Restituisce `false`
 * se non è cambiato niente.
 */
export async function salvaTacca(
  db: ArcoDb,
  atletaId: string,
  divisione: string,
  disciplina: DisciplinaMirino,
  distanza: number,
  campi: CampiTacca,
  adesso: Date = new Date(),
): Promise<boolean> {
  return db.transaction('rw', db.tacche_mirino, async () => {
    const attuale = await db.tacche_mirino.get([atletaId, divisione, disciplina, distanza])
    if (campi.valore === null && (!attuale || attuale.eliminata)) return false
    const nuova: TaccaMirino = {
      atleta_id: atletaId,
      divisione,
      disciplina,
      distanza,
      valore: campi.valore ?? attuale?.valore ?? 0,
      nota: campi.nota ?? attuale?.nota ?? '',
      eliminata: campi.valore === null,
      // Una tacca scritta o cambiata a mano è sempre "scritta a mano", anche se prima era calcolata.
      calcolata: false,
      modificato_il: dopo(adesso, attuale?.modificato_il),
    }
    // `aggiornato_il` (ora del server) resta quello che c'era: lo cambia solo il server.
    await db.tacche_mirino.put({ ...attuale, ...nuova, da_inviare: 1 })
    return true
  })
}

/**
 * "Calcola mirini" (campagna): dalle tacche scritte a mano di un arco (almeno 3, tra cui 10 e 60 m) calcola le distanze
 * senza tacca scritta e le salva sul telefono come "calcolata", da inviare. Le tacche scritte a mano non si toccano
 * mai; ricalcolando si aggiornano solo le calcolate, e solo se il valore è cambiato. Restituisce quante ne ha
 * salvate, o `null` se mancano le tacche a 10, 30 o 60 m.
 */
export async function salvaMiriniCalcolati(
  db: ArcoDb,
  atletaId: string,
  divisione: string,
  adesso: Date = new Date(),
): Promise<number | null> {
  return db.transaction('rw', db.tacche_mirino, async () => {
    const tutte = await db.tacche_mirino
      .where('atleta_id')
      .equals(atletaId)
      .filter((t) => t.divisione === divisione && t.disciplina === 'campagna')
      .toArray()
    const risultato = calcolaMirini(tutte.filter((t) => !t.eliminata && !t.calcolata))
    if (!risultato) return null
    let salvate = 0
    for (const { distanza, valore } of risultato.calcolate) {
      const attuale = tutte.find((t) => t.distanza === distanza)
      if (attuale && !attuale.eliminata && attuale.calcolata && attuale.valore === valore) continue
      await db.tacche_mirino.put({
        ...attuale,
        atleta_id: atletaId,
        divisione,
        disciplina: 'campagna',
        distanza,
        valore,
        nota: attuale?.nota ?? '',
        eliminata: false,
        calcolata: true,
        modificato_il: dopo(adesso, attuale?.modificato_il),
        da_inviare: 1,
      })
      salvate++
    }
    return salvate
  })
}

/** Salva sul telefono la posizione del mirino (0-12, `null` = non impostata) e la segna "da inviare". */
export async function salvaPosizioneMirino(
  db: ArcoDb,
  atletaId: string,
  divisione: string,
  disciplina: DisciplinaMirino,
  posizione: number | null,
  adesso: Date = new Date(),
): Promise<boolean> {
  return db.transaction('rw', db.posizioni_mirino, async () => {
    const attuale = await db.posizioni_mirino.get([atletaId, divisione, disciplina])
    if ((attuale?.posizione ?? null) === posizione) return false
    await db.posizioni_mirino.put({
      ...attuale,
      atleta_id: atletaId,
      divisione,
      disciplina,
      posizione,
      modificato_il: dopo(adesso, attuale?.modificato_il),
      da_inviare: 1,
    })
    return true
  })
}
