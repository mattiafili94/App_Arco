/**
 * La parte uguale delle funzioni del server chiamate dall'app (aggiorna-atleta, aggiorna-classifica, crea-accesso):
 * da quali indirizzi si possono chiamare (CORS), solo POST, risposte ed errori.
 */

export const INDIRIZZO_APP = 'https://arcieri-eugubini.pages.dev'

const ORIGINI_AMMESSE = [INDIRIZZO_APP, 'http://localhost:5173', 'http://localhost:4173']

/** Le anteprime delle PR su Cloudflare Pages. */
const ANTEPRIMA = /^https:\/\/[a-z0-9-]+\.arcieri-eugubini\.pages\.dev$/

export function intestazioniCors(origine: string | null): Record<string, string> {
  const ammessa = origine && (ORIGINI_AMMESSE.includes(origine) || ANTEPRIMA.test(origine))
  return {
    'Access-Control-Allow-Origin': ammessa ? origine : INDIRIZZO_APP,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

/** Il corpo JSON della richiesta, o `null` se non è valido: lo rifiuta poi la logica di ogni funzione. */
export const leggiCorpo = (req: Request): Promise<unknown> => req.json().catch(() => null)

/** Il gestore da dare a `Deno.serve`. `nome` serve solo a riconoscere gli errori nel diario di Supabase. */
export function gestoreApp(
  nome: string,
  rispondi: (req: Request) => Promise<{ stato: number; corpo: unknown }>,
): (req: Request) => Promise<Response> {
  return async (req) => {
    const headers = intestazioniCors(req.headers.get('Origin'))
    if (req.method === 'OPTIONS') return new Response('ok', { headers })
    if (req.method !== 'POST') return new Response('Metodo non ammesso', { status: 405, headers })
    try {
      const { stato, corpo } = await rispondi(req)
      return Response.json(corpo, { status: stato, headers })
    } catch (e) {
      console.error(nome, e)
      return Response.json(
        { errore: 'Errore del server. Riprova tra poco.' },
        { status: 500, headers },
      )
    }
  }
}
