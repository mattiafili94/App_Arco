// Il database vero per il motore dell'aggiornamento (interfaccia `Archivio` in
// _shared/aggiornamento/motore.ts). Usa la chiave di servizio: scrive dove l'app non può.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.117.3'
import { PREFISSO_BLOCCO } from '../_shared/aggiornamento/index.ts'
import type {
  Archivio,
  ArchivioAvvisi,
  ArchivioNotifiche,
  ArchivioSistema,
  ArchivioSondaggi,
  AvvisoProgramma,
  AvvisoSistema,
  AvvisoSondaggio,
  AtletaArchivio,
  ClassificaSalvata,
  GaraSalvata,
  Iscrizione,
  RigaInvito,
  RigaPartecipazione,
  StatoArchivio,
} from '../_shared/aggiornamento/index.ts'

/** Ferma tutto se il database risponde con un errore. */
function controlla<T>(r: { data: T; error: { message: string } | null }, cosa: string): T {
  if (r.error) throw new Error(`Database (${cosa}): ${r.error.message}`)
  return r.data
}

const COLONNE_GARA =
  'codice, dal, al, calendario, regione, localita, tipologia, dettaglio, societa_codice, societa_nome, stato, in_calendario_umbria, ha_invito, url_risultati, impronta_risultati, etag_risultati, modificato_risultati'

