import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { creaRemotoSupabase } from './remotoSupabase'

/** Cliente Supabase finto: registra le funzioni chiamate e risponde con quello che si indica. */
function clienteFinto(risposta: { data: unknown; error: { message: string } | null }) {
  const chiamate: [string, unknown][] = []
  const cliente = {
    rpc: async (nome: string, argomenti: unknown) => (chiamate.push([nome, argomenti]), risposta),
  }
  return { cliente: cliente as unknown as SupabaseClient, chiamate }
}

describe('sincronizzazione con Supabase', () => {
  it('chiede le novità di tutte le tabelle con una funzione del database', async () => {
    const risposta = {
      tabelle: { gare: { righe: [{ codice: 'R1' }], cursore: { codice: 'R1' } } },
      eliminazioni: [{ id: 5, tabella: 'gare', chiave: { codice: 'R0' } }],
      ultima_eliminazione: 5,
      altro: false,
    }
    const { cliente, chiamate } = clienteFinto({ data: risposta, error: null })
    const cursori = { classifiche: { dal: '2026-11-01T00:00:00.000Z' } }
    expect(
      await creaRemotoSupabase(cliente).cambiamenti({ cursori, eliminazione: 4, limite: 2000 }),
    ).toEqual(risposta)
    expect(chiamate).toEqual([
      ['cambiamenti', { p_cursori: cursori, p_eliminazione: 4, p_limite: 2000 }],
    ])
  })

  it('salva un giorno di allenamento con la funzione del server e restituisce la riga che vale', async () => {
    const giorno = {
      atleta_id: 'a1',
      giorno: '2026-11-10',
      programma: '60 frecce',
      fatto: true,
      frecce_libere: 60,
      nota: 'bene',
      modificato_il: '2026-11-10T10:00:00.000Z',
    }
    const chiamate: [string, unknown][] = []
    const cliente = {
      rpc: async (nome: string, argomenti: unknown) => {
        chiamate.push([nome, argomenti])
        return { data: { ...giorno, aggiornato_il: '2026-11-10T10:00:01+00:00' }, error: null }
      },
    } as unknown as SupabaseClient
    const r = await creaRemotoSupabase(cliente).salvaAllenamento(giorno)
    expect(r.aggiornato_il).toBe('2026-11-10T10:00:01+00:00')
    expect(chiamate).toEqual([
      [
        'salva_allenamento_giorno',
        {
          p_atleta: 'a1',
          p_giorno: '2026-11-10',
          p_programma: '60 frecce',
          p_fatto: true,
          p_frecce_libere: 60,
          p_nota: 'bene',
          p_modificato_il: '2026-11-10T10:00:00.000Z',
          p_programma_modificato_il: null,
        },
      ],
    ])
  })

  it('un errore nel salvataggio dell’allenamento si segnala (la riga resta da inviare)', async () => {
    const cliente = {
      rpc: async () => ({ data: null, error: { message: 'Accesso non valido' } }),
    } as unknown as SupabaseClient
    await expect(
      creaRemotoSupabase(cliente).salvaAllenamento({
        atleta_id: 'a1',
        giorno: '2026-11-10',
        programma: '',
        fatto: false,
        frecce_libere: 0,
        nota: '',
        modificato_il: '2026-11-10T10:00:00.000Z',
      }),
    ).rejects.toThrow('Accesso non valido')
  })

  it('salva una simulazione di gara con la funzione del server', async () => {
    const simulazione = {
      id: '20000000-0000-0000-0000-000000000001',
      atleta_id: 'a1',
      giorno: '2026-11-12',
      formato: '70m' as const,
      distanza: 60 as const,
      bersaglio: '122' as const,
      frecce: ['X', '10'] as ('X' | '10')[],
      conclusa: false,
      eliminata: false,
      creata_il: '2026-11-12T08:00:00.000Z',
      modificato_il: '2026-11-12T09:00:00.000Z',
    }
    const chiamate: [string, unknown][] = []
    const cliente = {
      rpc: async (nome: string, argomenti: unknown) => {
        chiamate.push([nome, argomenti])
        return { data: { ...simulazione, aggiornato_il: '2026-11-12T09:00:01+00:00' }, error: null }
      },
    } as unknown as SupabaseClient
    const r = await creaRemotoSupabase(cliente).salvaSimulazione(simulazione)
    expect(r.aggiornato_il).toBe('2026-11-12T09:00:01+00:00')
    expect(chiamate).toEqual([
      [
        'salva_simulazione',
        {
          p_id: simulazione.id,
          p_atleta: 'a1',
          p_giorno: '2026-11-12',
          p_formato: '70m',
          p_distanza: 60,
          p_bersaglio: '122',
          p_frecce: ['X', '10'],
          p_note: null,
          p_posizioni: null,
          p_compound: null,
          p_conclusa: false,
          p_eliminata: false,
          p_creata_il: '2026-11-12T08:00:00.000Z',
          p_modificato_il: '2026-11-12T09:00:00.000Z',
        },
      ],
    ])
  })

  it('un errore nel salvataggio della simulazione si segnala (la riga resta da inviare)', async () => {
    const cliente = {
      rpc: async () => ({ data: null, error: { message: 'Accesso non valido' } }),
    } as unknown as SupabaseClient
    await expect(
      creaRemotoSupabase(cliente).salvaSimulazione({
        id: 'x',
        atleta_id: 'a1',
        giorno: '2026-11-12',
        formato: '18m',
        distanza: null,
        bersaglio: 'trispot',
        frecce: [],
        conclusa: false,
        eliminata: false,
        creata_il: '2026-11-12T08:00:00.000Z',
        modificato_il: '2026-11-12T09:00:00.000Z',
      }),
    ).rejects.toThrow('Accesso non valido')
  })

  it('"Continua sul telefono": prende la simulazione e restituisce la riga che vale', async () => {
    const riga = { id: 'x', padrone: 'telefono' }
    const { cliente, chiamate } = clienteFinto({ data: riga, error: null })
    expect(await creaRemotoSupabase(cliente).prendiSimulazione('x')).toEqual(riga)
    expect(chiamate).toEqual([['prendi_simulazione', { p_id: 'x' }]])
  })

  it('salva la risposta a un sondaggio; senza risposta sul server restituisce null', async () => {
    const risposta = {
      gara_codice: 'R1',
      atleta_id: 'a1',
      partecipa: true,
      modificato_il: '2026-11-12T09:00:00.000Z',
    }
    const chiamate: [string, unknown][] = []
    let data: unknown = { ...risposta, aggiornato_il: '2026-11-12T09:00:01+00:00' }
    const cliente = {
      rpc: async (nome: string, argomenti: unknown) => {
        chiamate.push([nome, argomenti])
        return { data, error: null }
      },
    } as unknown as SupabaseClient
    const remoto = creaRemotoSupabase(cliente)
    expect(await remoto.salvaRisposta(risposta)).toMatchObject({ partecipa: true })
    expect(chiamate[0]).toEqual([
      'rispondi_sondaggio',
      {
        p_gara: 'R1',
        p_partecipa: true,
        p_modificato_il: '2026-11-12T09:00:00.000Z',
        p_turno: null,
      },
    ])
    // Il sondaggio era chiuso e non c'era una risposta: il database dà una riga vuota.
    data = { gara_codice: null, atleta_id: null, partecipa: null }
    expect(await remoto.salvaRisposta(risposta)).toBeNull()
    data = null
    expect(await remoto.salvaRisposta(risposta)).toBeNull()
  })

  it('la correzione di una sessione del contafrecce: riga vuota = non c’è più', async () => {
    const chiamate: unknown[] = []
    let data: unknown = { id: 's1', frecce: 33 }
    const cliente = {
      rpc: async (nome: string, argomenti: unknown) => {
        chiamate.push([nome, argomenti])
        return { data, error: null }
      },
    } as unknown as SupabaseClient
    const remoto = creaRemotoSupabase(cliente)
    const sessione = {
      id: 's1',
      atleta_id: 'a1',
      giorno: '2026-11-10',
      frecce: 33,
      arco: 'OL',
      iniziata_il: '2026-11-10T09:00:00.000Z',
      modificato_il: '2026-11-10T11:00:00.000Z',
      eliminata: false,
    }
    expect(await remoto.correggiSessione(sessione)).toMatchObject({ frecce: 33 })
    expect(chiamate[0]).toEqual([
      'correggi_sessione_frecce',
      {
        p_id: 's1',
        p_frecce: 33,
        p_eliminata: false,
        p_modificato_il: '2026-11-10T11:00:00.000Z',
      },
    ])
    data = { id: null, frecce: null }
    expect(await remoto.correggiSessione(sessione)).toBeNull()
  })

  it('un errore del server ferma la sincronizzazione', async () => {
    const { cliente } = clienteFinto({ data: null, error: { message: 'JWT scaduto' } })
    await expect(
      creaRemotoSupabase(cliente).cambiamenti({ cursori: {}, eliminazione: null, limite: 10 }),
    ).rejects.toThrow('JWT scaduto')
  })
})
