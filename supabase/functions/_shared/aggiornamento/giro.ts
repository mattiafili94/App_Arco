/** Un giro di lavoro del motore: sceglie le letture dalla lista e le esegue. */
import { pianificaLetture, inizioClassificheComplete, type TipoLettura } from './pianifica.ts'
import { chiaveClassifica, PRIORITA_CLASSIFICA, pianificaClassifiche } from './classifica.ts'
import {
  type Esito,
  type Contesto,
  PREFISSO_BLOCCO,
  PAUSA_DOPO_BLOCCO_MS,
  FitarcoNonRisponde,
  statoPianificazione,
} from './archivio.ts'
import { combinazioni, ESECUTORI } from './letture.ts'
import {
  avvisoAnomalia,
  avvisoBlocco,
  avvisoErroreRipetuto,
  TENTATIVI_PER_AVVISO,
  type NuovoAvvisoSistema,
} from './avvisi-sistema.ts'

/**
 * Letture che richiedono molto calcolo (PDF, calendari, classifiche di centinaia di atleti): poche per
 * chiamata. Le classifiche del lunedì partono così una per giro, cioè ogni 15 minuti.
 */
const PESANTI = new Set<TipoLettura>(['risultati', 'calendario', 'ranking'])

export const PRIORITA_RANKING = PRIORITA_CLASSIFICA

/** Quante letture in lista si guardano a ogni giro. */
export const LAVORI_DA_GUARDARE = 200

/** Mette in lista le classifiche (ranking) dei nostri atleti, a mano (azione "ranking"). */
export async function accodaRanking(ctx: Contesto): Promise<number> {
  const lista = (await combinazioni(ctx)).map((c) => ({
    tipo: 'ranking' as const,
    chiave: chiaveClassifica(c),
    priorita: PRIORITA_RANKING,
  }))
  await ctx.archivio.accoda(lista)
  return lista.length
}

// --- Un giro di lavoro --------------------------------------------------------------------------

export interface OpzioniGiro {
  /** Quante letture al massimo in questa chiamata. */
  massimo: number
  /** Quante letture "pesanti" al massimo (il piano gratuito dà poco tempo di calcolo). */
  massimoPesanti: number
  /** Non iniziare letture nuove dopo questo istante (ms). */
  scadenza: number
  /** Se c'è, si fanno solo letture di questi tipi (le altre restano in lista per il prossimo giro). */
  soloTipi?: readonly TipoLettura[]
  adesso?: () => number
}

export interface Riepilogo {
  pianificate: number
  eseguite: { tipo: TipoLettura; chiave: string; esito: Esito; messaggio: string }[]
  /** Perché il giro si è fermato prima, se è successo. */
  fermato: string | null
}

/** Ritardo prima di riprovare una lettura fallita: 1 ora, 2, 4… fino a un giorno. */
export function ritardoNuovoTentativo(tentativi: number): number {
  return Math.min(24, 2 ** tentativi) * 3_600_000
}

/** Mette in coda un avviso per l'amministratore. Se non ci riesce la lettura va avanti lo stesso. */
async function avvisa(ctx: Contesto, avviso: NuovoAvvisoSistema) {
  try {
    await ctx.archivio.accodaAvvisoSistema(avviso)
  } catch {
    // L'avviso è un di più: non deve fermare le letture.
  }
}

