// Funzione del server "aggiorna-atleta": legge subito la scheda Fitarco di un atleta appena aggiunto
// (la chiama l'app quando l'amministratore aggiunge un atleta). Solo l'amministratore.
// Regole in _shared/aggiornamento/aggiorna-atleta.ts.
// Pubblicazione: npx supabase functions deploy aggiorna-atleta --use-api
import { gestisciAggiornaAtleta, dataItaliana } from '../_shared/aggiornamento/index.ts'
import { clienteChiamante, clienteServizio } from '../_shared/clienti.ts'
import { creaClientFitarco } from '../_shared/fitarco/index.ts'
import { gestoreApp } from '../_shared/http.ts'
import { archivioSupabase } from '../aggiorna-fitarco/archivio.ts'

Deno.serve(
  gestoreApp('aggiorna-atleta', async (req) =>
    gestisciAggiornaAtleta({
      ctx: {
        archivio: archivioSupabase(clienteServizio()),
        fonte: creaClientFitarco(),
        oggi: dataItaliana(new Date()).giorno,
      },
      chiamanteAmministratore: () => clienteChiamante(req).e('e_amministratore'),
      adesso: () => Date.now(),
    }),
  ),
)
