/**
 * L'invio di una coda di avvisi ai telefoni (Web Push): un solo giro per inviti, programma, sondaggi e avvisi del
 * server. Ogni tipo di avviso dice solo cosa scrivere, a chi mandarlo e come chiuderlo (`RegoleInvio`).
 */

/** Quanto resta valida una notifica non ancora partita: poi non ha più senso mandarla. */
export const VALIDITA_NOTIFICA_MS = 2 * 24 * 3_600_000

/** Un telefono registrato (tabella `iscrizioni_push`). */
export interface Iscrizione {
  endpoint: string
  p256dh: string
  auth: string
}

/** Manda un messaggio a un telefono. "scaduta": il telefono non esiste più (registrazione da togliere). */
export type Inviatore = (
  iscrizione: Iscrizione,
  messaggio: string,
) => Promise<'ok' | 'scaduta' | 'errore'>

export interface RiepilogoInvio {
  notifiche: number
  inviate: number
  scadute: number
  errori: number
}

export interface RegoleInvio<T> {
  /** Quando è nato l'avviso (data e ora ISO). */
  creatoIl(avviso: T): string
  /** L'avviso non serve più (es. il sondaggio è già chiuso): si chiude senza mandarlo. */
  superato?(avviso: T): boolean
  /** Cosa riceve il telefono. */
  messaggio(avviso: T): string
  destinatari(avviso: T): Promise<Iscrizione[]>
  /** Segna l'avviso come mandato: non parte più. */
  chiudi(avviso: T): Promise<void>
  togliIscrizioni(endpoint: string[]): Promise<void>
}

/**
 * Manda gli avvisi in coda.
 * - Senza telefoni l'avviso si chiude lo stesso (chi si registra dopo non riceve il passato).
 * - Se la consegna fallisce per tutti (rete, servizio push giù), resta in coda e riprova al prossimo giro, ma solo
 *   per 2 giorni. Se riesce per qualcuno si chiude: gli altri non ricevono doppioni.
 * - I telefoni che non esistono più si provano una volta sola e si tolgono alla fine.
 */
export async function inviaCoda<T>(
  coda: readonly T[],
  invia: Inviatore,
  adesso: Date,
  // Il tipo dell'avviso lo decide la coda, non le regole.
  regole: RegoleInvio<NoInfer<T>>,
): Promise<RiepilogoInvio> {
  const riepilogo: RiepilogoInvio = { notifiche: 0, inviate: 0, scadute: 0, errori: 0 }
  const scadute = new Set<string>()

  for (const avviso of coda) {
    riepilogo.notifiche++
    const vecchio = adesso.getTime() - Date.parse(regole.creatoIl(avviso)) > VALIDITA_NOTIFICA_MS
    if (vecchio || regole.superato?.(avviso)) {
      await regole.chiudi(avviso)
      continue
    }
    const messaggio = regole.messaggio(avviso)
    let riuscite = 0
    let fallite = 0
    for (const i of await regole.destinatari(avviso)) {
      if (scadute.has(i.endpoint)) continue
      const esito = await invia(i, messaggio).catch(() => 'errore' as const)
      if (esito === 'ok') riuscite++
      else if (esito === 'scaduta') scadute.add(i.endpoint)
      else fallite++
    }
    riepilogo.inviate += riuscite
    riepilogo.errori += fallite
    if (riuscite > 0 || fallite === 0) await regole.chiudi(avviso)
  }

  riepilogo.scadute = scadute.size
  if (scadute.size > 0) await regole.togliIscrizioni([...scadute])
  return riepilogo
}
