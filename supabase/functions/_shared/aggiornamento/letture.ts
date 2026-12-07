/** Le singole letture del motore: ciascuna legge da Fitarco, controlla, salva e riassume com'è andata. */
import {
  calendarioProvvisorio,
  ErroreFormatoFitarco,
  estraiRighe,
  leggiCalendario,
  leggiInvito,
  leggiRanking,
  leggiRisultati,
  leggiSchedaAtleta,
  leggiSchedaGara,
  richiestaCalendario,
  richiestaInvito,
  richiestaRanking,
  richiestaSchedaAtleta,
  richiestaSchedaGara,
  type RichiestaFitarco,
} from '../fitarco/index.ts'
import { CODICE_SOCIETA, trovaAtleta } from './atleti.ts'
import { inizioClassificheComplete, risultatiProvvisori, type TipoLettura } from './pianifica.ts'
import { notificaInvito, vaNotificato } from './notifiche.ts'
import {
  chiaveClassifica,
  filtroDaChiave,
  CLASSIFICHE_COPPA_REGIONI,
  type FiltroClassifica,
} from './classifica.ts'
import { combinazioniRanking } from './ranking.ts'
import {
  datiAtletaDaScheda,
  impronta,
  rigaGaraDaCalendario,
  rigaGaraDaStorico,
  rigaInvito,
  righeClassifica,
  righeClassificaRanking,
  righeStorico,
  type RigaGara,
  type RigaInvito,
  type RigaPartecipazione,
} from './righe.ts'
import {
  controllaCalendario,
  controllaClassifica,
  controllaRanking,
  controllaStorico,
} from './sentinella.ts'
import {
  type GaraSalvata,
  type Esito,
  type Fonte,
  type Contesto,
  FitarcoNonRisponde,
  garaRilevante,
} from './archivio.ts'

// --- Le singole letture ----------------------------------------------------------------------------

export interface Esecuzione {
  esito: Exclude<Esito, 'errore'>
  messaggio: string
}

async function leggiHtml(fonte: Fonte, richiesta: RichiestaFitarco): Promise<string> {
  const r = await fonte.leggi(richiesta)
  if (r.ok) return r.html
  if (r.motivo === 'stato' || r.motivo === 'vuota') {
    throw new ErroreFormatoFitarco(`Risposta Fitarco senza dati (${r.motivo})`)
  }
  throw new FitarcoNonRisponde(`risposta ${r.motivo} ${r.dettaglio}`)
}

/**
 * Una lettura rimasta in lista per una gara che nel frattempo è stata tolta (es. gara passata senza
 * nostri atleti): esce dalla lista senza chiedere niente a Fitarco.
 */
const GARA_TOLTA: Esecuzione = {
  esito: 'invariato',
  messaggio: 'Gara non più nel database: lettura tolta dalla lista',
}

/**
 * Una lettura rimasta in lista per una gara uscita dalla finestra delle classifiche complete (es. a
 * gennaio, o dopo un cambio della finestra): per quelle basta lo storico degli atleti, niente richieste.
 */
const GARA_FUORI_FINESTRA: Esecuzione = {
  esito: 'invariato',
  messaggio: 'Gara prima dell’anno scorso: basta lo storico degli atleti',
}

/** Una lettura rimasta in lista per una gara che con le regole attuali non si legge più. */
const GARA_NON_PREVISTA: Esecuzione = {
  esito: 'invariato',
  messaggio: 'Gara finita prima dell’avvio dell’app senza nostri atleti: non serve',
}

/** La gara è da leggere secondo `garaRilevante` (serve sapere se ci sono nostri atleti)? */
async function prevista(ctx: Contesto, g: GaraSalvata): Promise<boolean> {
  const conPartecipanti = (await ctx.archivio.partecipanti(g.codice)).length > 0
  return garaRilevante({ ...g, con_partecipanti: conPartecipanti })
}

/** Codice gara definitivo Fitarco: una lettera e 7 cifre (R2611039). */
const CODICE_DEFINITIVO = /^[A-Z]\d{7}$/
/** Codice temporaneo del calendario provvisorio dell'anno prossimo ("tmp11564"): poi Fitarco lo cambia. */
const CODICE_TEMPORANEO = /^tmp\d+$/

const CAMPI_GARA: (keyof RigaGara)[] = [
  'dal',
  'al',
  'calendario',
  'regione',
  'localita',
  'tipologia',
  'dettaglio',
  'societa_codice',
  'societa_nome',
  'stato',
  'in_calendario_umbria',
]

