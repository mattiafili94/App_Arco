/**
 * Avvisi del server all'amministratore (scheda B di dicembre, Mattia 7/12/2026): quando Fitarco blocca le letture,
 * quando una lettura dà dati strani (anomalia della sentinella) e quando una stessa lettura fallisce più volte di fila.
 *
 * Il giro li mette in coda (`Archivio.accodaAvvisoSistema`, tabella `avvisi_sistema`, senza raffiche: lo stesso
 * problema avvisa una volta sola in 7 giorni); il server li manda ai telefoni degli amministratori con l'avviso
 * acceso. Di notte non parte niente (la stessa fascia del controllo automatico: 7:00–22:59, ora italiana).
 */
import { dataItaliana } from '../date.ts'
import {
  VALIDITA_NOTIFICA_MS,
  type Inviatore,
  type Iscrizione,
  type RiepilogoInvio,
} from './notifiche.ts'

export type TipoAvvisoSistema = 'blocco' | 'anomalia' | 'errore'

/** Un avviso da mettere in coda. `chiave` dice cosa riguarda: due avvisi con la stessa chiave non si ripetono. */
export interface NuovoAvvisoSistema {
  tipo: TipoAvvisoSistema
  chiave: string
  titolo: string
  testo: string
}

/** Un avviso in coda (tabella `avvisi_sistema`). */
export interface AvvisoSistema extends NuovoAvvisoSistema {
  id: number
  creato_il: string
}

/** Dopo quanti tentativi falliti di fila di una stessa lettura si avvisa (`coda_letture.tentativi`). */
export const TENTATIVI_PER_AVVISO = 3

/** Per quanto tempo lo stesso problema non avvisa di nuovo (stesso valore in `accoda_avviso_sistema`, migrazione). */
export const SILENZIO_AVVISO_SISTEMA_GIORNI = 7

/** Dalle 7:00 alle 22:59 (ora italiana): come il controllo automatico. */
const ORA_INIZIO = 7
const ORA_FINE = 23

/** Quanto si può mandare adesso? Non di notte. */
export const avvisiSistemaInOrario = (istante: Date) => {
  const { ora } = dataItaliana(istante)
  return ora >= ORA_INIZIO && ora < ORA_FINE
}

const FORMATO_ORA = new Intl.DateTimeFormat('it-IT', {
  timeZone: 'Europe/Rome',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** "12:30" (ora italiana). */
const oraMinuti = (istante: Date) => FORMATO_ORA.format(istante)

/** Il messaggio dell'errore in breve: una riga, al massimo `massimo` caratteri. */
export function accorcia(testo: string, massimo = 120): string {
  const riga = testo.replace(/\s+/g, ' ').trim()
  return riga.length <= massimo ? riga : `${riga.slice(0, massimo - 1).trimEnd()}…`
}

/** Fitarco ha bloccato le letture a `quando`: riprendono dopo `pausaMs`. */
export function avvisoBlocco(quando: Date, pausaMs: number): NuovoAvvisoSistema {
  const ripresa = new Date(quando.getTime() + pausaMs)
  const stessoGiorno = dataItaliana(quando).giorno === dataItaliana(ripresa).giorno
  return {
    tipo: 'blocco',
    // Un blocco = un avviso: dentro la pausa non si legge, quindi non ce ne sono altri.
    chiave: quando.toISOString(),
    titolo: 'Fitarco ha bloccato le letture',
    testo: `Fitarco ha bloccato le letture alle ${oraMinuti(quando)}: riprendono ${stessoGiorno ? '' : 'domani '}alle ${oraMinuti(ripresa)}.`,
  }
}

/** Dati strani: la sentinella non ha salvato la lettura. */
export function avvisoAnomalia(
  tipo: string,
  chiave: string,
  messaggio: string,
): NuovoAvvisoSistema {
  return {
    tipo: 'anomalia',
    chiave: `${tipo}|${chiave}`,
    titolo: 'Dati strani da Fitarco',
    testo: `Dati strani nella lettura ${tipo} ${chiave}: ${accorcia(messaggio)}. Non salvati.`,
  }
}

/** La stessa lettura è fallita `tentativi` volte di fila. */
export function avvisoErroreRipetuto(
  tipo: string,
  chiave: string,
  tentativi: number,
  messaggio: string,
): NuovoAvvisoSistema {
  return {
    tipo: 'errore',
    chiave: `${tipo}|${chiave}`,
    titolo: 'Lettura fallita più volte',
    testo: `La lettura ${tipo} ${chiave} è fallita ${tentativi} volte di fila: ${accorcia(messaggio)}.`,
  }
}

// --- Invio ----------------------------------------------------------------------------------------

export interface ArchivioSistema {
  avvisiSistemaDaInviare(): Promise<AvvisoSistema[]>
  /** I telefoni degli amministratori con l'avviso del server acceso. */
  destinatariSistema(): Promise<Iscrizione[]>
  segnaAvvisoSistemaInviato(id: number): Promise<void>
  togliIscrizioni(endpoint: string[]): Promise<void>
}

/** Cosa riceve il telefono: toccando si apre Impostazioni. */
export const messaggioAvvisoSistema = (a: Pick<AvvisoSistema, 'titolo' | 'testo'>) =>
  JSON.stringify({ titolo: a.titolo, testo: a.testo, url: '/impostazioni' })

/**
 * Manda gli avvisi del server agli amministratori. Stesse regole delle altre notifiche: senza telefoni l'avviso si
 * chiude; se la consegna fallisce per tutti riprova al giro dopo, ma per 2 giorni al massimo; i telefoni che non
 * esistono più si tolgono. Di notte non parte niente: restano in coda per la mattina.
 */
export async function inviaAvvisiSistema(
  archivio: ArchivioSistema,
  invia: Inviatore,
  adesso: Date,
): Promise<RiepilogoInvio> {
  const riepilogo: RiepilogoInvio = { notifiche: 0, inviate: 0, scadute: 0, errori: 0 }
  if (!avvisiSistemaInOrario(adesso)) return riepilogo
  const scadute = new Set<string>()
  for (const a of await archivio.avvisiSistemaDaInviare()) {
    riepilogo.notifiche++
    if (adesso.getTime() - Date.parse(a.creato_il) > VALIDITA_NOTIFICA_MS) {
      await archivio.segnaAvvisoSistemaInviato(a.id)
      continue
    }
    const messaggio = messaggioAvvisoSistema(a)
    let riuscite = 0
    let fallite = 0
    for (const i of await archivio.destinatariSistema()) {
      if (scadute.has(i.endpoint)) continue
      const esito = await invia(i, messaggio).catch(() => 'errore' as const)
      if (esito === 'ok') riuscite++
      else if (esito === 'scaduta') scadute.add(i.endpoint)
      else fallite++
    }
    riepilogo.inviate += riuscite
    riepilogo.errori += fallite
    if (riuscite > 0 || fallite === 0) await archivio.segnaAvvisoSistemaInviato(a.id)
  }
  riepilogo.scadute = scadute.size
  if (scadute.size > 0) await archivio.togliIscrizioni([...scadute])
  return riepilogo
}
