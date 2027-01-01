// Funzione del server "aggiorna-classifica": il pulsante "Aggiorna" del tab Classifica (Fase 5).
// Rilegge da Fitarco una classifica (ranking) completa e la salva, se è consentito: solo i membri,
// la stessa classifica al massimo ogni 6 ore (regole in _shared/aggiornamento/aggiorna-classifica.ts).
//
// Corpo della richiesta: { "tipo": "I", "divisione": "OL", "classe": "S", "genere": "M" }
// Pubblicazione: npx supabase functions deploy aggiorna-classifica --use-api
import { gestisciAggiornaClassifica, dataItaliana } from '../_shared/aggiornamento/index.ts'
import { clienteChiamante, clienteServizio } from '../_shared/clienti.ts'
import { creaClientFitarco } from '../_shared/fitarco/index.ts'
import { gestoreApp, leggiCorpo } from '../_shared/http.ts'
import { archivioSupabase } from '../aggiorna-fitarco/archivio.ts'

Deno.serve(
  gestoreApp('aggiorna-classifica', async (req) =>
    gestisciAggiornaClassifica(await leggiCorpo(req), {
      ctx: {
        archivio: archivioSupabase(clienteServizio()),
        fonte: creaClientFitarco(),
        oggi: dataItaliana(new Date()).giorno,
      },
      chiamanteMembro: () => clienteChiamante(req).e('e_membro'),
      adesso: () => new Date(),
    }),
  ),
)