/**
 * Il calendario dell'Umbria: tutto l'anno (chiave "2026") o un mese solo (chiave "2026-12", per gli inviti).
 * Il calendario dell'anno prossimo (letto a dicembre, ogni settimana) si salva anche quando è provvisorio, con le
 * gare dal codice temporaneo (Mattia, 7/12/2026): quando una di queste non c'è più (ha ricevuto il codice vero) si
 * toglie, così non restano doppioni. L'app scrive "(provvisorio)" finché l'anno ha gare temporanee.
 */
async function calendario(ctx: Contesto, chiave: string): Promise<Esecuzione> {
  const [annoTesto = '', meseTesto] = chiave.split('-')
  const anno = Number(annoTesto)
  const mese = meseTesto === undefined ? null : Number(meseTesto)
  const html = await leggiHtml(ctx.fonte, richiestaCalendario(anno, undefined, mese))
  const prossimoAnno = anno > Number(ctx.oggi.slice(0, 4))
  const provvisorio = prossimoAnno && calendarioProvvisorio(html)
  const tutte = leggiCalendario(html)
  // I codici temporanei si salvano solo per l'anno prossimo; nell'anno in corso non dovrebbero esserci, e se ci
  // fossero diventerebbero doppioni quando arriva il codice vero.
  const salvabile = (codice: string) =>
    CODICE_DEFINITIVO.test(codice) || (prossimoAnno && CODICE_TEMPORANEO.test(codice))
  const lette = tutte.filter((g) => salvabile(g.codice)).map(rigaGaraDaCalendario)
  const temporanee = tutte.length - lette.length
  const salvate = new Map(
    (await ctx.archivio.gareDiAnno(anno))
      .filter((g) => mese === null || g.dal.startsWith(`${chiave}-`))
      .map((g) => [g.codice, g]),
  )

  const umbria = (righe: Iterable<{ in_calendario_umbria: boolean }>) =>
    [...righe].filter((g) => g.in_calendario_umbria).length
  const anomalia = controllaCalendario(umbria(salvate.values()), umbria(lette))
  if (anomalia && lette.length === 0) return { esito: 'anomalia', messaggio: anomalia }

  const cambiate = lette
    .filter((r) => {
      const s = salvate.get(r.codice)
      return !s || CAMPI_GARA.some((c) => s[c] !== r[c]) || (r.stato === 'invito' && !s.ha_invito)
    })
    .map((r) => (r.stato === 'invito' ? { ...r, ha_invito: true } : r))
  if (cambiate.length > 0) await ctx.archivio.salvaGare(cambiate)

  // Anno prossimo, calendario intero: le gare temporanee che non ci sono più hanno ricevuto il codice vero.
  const codiciLetti = new Set(lette.map((r) => r.codice))
  const sparite =
    prossimoAnno && mese === null
      ? [...salvate.keys()].filter((c) => CODICE_TEMPORANEO.test(c) && !codiciLetti.has(c))
      : []
  if (sparite.length > 0) await ctx.archivio.eliminaGare(sparite)

  const riepilogo =
    `${cambiate.length} gare nuove o cambiate su ${lette.length}` +
    (sparite.length > 0 ? `, ${sparite.length} con codice temporaneo tolte` : '') +
    (provvisorio ? ' (calendario provvisorio)' : '') +
    (temporanee > 0 ? ` (${temporanee} con codice provvisorio, non salvate)` : '')
  if (anomalia) return { esito: 'anomalia', messaggio: `${anomalia} (${riepilogo})` }
  return {
    esito: cambiate.length > 0 || sparite.length > 0 ? 'ok' : 'invariato',
    messaggio: riepilogo,
  }
}

/** Il PDF della classifica individuale (non quello a squadre né quelli degli scontri diretti). */
const PDF_INDIVIDUALE = /\/[a-z]\d{7}\.pdf$/i