export async function giro(ctx: Contesto, opzioni: OpzioniGiro): Promise<Riepilogo> {
  const adesso = opzioni.adesso ?? Date.now

  // Se di recente Fitarco non ha risposto, non si legge niente: lo si lascia riposare.
  const blocco = await ctx.archivio.ultimoBlocco()
  if (blocco !== null && adesso() - blocco < PAUSA_DOPO_BLOCCO_MS) {
    const ripresa = new Date(blocco + PAUSA_DOPO_BLOCCO_MS)
    return {
      pianificate: 0,
      eseguite: [],
      fermato: `In pausa: Fitarco non ha risposto, si riprova dopo ${ripresa.toISOString()}`,
    }
  }

  // A inizio anno la stagione più vecchia esce dalle "classifiche complete": restano i nostri atleti.
  const potate = await ctx.archivio.potaClassifiche(inizioClassificheComplete(ctx.oggi))
  if (potate > 0) {
    await ctx.archivio.registra({
      tipo: 'risultati',
      chiave: `potatura ${inizioClassificheComplete(ctx.oggi)}`,
      esito: 'ok',
      messaggio: `Tolte ${potate} righe di altre società dalle classifiche delle gare vecchie`,
      richieste: 0,
    })
  }

  // Le gare uscite dalla finestra restano solo se le hanno fatte i nostri atleti.
  const inizioFinestra = inizioClassificheComplete(ctx.oggi)
  const gareTolte = await ctx.archivio.potaGare(inizioFinestra)
  if (gareTolte > 0) {
    await ctx.archivio.registra({
      tipo: 'calendario',
      chiave: `gare passate ${inizioFinestra}`,
      esito: 'ok',
      messaggio: `Tolte ${gareTolte} gare degli anni passati senza nostri atleti`,
      richieste: 0,
    })
  }

  const piano = [
    ...pianificaLetture(statoPianificazione(await ctx.archivio.stato(), ctx.oggi)),
    // Classifiche: le nostre se mancano, e il lunedì dalle 10 quelle già scaricate.
    ...pianificaClassifiche(
      new Date(adesso()),
      await combinazioni(ctx),
      await ctx.archivio.classificheRanking(),
    ),
  ]
  await ctx.archivio.accoda(piano)

  const riepilogo: Riepilogo = { pianificate: piano.length, eseguite: [], fermato: null }
  let pesanti = 0
  // Si guarda avanti nella lista: se in cima ci sono tante letture pesanti (ne basta una per
  // chiamata), si trovano comunque quelle leggere più in basso.
  for (const lavoro of await ctx.archivio.prossime(LAVORI_DA_GUARDARE)) {
    if (riepilogo.eseguite.length >= opzioni.massimo) break
    if (adesso() >= opzioni.scadenza) {
      riepilogo.fermato = 'Tempo finito: si continua alla prossima chiamata'
      break
    }
    if (opzioni.soloTipi && !opzioni.soloTipi.includes(lavoro.tipo)) continue
    const pesante = PESANTI.has(lavoro.tipo)
    if (pesante && pesanti >= opzioni.massimoPesanti) continue
    if (pesante) pesanti++

    const prima = ctx.fonte.richiesteFatte
    const fatte = () => ctx.fonte.richiesteFatte - prima
    try {
      const r = await ESECUTORI[lavoro.tipo](ctx, lavoro.chiave)
      await ctx.archivio.completa(lavoro.tipo, lavoro.chiave)
      // Solo le colonne del diario (non `tentativi` della lista di lavoro).
      await ctx.archivio.registra({
        tipo: lavoro.tipo,
        chiave: lavoro.chiave,
        esito: r.esito,
        messaggio: r.messaggio,
        richieste: fatte(),
      })
      riepilogo.eseguite.push({ tipo: lavoro.tipo, chiave: lavoro.chiave, ...r })
      // Dati strani, non salvati: l'amministratore lo viene a sapere subito.
      if (r.esito === 'anomalia') {
        await avvisa(ctx, avvisoAnomalia(lavoro.tipo, lavoro.chiave, r.messaggio))
      }
    } catch (errore) {
      const testo = errore instanceof Error ? errore.message : String(errore)
      // Il prefisso segna nel diario i "blocchi": servono per la pausa generale.
      const messaggio = errore instanceof FitarcoNonRisponde ? `${PREFISSO_BLOCCO}${testo}` : testo
      const tentativi = lavoro.tentativi + 1
      const quando = new Date(adesso() + ritardoNuovoTentativo(tentativi))
      await ctx.archivio.rimanda(lavoro.tipo, lavoro.chiave, tentativi, messaggio, quando)
      await ctx.archivio.registra({
        tipo: lavoro.tipo,
        chiave: lavoro.chiave,
        esito: 'errore',
        messaggio,
        richieste: fatte(),
      })
      riepilogo.eseguite.push({
        tipo: lavoro.tipo,
        chiave: lavoro.chiave,
        esito: 'errore',
        messaggio,
      })
      if (errore instanceof FitarcoNonRisponde) {
        await avvisa(ctx, avvisoBlocco(new Date(adesso()), PAUSA_DOPO_BLOCCO_MS))
        riepilogo.fermato = messaggio
        break
      }
      if (tentativi >= TENTATIVI_PER_AVVISO) {
        await avvisa(ctx, avvisoErroreRipetuto(lavoro.tipo, lavoro.chiave, tentativi, testo))
      }
    }
  }
  return riepilogo
}
