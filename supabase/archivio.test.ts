// L'archivio vero del motore (funzione aggiorna-fitarco) con la libreria vera di Supabase e un server finto che,
// come quello vero, non restituisce mai più di `max_rows` righe (supabase/config.toml).
import { createClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { archivioSupabase } from './functions/aggiorna-fitarco/archivio.ts'

const MAX_RIGHE = 1000

interface Riga {
  atleta_id: string
  divisione: string
  gare: { tipologia: string; dal: string }
}

/** Un server con queste partecipazioni: capisce solo il filtro sulla data della gara. */
function serverCon(righe: Riga[]) {
  const richieste: URL[] = []
  const db = createClient('http://supabase.finto', 'chiave-finta', {
    auth: { persistSession: false },
    global: {
      fetch: async (indirizzo) => {
        const url = new URL(indirizzo instanceof Request ? indirizzo.url : indirizzo)
        richieste.push(url)
        const dal = /^gte\.(.+)$/.exec(url.searchParams.get('gare.dal') ?? '')?.[1]
        // Senza `!inner` il filtro toglierebbe solo la gara, non la riga.
        const soloConGara = (url.searchParams.get('select') ?? '').includes('gare!inner(')
        const trovate = righe
          .map((r) => (dal && r.gare.dal < dal ? { ...r, gare: null } : r))
          .filter((r) => r.gare !== null || !soloConGara)
        return Response.json(trovate.slice(0, MAX_RIGHE))
      },
    },
  })
  return { archivio: archivioSupabase(db as never), richieste }
}

const gara = (atleta_id: string, divisione: string, dal: string): Riga => ({
  atleta_id,
  divisione,
  gare: { tipologia: '18 m', dal },
})

describe('storicoConTipologia', () => {
  it('trova le gare recenti anche se lo storico ha più di 1000 righe', async () => {
    const vecchie = Array.from({ length: MAX_RIGHE }, () => gara('a1', 'OL', '2017-01-07'))
    const { archivio } = serverCon([...vecchie, gara('a2', 'CO', '2026-12-19')])
    expect(await archivio.storicoConTipologia('2026-01-01')).toEqual([
      { atleta_id: 'a2', divisione: 'CO', tipologia: '18 m', dal: '2026-12-19' },
    ])
  })

  it('tiene il primo giorno della finestra e basta una richiesta', async () => {
    const { archivio, richieste } = serverCon([
      gara('a1', 'OL', '2025-12-31'),
      gara('a1', 'OL', '2026-01-01'),
    ])
    const righe = await archivio.storicoConTipologia('2026-01-01')
    expect(righe.map((r) => r.dal)).toEqual(['2026-01-01'])
    expect(richieste).toHaveLength(1)
  })
})