async function schedaGara(ctx: Contesto, codice: string): Promise<Esecuzione> {
  const [salvata] = await ctx.archivio.gare([codice])
  if (!salvata) return GARA_TOLTA
  if (salvata.dal < inizioClassificheComplete(ctx.oggi)) return GARA_FUORI_FINESTRA
  if (!(await prevista(ctx, salvata))) return GARA_NON_PREVISTA
  const scheda = leggiSchedaGara(await leggiHtml(ctx.fonte, richiestaSchedaGara(codice)))
  const pdf = scheda.risultati.find((d) => PDF_INDIVIDUALE.test(d.url))?.url ?? null

  const campi = {
    ha_invito: scheda.haInvito || salvata.ha_invito,
    url_risultati: pdf ?? salvata.url_risultati,
  }
  if (campi.ha_invito === salvata.ha_invito && campi.url_risultati === salvata.url_risultati) {
    return {
      esito: 'invariato',
      messaggio: pdf ? 'PDF già noto' : 'Risultati non ancora pubblicati',
    }
  }
  const pdfNuovo = pdf !== null && !salvata.url_risultati
  await ctx.archivio.aggiornaGara(codice, campi)
  return {
    esito: 'ok',
    messaggio: pdfNuovo ? 'Pubblicato il PDF dei risultati' : 'Scheda aggiornata',
  }
}

async function invito(ctx: Contesto, codice: string): Promise<Esecuzione> {
  if ((await ctx.archivio.gare([codice])).length === 0) return GARA_TOLTA
  const riga = rigaInvito(codice, leggiInvito(await leggiHtml(ctx.fonte, richiestaInvito(codice))))
  const salvato = await ctx.archivio.invito(codice)
  if (salvato && (Object.keys(riga) as (keyof RigaInvito)[]).every((k) => salvato[k] === riga[k])) {
    return { esito: 'invariato', messaggio: 'Invito invariato' }
  }
  await ctx.archivio.salvaInvito(riga)
  const [gara] = await ctx.archivio.gare([codice])
  if (gara && !gara.ha_invito) await ctx.archivio.aggiornaGara(codice, { ha_invito: true })
  // Notifica solo l'invito nuovo di una gara futura: mai quelli già salvati o modificati.
  if (gara && vaNotificato(gara, salvato !== null, ctx.oggi)) {
    await ctx.archivio.accodaNotifica(notificaInvito(gara))
  }
  return { esito: 'ok', messaggio: salvato ? 'Invito cambiato' : 'Invito nuovo' }
}

const stessoStorico = (a: RigaPartecipazione[], b: RigaPartecipazione[]) => {
  const chiavi = (righe: RigaPartecipazione[]) =>
    righe
      .map((r) => [r.gara_codice, r.divisione, r.classe, r.rank, r.posizione, r.totale].join('|'))
      .sort()
      .join('\n')
  return chiavi(a) === chiavi(b)
}

async function schedaAtleta(ctx: Contesto, id: string): Promise<Esecuzione> {
  const atleta = (await ctx.archivio.atleti()).find((a) => a.id === id)
  if (!atleta) return { esito: 'invariato', messaggio: 'Atleta non più attivo' }
  const scheda = leggiSchedaAtleta(
    await leggiHtml(ctx.fonte, richiestaSchedaAtleta(atleta.matricola)),
  )
  if (scheda.matricola !== atleta.matricola) {
    throw new ErroreFormatoFitarco(`La scheda letta è della matricola ${scheda.matricola}`)
  }
  await ctx.archivio.aggiornaAtleta(id, {
    ...datiAtletaDaScheda(scheda),
    scheda_letta_il: new Date().toISOString(),
  })

  // Le gare dello storico che non conosciamo ancora (es. fuori regione).
  const codici = [...new Set(scheda.storico.map((g) => g.codice))]
  const note = new Set((await ctx.archivio.gare(codici)).map((g) => g.codice))
  const nuoveGare = codici
    .filter((c) => !note.has(c))
    .map((c) => rigaGaraDaStorico(scheda.storico.find((g) => g.codice === c)!))
  if (nuoveGare.length > 0) await ctx.archivio.salvaGare(nuoveGare)

  const righe = righeStorico(scheda)
  const vecchie = await ctx.archivio.storico(id)
  const anomalia = controllaStorico(vecchie.length, righe.length)
  if (anomalia) return { esito: 'anomalia', messaggio: anomalia }
  const invariato = stessoStorico(vecchie, righe)
  if (!invariato) await ctx.archivio.salvaStorico(id, righe)

  // Le righe di questo atleta nelle classifiche già salvate (lette quando non era ancora nell'app).
  const collegate = await collegaRighe(ctx, id, codici)
  const extra = collegate > 0 ? `, ${collegate} righe di classifica collegate` : ''
  if (invariato) {
    return {
      esito: nuoveGare.length > 0 || collegate > 0 ? 'ok' : 'invariato',
      messaggio: `Storico invariato (${righe.length} gare)${extra}`,
    }
  }
  return {
    esito: 'ok',
    messaggio: `Storico salvato: ${righe.length} gare (${nuoveGare.length} gare nuove)${extra}`,
  }
}