export function archivioSupabase(db: SupabaseClient): Archivio {
  return {
    async stato() {
      return controlla(await db.rpc('stato_aggiornamento'), 'stato') as StatoArchivio
    },

    async accoda(letture) {
      if (letture.length === 0) return
      controlla(
        await db
          .from('coda_letture')
          .upsert(letture, { onConflict: 'tipo,chiave', ignoreDuplicates: true }),
        'accoda',
      )
    },

    async prossime(quante) {
      return controlla(
        await db
          .from('coda_letture')
          .select('tipo, chiave, tentativi')
          .lte('da_fare_dal', new Date().toISOString())
          .order('priorita', { ascending: false })
          .order('creato_il')
          .limit(quante),
        'prossime',
      )
    },

    async completa(tipo, chiave) {
      controlla(await db.from('coda_letture').delete().match({ tipo, chiave }), 'completa')
    },

    async rimanda(tipo, chiave, tentativi, errore, quando) {
      controlla(
        await db
          .from('coda_letture')
          .update({ tentativi, ultimo_errore: errore, da_fare_dal: quando.toISOString() })
          .match({ tipo, chiave }),
        'rimanda',
      )
    },

    async registra(r) {
      controlla(await db.from('letture').insert(r), 'diario')
    },

    async gare(codici) {
      if (codici.length === 0) return []
      return controlla(
        await db.from('gare').select(COLONNE_GARA).in('codice', codici),
        'gare',
      ) as GaraSalvata[]
    },

    async gareDiAnno(anno) {
      return controlla(
        await db
          .from('gare')
          .select(COLONNE_GARA)
          .gte('dal', `${anno}-01-01`)
          .lte('dal', `${anno}-12-31`),
        'gare dell’anno',
      ) as GaraSalvata[]
    },

    async salvaGare(righe) {
      // A gruppi: le righe di un gruppo devono avere le stesse colonne.
      const gruppi = new Map<string, typeof righe>()
      for (const r of righe) {
        const chiave = Object.keys(r).sort().join(',')
        gruppi.set(chiave, [...(gruppi.get(chiave) ?? []), r])
      }
      for (const gruppo of gruppi.values()) {
        controlla(await db.from('gare').upsert(gruppo, { onConflict: 'codice' }), 'salva gare')
      }
    },

    async aggiornaGara(codice, campi) {
      controlla(await db.from('gare').update(campi).eq('codice', codice), 'aggiorna gara')
    },

    async eliminaGare(codici) {
      controlla(await db.from('gare').delete().in('codice', codici), 'elimina gare')
    },

    async invito(codice) {
      return controlla(
        await db
          .from('inviti')
          .select('gara_codice, testo, luogo, riferimento, email, web, verificato')
          .eq('gara_codice', codice)
          .maybeSingle(),
        'invito',
      ) as RigaInvito | null
    },

    async salvaInvito(riga) {
      controlla(await db.from('inviti').upsert(riga, { onConflict: 'gara_codice' }), 'salva invito')
    },

    async accodaNotifica(notifica) {
      controlla(
        await db
          .from('notifiche')
          .upsert(notifica, { onConflict: 'gara_codice', ignoreDuplicates: true }),
        'accoda notifica',
      )
    },

    async accodaAvvisoSistema(avviso) {
      controlla(
        await db.rpc('accoda_avviso_sistema', {
          p_tipo: avviso.tipo,
          p_chiave: avviso.chiave,
          p_titolo: avviso.titolo,
          p_testo: avviso.testo,
        }),
        'accoda avviso del server',
      )
    },

    async atleti() {
      return controlla(
        await db
          .from('atleti')
          .select('id, matricola, nome, cognome, classi_ranking, tecnico_regionale')
          .eq('attivo', true),
        'atleti',
      ) as AtletaArchivio[]
    },

    async aggiornaAtleta(id, campi) {
      controlla(await db.from('atleti').update(campi).eq('id', id), 'aggiorna atleta')
    },

    async storico(atletaId) {
      return controlla(
        await db
          .from('partecipazioni')
          .select('gara_codice, divisione, classe, rank, posizione, totale')
          .eq('atleta_id', atletaId),
        'storico',
      ) as RigaPartecipazione[]
    },

    async storicoConTipologia(dal) {
      // La data la filtra il database: una risposta ha al massimo 1000 righe (`max_rows`) e lo storico completo
      // ne ha di più, quindi filtrando qui potrebbero mancare proprio le gare recenti.
      const righe = controlla(
        await db
          .from('partecipazioni')
          .select('atleta_id, divisione, gare!inner(tipologia, dal)')
          .gte('gare.dal', dal),
        'storico con tipologia',
      ) as unknown as {
        atleta_id: string
        divisione: string
        gare: { tipologia: string; dal: string }
      }[]
      return righe.map((r) => ({
        atleta_id: r.atleta_id,
        divisione: r.divisione,
        tipologia: r.gare.tipologia,
        dal: r.gare.dal,
      }))
    },

    async salvaStorico(atletaId, righe) {
      controlla(
        await db.rpc('salva_storico', { p_atleta: atletaId, p_righe: righe }),
        'salva storico',
      )
    },

    async partecipanti(codiceGara) {
      const righe = controlla(
        await db
          .from('partecipazioni')
          .select('atleta_id, divisione, totale, posizione')
          .eq('gara_codice', codiceGara),
        'partecipanti',
      )
      return righe.map((r) => ({
        atletaId: r.atleta_id as string,
        divisione: r.divisione as string,
        totale: r.totale as number | null,
        posizione: r.posizione as number | null,
      }))
    },

    async potaClassifiche(primaDel) {
      return controlla(
        await db.rpc('pota_classifiche', { p_prima_del: primaDel }),
        'pota classifiche',
      ) as number
    },

    async potaGare(primaDel) {
      return controlla(await db.rpc('pota_gare', { p_prima_del: primaDel }), 'pota gare') as number
    },

    async righeNonCollegate(codiciGare) {
      if (codiciGare.length === 0) return []
      return controlla(
        await db
          .from('classifiche')
          .select('gara_codice, categoria, ordine, cognome, nome')
          .in('gara_codice', codiciGare)
          // Anche le righe della rappresentativa dell'Umbria (Coppa Italia delle Regioni).
          .in('societa_codice', ['11003', '11000'])
          .is('atleta_id', null),
        'righe da collegare',
      ) as {
        gara_codice: string
        categoria: string
        ordine: number
        cognome: string
        nome: string
      }[]
    },

    async collegaRighe(righe) {
      controlla(await db.rpc('collega_righe', { p_righe: righe }), 'collega righe')
    },

    async ultimoBlocco() {
      const righe = controlla(
        await db
          .from('letture')
          .select('creato_il')
          .eq('esito', 'errore')
          .like('messaggio', `${PREFISSO_BLOCCO}%`)
          .order('creato_il', { ascending: false })
          .limit(1),
        'ultimo blocco',
      )
      return righe.length === 0 ? null : Date.parse(righe[0]!.creato_il as string)
    },

    async classificaProvvisoria(codiceGara) {
      const righe = controlla(
        await db.from('classifiche').select('provvisoria').eq('gara_codice', codiceGara).limit(1),
        'classifica provvisoria',
      )
      return righe.length === 0 ? null : (righe[0]!.provvisoria as boolean)
    },

    async segnaClassificaProvvisoria(codiceGara, provvisoria) {
      controlla(
        await db.from('classifiche').update({ provvisoria }).eq('gara_codice', codiceGara),
        'segna classifica provvisoria',
      )
    },

    async salvaClassifica(codice, righe, impronta, provvisoria) {
      controlla(
        await db.rpc('salva_classifica', {
          p_gara: codice,
          p_righe: righe,
          p_impronta: impronta,
          p_provvisoria: provvisoria,
        }),
        'salva classifica',
      )
    },

    async classificheRanking() {
      return controlla(
        await db
          .from('classifiche_ranking')
          .select('tipo, divisione, classe, genere, totale, letta_il'),
        'classifiche ranking',
      ) as ClassificaSalvata[]
    },

    async salvaClassificaRanking(filtro, dati) {
      controlla(
        await db.rpc('salva_classifica_ranking', {
          p_tipo: filtro.tipo,
          p_divisione: filtro.divisione,
          p_classe: filtro.classe,
          p_genere: filtro.genere,
          p_categoria: dati.categoria,
          p_totale: dati.totale,
          p_righe: dati.righe,
        }),
        'salva classifica ranking',
      )
    },

    async lettureClassificheDa(da) {
      const { count, error } = await db
        .from('letture')
        .select('*', { count: 'exact', head: true })
        .eq('tipo', 'ranking')
        .gt('richieste', 0)
        .gte('creato_il', da.toISOString())
      if (error) throw new Error(`Database (letture classifiche): ${error.message}`)
      return count ?? 0
    },
  }
}

