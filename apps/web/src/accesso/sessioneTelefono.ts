/** Dove supabase-js salva la sessione sul telefono. */
export const CHIAVE_SESSIONE = 'arco.sessione'

/**
 * L'utente dell'accesso salvato sul telefono, anche se scaduto: si legge senza rete e senza aspettare.
 * `supabase.auth.getSession()` invece, quando è passata un'ora, prima prova a rinnovarlo: senza rete insiste per
 * quasi mezzo minuto e poi risponde "nessun accesso". `null` se non c'è o non si capisce.
 */
export function utenteSalvato(): string | null {
  try {
    const sessione = JSON.parse(localStorage.getItem(CHIAVE_SESSIONE) ?? 'null') as {
      refresh_token?: unknown
      user?: { id?: unknown }
    } | null
    const id = sessione?.user?.id
    // Senza il codice di rinnovo l'accesso non può più tornare valido.
    return typeof id === 'string' && id && sessione?.refresh_token ? id : null
  } catch {
    return null
  }
}

/** Toglie l'accesso dal telefono, senza chiedere niente al server. */
export function dimenticaSessione() {
  try {
    localStorage.removeItem(CHIAVE_SESSIONE)
  } catch {
    // memoria non disponibile: non c'è niente da togliere
  }
}