/**
 * Collega a un atleta le sue righe nelle classifiche già salvate delle gare del suo storico: righe della
 * società 11003 senza collegamento, riconosciute per cognome e nome (come nei PDF). Nessuna richiesta.
 */
async function collegaRighe(ctx: Contesto, atletaId: string, codici: string[]): Promise<number> {
  const daCollegare = await ctx.archivio.righeNonCollegate(codici)
  if (daCollegare.length === 0) return 0
  const atleti = await ctx.archivio.atleti()
  const sue = daCollegare.filter(
    (r) => trovaAtleta({ ...r, societa: { codice: CODICE_SOCIETA } }, atleti) === atletaId,
  )
  if (sue.length > 0) {
    await ctx.archivio.collegaRighe(
      sue.map(({ gara_codice, categoria, ordine }) => ({
        gara_codice,
        categoria,
        ordine,
        atleta_id: atletaId,
      })),
    )
  }
  return sue.length
}

async function risultati(ctx: Contesto, codice: string): Promise<Esecuzione> {
  const [gara] = await ctx.archivio.gare([codice])
  if (!gara) return GARA_TOLTA
  if (gara.dal < inizioClassificheComplete(ctx.oggi)) return GARA_FUORI_FINESTRA
  if (!(await prevista(ctx, gara))) return GARA_NON_PREVISTA
  if (!gara.url_risultati) throw new Error(`Manca il link al PDF della gara ${codice}`)
  const provvisoria = risultatiProvvisori(gara, ctx.oggi)
  const salvata = await ctx.archivio.classificaProvvisoria(codice)
  // Con una classifica già salvata si chiede a Fitarco "è cambiato?": se no (304) non si scarica niente.
  const condizioni =
    salvata !== null && (gara.etag_risultati || gara.modificato_risultati)
      ? { etag: gara.etag_risultati, ultimaModifica: gara.modificato_risultati }
      : undefined
  const file = await ctx.fonte.scarica(gara.url_risultati, condizioni)
  if (!file.ok) {
    if (file.motivo === 'http' && file.dettaglio === '404')
      throw new Error('PDF dei risultati non trovato (404)')
    throw new FitarcoNonRisponde(`Il PDF non si scarica (${file.motivo}: ${file.dettaglio})`)
  }

  if ('invariato' in file) {
    if (salvata === provvisoria) return { esito: 'invariato', messaggio: 'PDF invariato' }
    // Stesso PDF, ma la gara è cambiata di stato (es. omologata): basta cambiare il segno.
    await ctx.archivio.segnaClassificaProvvisoria(codice, provvisoria)
    return {
      esito: 'ok',
      messaggio: provvisoria
        ? 'PDF invariato: la classifica è ancora provvisoria'
        : 'PDF invariato: la classifica è ora definitiva',
    }
  }
  const nuoveCondizioni = {
    etag_risultati: file.etag ?? null,
    modificato_risultati: file.ultimaModifica ?? null,
  }
  const impr = await impronta(file.dati)
  if (impr === gara.impronta_risultati && salvata === provvisoria) {
    // Stesso contenuto: si ricordano solo le nuove condizioni, se sono cambiate.
    if (
      nuoveCondizioni.etag_risultati !== (gara.etag_risultati ?? null) ||
      nuoveCondizioni.modificato_risultati !== (gara.modificato_risultati ?? null)
    ) {
      await ctx.archivio.aggiornaGara(codice, nuoveCondizioni)
    }
    return { esito: 'invariato', messaggio: 'PDF invariato' }
  }

  const letti = leggiRisultati(await estraiRighe(file.dati))
  if (letti.codiceGara && letti.codiceGara !== codice) {
    throw new ErroreFormatoFitarco(`Il PDF è della gara ${letti.codiceGara}`)
  }
  const atleti = await ctx.archivio.atleti()
  const righe = righeClassifica(letti, atleti)
  // Un PDF senza atleti ha un formato che non conosciamo (es. gare "sperimentali"): meglio non salvarlo.
  if (righe.length === 0) {
    return { esito: 'anomalia', messaggio: 'Nessun atleta trovato nel PDF: non salvo niente' }
  }
  await ctx.archivio.salvaClassifica(codice, righe, impr, provvisoria)
  await ctx.archivio.aggiornaGara(codice, nuoveCondizioni)

  const nostre = righe.filter((r) => r.atleta_id !== null).length
  const riepilogo = `${righe.length} atleti, ${nostre} dei nostri${provvisoria ? ', provvisoria' : ''}`
  const anomalie = controllaClassifica(righe, await ctx.archivio.partecipanti(codice))
  if (anomalie.length === 0) return { esito: 'ok', messaggio: riepilogo }
  const nomi = new Map(atleti.map((a) => [a.id, `${a.nome} ${a.cognome}`]))
  const dettagli = anomalie.map(
    (a) =>
      `${nomi.get(a.atletaId) ?? a.atletaId} (${a.divisione}): ${a.motivo === 'non-trovato' ? 'non trovato nel PDF' : 'totale diverso dallo storico'}`,
  )
  return { esito: 'anomalia', messaggio: `${riepilogo}. Controllare: ${dettagli.join('; ')}` }
}