/** Coda delle notifiche push e telefoni registrati (chiave di servizio: l'app non li legge). */
export function archivioNotificheSupabase(db: SupabaseClient): ArchivioNotifiche {
  return {
    async daInviare() {
      return controlla(
        await db
          .from('notifiche')
          .select('id, gara_codice, titolo, testo, creata_il')
          .is('inviata_il', null)
          .order('id'),
        'notifiche da inviare',
      )
    },

    async iscrizioni() {
      return controlla(
        // Solo i telefoni con l'avviso dei nuovi inviti acceso.
        await db.from('iscrizioni_push').select('endpoint, p256dh, auth').eq('inviti', true),
        'iscrizioni push',
      )
    },

    async segnaInviata(id) {
      controlla(
        await db.from('notifiche').update({ inviata_il: new Date().toISOString() }).eq('id', id),
        'segna notifica inviata',
      )
    },

    async togliIscrizioni(endpoint) {
      controlla(
        await db.from('iscrizioni_push').delete().in('endpoint', endpoint),
        'toglie iscrizioni push',
      )
    },
  }
}

/** Gli avvisi del programma (Fase 7.3) sul database vero. */
export function archivioAvvisiSupabase(db: SupabaseClient): ArchivioAvvisi {
  return {
    async avvisiDaInviare(primaDi) {
      const righe = controlla(
        await db
          .from('avvisi_programma')
          .select(
            'id, atleta_id, settimana, creato_il, ultima_modifica_il, allenatore:allenatore_id(nome, cognome)',
          )
          .is('inviato_il', null)
          .lte('ultima_modifica_il', primaDi.toISOString())
          .order('id'),
        'avvisi del programma',
      ) as unknown as (Omit<AvvisoProgramma, 'allenatore'> & {
        allenatore: { nome: string; cognome: string } | null
      })[]
      return righe.map((r) => ({
        ...r,
        allenatore: r.allenatore
          ? `${r.allenatore.nome} ${r.allenatore.cognome}`
          : 'Il tuo allenatore',
      }))
    },

    async iscrizioniDi(atletaId) {
      return controlla(
        await db
          .from('iscrizioni_push')
          .select('endpoint, p256dh, auth')
          .eq('atleta_id', atletaId)
          .eq('programma', true),
        'iscrizioni push dell’atleta',
      )
    },

    async segnaAvvisoInviato(id) {
      controlla(
        await db
          .from('avvisi_programma')
          .update({ inviato_il: new Date().toISOString() })
          .eq('id', id),
        'segna avviso inviato',
      )
    },

    async togliIscrizioni(endpoint) {
      controlla(
        await db.from('iscrizioni_push').delete().in('endpoint', endpoint),
        'toglie iscrizioni push',
      )
    },
  }
}

