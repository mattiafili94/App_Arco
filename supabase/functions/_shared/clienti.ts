// I collegamenti al database delle funzioni del server.
import { createClient } from 'npm:@supabase/supabase-js@2.117.3'

const indirizzo = () => Deno.env.get('SUPABASE_URL')!

/** Con la chiave di servizio: può leggere e scrivere tutto. La chiave la fornisce Supabase al server. */
export const clienteServizio = () =>
  createClient(indirizzo(), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

/** "Come il chiamante": vede solo quello che può vedere lui. Serve a sapere chi è e cosa può fare. */
export function clienteChiamante(req: Request) {
  const db = createClient(indirizzo(), Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  return {
    async utente(): Promise<string | null> {
      const { data } = await db.auth.getUser()
      return data.user?.id ?? null
    },
    /** La risposta del database: in caso di errore è no. */
    async e(ruolo: 'e_membro' | 'e_amministratore'): Promise<boolean> {
      const { data, error } = await db.rpc(ruolo)
      return !error && data === true
    },
  }
}
