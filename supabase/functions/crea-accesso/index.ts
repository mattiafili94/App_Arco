// Funzione del server "crea-accesso": crea o revoca il link personale di un atleta.
// La usa solo l'amministratore dall'app (pagina Amministrazione).
//
// La chiave di servizio (SUPABASE_SERVICE_ROLE_KEY) la fornisce Supabase al server: non sta
// mai nell'app né nella repo. INDIRIZZO_APP si imposta con:
//   npx supabase secrets set INDIRIZZO_APP=https://arcieri-eugubini.pages.dev
import { clienteChiamante, clienteServizio } from '../_shared/clienti.ts'
import { gestisciCreaAccesso } from '../_shared/crea-accesso.ts'
import { gestoreApp, INDIRIZZO_APP, leggiCorpo } from '../_shared/http.ts'

Deno.serve(
  gestoreApp('crea-accesso', async (req) => {
    const chiamante = clienteChiamante(req)
    const servizio = clienteServizio()
    return gestisciCreaAccesso(await leggiCorpo(req), {
      indirizzoApp: Deno.env.get('INDIRIZZO_APP') ?? INDIRIZZO_APP,
      utenteChiamante: () => chiamante.utente(),
      chiamanteAmministratore: () => chiamante.e('e_amministratore'),
      async leggiAtleta(id) {
        const { data } = await servizio
          .from('atleti')
          .select('id, matricola, utente_id')
          .eq('id', id)
          .maybeSingle()
        return data ? { id: data.id, matricola: data.matricola, utenteId: data.utente_id } : null
      },
      async eliminaAccesso(utenteId) {
        const { error } = await servizio.auth.admin.deleteUser(utenteId)
        if (error && error.status !== 404) throw error
      },
      async creaAccesso(email, password, atletaId) {
        const { data, error } = await servizio.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          app_metadata: { atleta_id: atletaId },
        })
        if (error || !data.user) throw error ?? new Error('Accesso non creato')
        return data.user.id
      },
      async collegaAccesso(atletaId, utenteId) {
        const { error } = await servizio
          .from('atleti')
          .update({ utente_id: utenteId })
          .eq('id', atletaId)
        if (error) throw error
      },
    })
  }),
)
