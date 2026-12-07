import type { SupabaseClient } from '@supabase/supabase-js'
import type { Cambiamenti, Remoto } from './remoto'
import type { Riga } from './tabelle'

function controlla<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message)
  return r.data as T
}

/** La sincronizzazione sul server vero (Supabase): le regole di accesso decidono cosa vede ognuno. */
export function creaRemotoSupabase(supabase: SupabaseClient): Remoto {
  return {
    async cambiamenti({ cursori, eliminazione, limite }) {
      // Una funzione del database con i permessi di chi chiama: tutte le tabelle e le eliminazioni insieme.
      return controlla(
        await supabase.rpc('cambiamenti', {
          p_cursori: cursori,
          p_eliminazione: eliminazione,
          p_limite: limite,
        }),
      ) as Cambiamenti
    },

    async salvaAllenamento(g) {
      return controlla(
        await supabase.rpc('salva_allenamento_giorno', {
          p_atleta: g.atleta_id,
          p_giorno: g.giorno,
          p_programma: g.programma,
          p_fatto: g.fatto,
          p_frecce_libere: g.frecce_libere,
          p_nota: g.nota,
          p_modificato_il: g.modificato_il,
          // La data del programma (Fase 7): le righe vecchie non ce l'hanno e il server lo sa gestire.
          p_programma_modificato_il: g.programma_modificato_il ?? null,
        }),
      ) as Riga
    },

    async salvaSimulazione(x) {
      return controlla(
        await supabase.rpc('salva_simulazione', {
          p_id: x.id,
          p_atleta: x.atleta_id,
          p_giorno: x.giorno,
          p_formato: x.formato,
          p_distanza: x.distanza,
          p_bersaglio: x.bersaglio,
          p_frecce: x.frecce,
          // Le simulazioni vecchie non hanno le note: senza, sul server restano com'erano.
          p_note: x.note ?? null,
          // Come le note: le simulazioni vecchie non hanno questi dati e sul server restano com'erano.
          p_posizioni: x.posizioni ?? null,
          p_compound: x.compound ?? null,
          p_conclusa: x.conclusa,
          p_eliminata: x.eliminata,
          p_creata_il: x.creata_il,
          p_modificato_il: x.modificato_il,
        }),
      ) as Riga
    },

    async prendiSimulazione(id) {
      return controlla(await supabase.rpc('prendi_simulazione', { p_id: id })) as Riga
    },

    async salvaRisposta(x) {
      const riga = controlla(
        await supabase.rpc('rispondi_sondaggio', {
          p_gara: x.gara_codice,
          p_partecipa: x.partecipa,
          p_modificato_il: x.modificato_il,
          p_turno: x.turno ?? null,
        }),
      ) as Riga | null
      // Senza risposta sul server il database restituisce una riga vuota (tutti i campi null).
      return riga?.gara_codice ? riga : null
    },

    async correggiSessione(x) {
      const riga = controlla(
        await supabase.rpc('correggi_sessione_frecce', {
          p_id: x.id,
          p_frecce: x.frecce,
          p_eliminata: x.eliminata,
          p_modificato_il: x.modificato_il,
        }),
      ) as Riga | null
      // Come per le risposte: una sessione che non c'è più torna come riga vuota.
      return riga?.id ? riga : null
    },

    async salvaTacca(x) {
      return controlla(
        await supabase.rpc('salva_tacca_mirino', {
          p_atleta: x.atleta_id,
          p_divisione: x.divisione,
          p_disciplina: x.disciplina,
          p_distanza: x.distanza,
          p_valore: x.valore,
          p_nota: x.nota,
          p_eliminata: x.eliminata,
          // Una riga scritta prima della colonna non ha `calcolata`: senza il parametro vale la versione vecchia (falso).
          p_calcolata: x.calcolata,
          p_modificato_il: x.modificato_il,
        }),
      ) as Riga
    },

    async salvaPosizioneMirino(x) {
      return controlla(
        await supabase.rpc('salva_posizione_mirino', {
          p_atleta: x.atleta_id,
          p_divisione: x.divisione,
          p_disciplina: x.disciplina,
          // Non impostata = `null`: il database lo ammette, i tipi generati no.
          p_posizione: x.posizione as number,
          p_modificato_il: x.modificato_il,
        }),
      ) as Riga
    },
  }
}