export async function combinazioni(ctx: Contesto) {
  const atleti = await ctx.archivio.atleti()
  // Solo gli archi usati nelle ultime stagioni: un arco lasciato anni fa non ha più una ranking.
  const dal = inizioClassificheComplete(ctx.oggi)
  const storico = (await ctx.archivio.storicoConTipologia()).filter((s) => s.dal >= dal)
  const nostre = combinazioniRanking(
    atleti.map((a) => ({
      id: a.id,
      classiRanking: a.classi_ranking,
      gare: storico.filter((s) => s.atleta_id === a.id),
    })),
  )
  // Con un tecnico regionale servono anche le classifiche della Coppa delle Regioni (senza doppioni).
  if (!atleti.some((a) => a.tecnico_regionale)) return nostre
  const gia = new Set(nostre.map(chiaveClassifica))
  const coppa = CLASSIFICHE_COPPA_REGIONI.filter((c) => !gia.has(chiaveClassifica(c))).map(
    ({ tipo, divisione, classe, genere }) => ({ tipo, divisione, classe, genere, atleti: [] }),
  )
  return [...nostre, ...coppa]
}

/** Esito della lettura di una classifica (ranking) da Fitarco. */
export interface EsitoClassifica extends Esecuzione {
  /** Quanti atleti ha la classifica salvata. */
  atleti: number
}

/**
 * Legge da Fitarco una classifica (ranking) nazionale completa e la salva. Una sola richiesta.
 * Lo usano il controllo del lunedì e il pulsante "Aggiorna" dell'app. La sentinella evita di sostituire
 * una classifica buona con una vuota o incompleta.
 */
export async function aggiornaClassifica(
  ctx: Contesto,
  filtro: FiltroClassifica,
): Promise<EsitoClassifica> {
  const html = await leggiHtml(ctx.fonte, richiestaRanking(filtro))
  // Una combinazione senza atleti (es. un arco che non ha quella classe) non è un errore.
  const letta = html.includes('no-results') ? { totale: 0, categorie: [] } : leggiRanking(html)
  const dati = righeClassificaRanking(letta)
  const salvata = (await ctx.archivio.classificheRanking()).find(
    (c) => chiaveClassifica(c) === chiaveClassifica(filtro),
  )
  const anomalia = controllaRanking(dati.righe.length, dati.totale, salvata?.totale ?? null)
  if (anomalia) return { esito: 'anomalia', messaggio: anomalia, atleti: salvata?.totale ?? 0 }
  await ctx.archivio.salvaClassificaRanking(filtro, dati)
  const nostri = dati.righe.filter((r) => r.societa_codice === CODICE_SOCIETA).length
  return {
    esito: 'ok',
    messaggio: `${dati.righe.length} atleti, ${nostri} dei nostri`,
    atleti: dati.righe.length,
  }
}

async function ranking(ctx: Contesto, chiave: string): Promise<Esecuzione> {
  const filtro = filtroDaChiave(chiave)
  if (!filtro) return { esito: 'invariato', messaggio: 'Classifica non valida: lettura tolta' }
  const { esito, messaggio } = await aggiornaClassifica(ctx, filtro)
  return { esito, messaggio }
}

export const ESECUTORI: Record<
  TipoLettura,
  (ctx: Contesto, chiave: string) => Promise<Esecuzione>
> = {
  calendario,
  'scheda-gara': schedaGara,
  invito,
  'scheda-atleta': schedaAtleta,
  risultati,
  ranking,
}