/** Gli avvisi dei sondaggi (Fase 3.5) sul database vero. */
export function archivioSondaggiSupabase(db: SupabaseClient): ArchivioSondaggi {
  return {
    async avvisiSondaggioDaInviare() {
      const righe = controlla(
        await db
          .from('avvisi_sondaggio')
          .select(
            'id, tipo, escluso_id, risposte, creato_il, gara:gara_codice(codice, dal, al, localita, tipologia, sondaggi(aperto))',
          )
          .is('inviato_il', null)
          .order('id'),
        'avvisi dei sondaggi',
      ) as unknown as (Omit<AvvisoSondaggio, 'aperto' | 'gara'> & {
        // Il sondaggio ha la stessa chiave della gara: arriva come oggetto (o lista, secondo la versione).
        gara: AvvisoSondaggio['gara'] & {
          sondaggi: { aperto: boolean } | { aperto: boolean }[] | null
        }
      })[]
      return righe.map(({ gara: { sondaggi, ...gara }, ...r }) => ({
        ...r,
        gara,
        aperto: (Array.isArray(sondaggi) ? sondaggi[0]?.aperto : sondaggi?.aperto) ?? false,
      }))
    },

    async destinatariSondaggio(a) {
      if (a.tipo === 'aperto') {
        let richiesta = db
          .from('iscrizioni_push')
          .select('endpoint, p256dh, auth')
          .eq('sondaggi', true)
        if (a.escluso_id) richiesta = richiesta.neq('atleta_id', a.escluso_id)
        return controlla(await richiesta, 'iscrizioni push per i sondaggi')
      }
      const righe = controlla(
        await db
          .from('iscrizioni_push')
          .select('endpoint, p256dh, auth, atleta:atleta_id!inner(ruolo, attivo)')
          .eq('risposte', true)
          .eq('atleta.ruolo', 'amministratore')
          .eq('atleta.attivo', true),
        'iscrizioni push degli amministratori',
      ) as (Iscrizione & { atleta: unknown })[]
      return righe.map(({ endpoint, p256dh, auth }) => ({ endpoint, p256dh, auth }))
    },

    async segnaAvvisoSondaggioInviato(id) {
      controlla(
        await db
          .from('avvisi_sondaggio')
          .update({ inviato_il: new Date().toISOString() })
          .eq('id', id),
        'segna avviso del sondaggio inviato',
      )
    },

    async togliIscrizioni(endpoint) {
      controlla(
        await db.from('iscrizioni_push').delete().in('endpoint', endpoint),
        'toglie iscrizioni push',
      )
    },
  }
}

/** Gli avvisi del server agli amministratori (scheda B di dicembre) sul database vero. */
export function archivioSistemaSupabase(db: SupabaseClient): ArchivioSistema {
  return {
    async avvisiSistemaDaInviare() {
      return controlla(
        await db
          .from('avvisi_sistema')
          .select('id, tipo, chiave, titolo, testo, creato_il')
          .is('inviato_il', null)
          .order('id'),
        'avvisi del server',
      ) as AvvisoSistema[]
    },

    async destinatariSistema() {
      const righe = controlla(
        await db
          .from('iscrizioni_push')
          .select('endpoint, p256dh, auth, atleta:atleta_id!inner(ruolo, attivo)')
          .eq('sistema', true)
          .eq('atleta.ruolo', 'amministratore')
          .eq('atleta.attivo', true),
        'iscrizioni push degli amministratori (avvisi del server)',
      ) as (Iscrizione & { atleta: unknown })[]
      return righe.map(({ endpoint, p256dh, auth }) => ({ endpoint, p256dh, auth }))
    },

    async segnaAvvisoSistemaInviato(id) {
      controlla(
        await db
          .from('avvisi_sistema')
          .update({ inviato_il: new Date().toISOString() })
          .eq('id', id),
        'segna avviso del server inviato',
      )
    },

    async togliIscrizioni(endpoint) {
      controlla(
        await db.from('iscrizioni_push').delete().in('endpoint', endpoint),
        'toglie iscrizioni push',
      )
    },
  }
}
