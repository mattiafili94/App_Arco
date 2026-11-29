/** Una risposta di Supabase: interessa solo se c'è stato un errore. */
type Risposta = { error: unknown }

export const MESSAGGIO_SENZA_RETE = 'Serve la rete. Riprova quando sei connesso.'
export const MESSAGGIO_NON_RIUSCITO = 'Non riuscito. Riprova tra poco.'

const senzaRete = () => typeof navigator !== 'undefined' && !navigator.onLine

/**
 * Un'azione che si fa solo online sul server (sondaggi, atleti seguiti, ruoli): senza rete non parte e dice
 * "Serve la rete…"; se il server risponde con un errore dice "Non riuscito…". Non si mostra mai l'errore tecnico.
 */
export async function azioneConRete(chiamata: () => PromiseLike<Risposta>): Promise<void> {
  if (senzaRete()) throw new Error(MESSAGGIO_SENZA_RETE)
  const { error } = await chiamata()
  if (error) throw new Error(MESSAGGIO_NON_RIUSCITO)
}

/** Come `azioneConRete`, per le azioni in cui serve anche la risposta del server. */
export async function datiConRete<T>(
  chiamata: () => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<T> {
  let dati: unknown
  await azioneConRete(async () => {
    const risposta = await chiamata()
    dati = risposta.data
    return risposta
  })
  return dati as T
}
