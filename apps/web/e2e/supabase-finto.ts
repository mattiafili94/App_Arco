import type { Page, Route } from '@playwright/test'

/**
 * Supabase simulato nel browser di prova: risponde alle chiamate dell'app con dati inventati.
 * L'app di prova è costruita con questo indirizzo (vedi playwright.config.ts).
 */
export const URL_SUPABASE_FINTO = 'https://supabase.prova.invalid'
export const CODICE_PROVA = 'K7PM3XQR9A'
/** Il codice mostrato dall'orologio di prova. */
export const CODICE_OROLOGIO_PROVA = 'AB3X9K'

export interface AtletaProva {
  id: string
  matricola: string
  nome: string
  cognome: string
  ruolo: 'atleta' | 'amministratore'
  attivo: boolean
  utente_id: string | null
  /** Ruolo di allenatore (Fase 7). */
  allenatore?: boolean
  /** Ruolo di tecnico regionale (sezione "Coppa delle Regioni"). */
  tecnico_regionale?: boolean
}

export const AMMINISTRATORE_PROVA: AtletaProva = {
  id: '10000000-0000-0000-0000-00000000000a',
  matricola: '900001',
  nome: 'Anna',
  cognome: 'Prova',
  ruolo: 'amministratore',
  attivo: true,
  utente_id: '00000000-0000-0000-0000-00000000000a',
}
export const ATLETA_PROVA: AtletaProva = {
  id: '10000000-0000-0000-0000-00000000000b',
  matricola: '900002',
  nome: 'Bruno',
  cognome: 'Prova',
  ruolo: 'atleta',
  attivo: true,
  utente_id: '00000000-0000-0000-0000-00000000000b',
}
export const SENZA_ACCESSO_PROVA: AtletaProva = {
  id: '10000000-0000-0000-0000-00000000000c',
  matricola: '900003',
  nome: 'Carla',
  cognome: 'Esempio',
  ruolo: 'atleta',
  attivo: true,
  utente_id: null,
}

/** "AAAA-MM-GG" di un giorno a `giorni` da oggi (negativo = nel passato): le gare di prova non invecchiano. */
const giornoRelativo = (giorni: number) => {
  const d = new Date()
  d.setDate(d.getDate() + giorni)
  const due = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`
}

/**
 * Tre gare di prova (due passate, una futura con invito) per sincronizzazione, tab Gare e tab Atleti
 * (dati inventati). La più vecchia, senza PDF, dà a Bruno un secondo punteggio per l'andamento.
 */
export const GARE_PROVA = [
  {
    codice: 'R9900001',
    dal: giornoRelativo(-20),
    al: giornoRelativo(-19),
    calendario: 'Interregionale',
    regione: 'Umbria',
    localita: 'Gubbio (PG)',
    tipologia: '18 m',
    dettaglio: null,
    societa_codice: '11003',
    societa_nome: 'Arcieri Eugubini',
    stato: 'omologata',
    in_calendario_umbria: true,
    ha_invito: false,
    url_risultati: 'https://www.fitarco-italia.org/upload_2026/r9900001.pdf',
    aggiornato_il: '2026-11-01T10:00:00+00:00',
  },
  {
    codice: 'R9900002',
    dal: giornoRelativo(30),
    al: giornoRelativo(31),
    calendario: 'Interregionale',
    regione: 'Umbria',
    localita: 'Perugia (PG)',
    tipologia: '18 m',
    dettaglio: 'competizione interregionale',
    societa_codice: '11018',
    societa_nome: 'ASD Arcieri Augusta Perusia',
    stato: 'invito',
    in_calendario_umbria: true,
    ha_invito: true,
    url_risultati: null,
    aggiornato_il: '2026-11-02T10:00:00+00:00',
  },
  {
    codice: 'R9900003',
    dal: giornoRelativo(-200),
    al: giornoRelativo(-200),
    calendario: 'Interregionale',
    regione: 'Umbria',
    localita: 'Terni (TR)',
    tipologia: '18 m',
    dettaglio: null,
    societa_codice: '11005',
    societa_nome: 'Arcieri Ternani',
    stato: 'omologata',
    in_calendario_umbria: true,
    ha_invito: false,
    url_risultati: null,
    aggiornato_il: '2026-11-01T10:00:00+00:00',
  },
]

/** Classifica della gara passata di prova: un atleta della compagnia e uno di un'altra società. */
export const CLASSIFICA_PROVA = [
  {
    gara_codice: 'R9900001',
    categoria: 'Arco Ricurvo - Senior Maschile',
    ordine: 1,
    divisione: 'OL',
    classe: 'Senior Maschile',
    posizione: 1,
    esito: '1',
    turno: '1-1A',
    nome_completo: 'VERDI Luca',
    cognome: 'VERDI',
    nome: 'Luca',
    classe_atleta: null,
    categoria_eta: '02',
    societa_codice: '11004',
    societa_nome: 'Arcieri di Assisi',
    parziali: [
      { colonna: '18m-1', punti: 280, posizione: 1 },
      { colonna: '18m-2', punti: 272, posizione: 1 },
    ],
    prove: [],
    totale: 552,
    conteggi: [21, 26],
    colonne_conteggi: ['10', '9'],
    atleta_id: null,
    provvisoria: false,
    aggiornato_il: '2026-11-01T10:00:00+00:00',
  },
  {
    gara_codice: 'R9900001',
    categoria: 'Arco Ricurvo - Senior Maschile',
    ordine: 2,
    divisione: 'OL',
    classe: 'Senior Maschile',
    posizione: 2,
    esito: '2',
    turno: '1-1B',
    nome_completo: 'PROVA Bruno',
    cognome: 'PROVA',
    nome: 'Bruno',
    classe_atleta: null,
    categoria_eta: '02',
    societa_codice: '11003',
    societa_nome: 'Arcieri Eugubini',
    parziali: [
      { colonna: '18m-1', punti: 263, posizione: 2 },
      { colonna: '18m-2', punti: 271, posizione: 2 },
    ],
    prove: [],
    totale: 534,
    conteggi: [17, 25],
    colonne_conteggi: ['10', '9'],
    atleta_id: '10000000-0000-0000-0000-00000000000b',
    provvisoria: false,
    aggiornato_il: '2026-11-01T10:00:00+00:00',
  },
]

/** Lo storico di Bruno: due gare passate da 18 m (534 punti, secondo; 520 punti, quarto). */
export const PARTECIPAZIONI_PROVA = [
  {
    atleta_id: '10000000-0000-0000-0000-00000000000b',
    gara_codice: 'R9900001',
    divisione: 'OL',
    classe: 'SM',
    rank: 'SM',
    posizione: 2,
    totale: 534,
    aggiornato_il: '2026-11-01T10:00:00+00:00',
  },
  {
    atleta_id: '10000000-0000-0000-0000-00000000000b',
    gara_codice: 'R9900003',
    divisione: 'OL',
    classe: 'SM',
    rank: 'SM',
    posizione: 4,
    totale: 520,
    aggiornato_il: '2026-11-01T10:00:00+00:00',
  },
]

/** Una classifica (ranking) di prova: 60 atleti, Bruno è il 2°. Indoor · Ricurvo · Senior M. */
const LETTA_PROVA = '2026-11-02T09:30:00+00:00'
export const CLASSIFICA_RANKING_PROVA = {
  tipo: 'I',
  divisione: 'OL',
  classe: 'S',
  genere: 'M',
  categoria: 'Arco Ricurvo - Seniores Maschile',
  totale: 60,
  righe: Array.from({ length: 60 }, (_, i) => {
    const posizione = i + 1
    const bruno = posizione === 2
    return {
      posizione,
      matricola: bruno ? '900002' : `91${String(posizione).padStart(4, '0')}`,
      nome: bruno ? 'Prova Bruno' : `Cognome${posizione} Nome`,
      societa_codice: bruno ? '11003' : posizione % 4 === 0 ? '11018' : '05001',
      societa_nome: bruno
        ? 'A.S.D. Compagnia Arcieri Eugubini'
        : posizione % 4 === 0
          ? 'ASD Arcieri Augusta Perusia'
          : 'Arcieri del Nord',
      punti: 1200 - posizione,
      gare: [
        {
          codice: 'R9900001',
          punti: 600 - posizione,
          localita: 'Terni (TR)',
          dal: '2026-03-14',
          al: '2026-03-15',
        },
        {
          codice: 'N9900002',
          punti: 600,
          localita: 'Roma (RM)',
          dal: '2026-02-26',
          al: '2026-03-01',
        },
      ],
    }
  }),
  letta_il: LETTA_PROVA,
  aggiornato_il: LETTA_PROVA,
}

export const INVITO_PROVA = {
  gara_codice: 'R9900002',
  testo: 'PROGRAMMA\n\nSABATO\n9,30 Accreditamento\n\nISCRIZIONI dal 3 ottobre al 2 novembre',
  luogo: 'CVA - Piazza della Torre, Perugia',
  riferimento: 'Mario Rossi 3330000000',
  email: 'societa@example.com',
  web: null,
  verificato: true,
  aggiornato_il: '2026-11-02T10:00:00+00:00',
}

const base64url = (testo: string) =>
  Buffer.from(testo).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')

/** Sessione finta nel formato che supabase-js salva sul telefono. */
function sessione(utenteId: string) {
  const scadenza = Math.floor(Date.now() / 1000) + 24 * 3600
  const token = [
    base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' })),
    base64url(JSON.stringify({ sub: utenteId, role: 'authenticated', exp: scadenza })),
    'firma-finta',
  ].join('.')
  return {
    access_token: token,
    token_type: 'bearer',
    expires_in: 24 * 3600,
    expires_at: scadenza,
    refresh_token: 'rinnovo-finto',
    user: {
      id: utenteId,
      aud: 'authenticated',
      role: 'authenticated',
      app_metadata: {},
      user_metadata: {},
    },
  }
}

const json = (route: Route, corpo: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify(corpo),
  })

/**
 * Prepara Supabase finto e, se indicato, un atleta con l'accesso già fatto su questo "telefono".
 * Restituisce l'elenco degli atleti (modificabile) e le richieste ricevute dalla funzione del server.
 */
export async function simulaSupabase(
  page: Page,
  {
    collegato = ATLETA_PROVA as AtletaProva | null,
    /** Gli id degli atleti che l'atleta collegato (allenatore) segue già. */
    segue = [] as string[],
    /** Il sondaggio "Partecipo / Non partecipo" della gara futura (Perugia) è già aperto. */
    sondaggioAperto = false,
    /** Il sondaggio aperto ha i turni: mattina del primo giorno e pomeriggio del secondo. */
    conTurni = false,
  } = {},
) {
  const atleti = [AMMINISTRATORE_PROVA, ATLETA_PROVA, SENZA_ACCESSO_PROVA].map((a) => ({
    ...a,
    allenatore: a.id === collegato?.id ? (collegato.allenatore ?? false) : false,
    tecnico_regionale: a.id === collegato?.id ? (collegato.tecnico_regionale ?? false) : false,
  }))
  /** Chi segue chi (Fase 7). */
  const allenatoriAtleti = segue.map((atleta_id) => ({
    allenatore_id: collegato!.id,
    atleta_id,
    aggiornato_il: new Date().toISOString(),
  }))
  /** Le simulazioni di gara salvate dal telefono di prova (vuote all'inizio). */
  const simulazioni: Record<string, unknown>[] = []
  /** L'allenamento salvato dal telefono di prova (vuoto all'inizio). */
  const allenamento: {
    atleta_id: string
    giorno: string
    programma: string
    fatto: boolean
    frecce_libere: number
    nota: string
    modificato_il: string
    programma_modificato_il?: string
    programma_modificato_da?: string | null
    aggiornato_il: string
  }[] = []
  /** Le sessioni del contafrecce dell'orologio (nessuna all'inizio: le aggiunge il test). */
  const sessioniFrecce: Record<string, unknown>[] = []
  // Le tacche e le posizioni del mirino di Bruno (private).
  const tacche: Record<string, unknown>[] = []
  const posizioniMirino: Record<string, unknown>[] = []
  const richiesteFunzione: unknown[] = []
  /** Le richieste di sincronizzazione ricevute (una per giro, se le novità stanno in una pagina). */
  const richiesteCambiamenti: unknown[] = []
  /** Il sondaggio della gara futura e le risposte (Fase 3.5). */
  const sondaggi: Record<string, unknown>[] = sondaggioAperto
    ? [
        {
          gara_codice: GARE_PROVA[1]!.codice,
          aperto: true,
          aperto_da: AMMINISTRATORE_PROVA.id,
          aperto_il: new Date().toISOString(),
          chiuso_il: null,
          turni: conTurni
            ? [`${GARE_PROVA[1]!.dal}:mattina`, `${GARE_PROVA[1]!.al}:pomeriggio`]
            : [],
          aggiornato_il: new Date().toISOString(),
        },
      ]
    : []
  const risposte: Record<string, unknown>[] = []
  /** Gli orologi collegati dall'atleta di prova (nessuno all'inizio). */
  const orologi: Record<string, unknown>[] = []

  /** La rete e il server, da cambiare durante il test. */
  const server = {
    /** `false` = nessuna richiesta arriva al server (Playwright risponderebbe anche a "telefono" offline). */
    raggiungibile: true,
    /** `true` = l'amministratore ha revocato l'accesso: il server rifiuta il rinnovo. */
    accessoRevocato: false,
  }

  if (collegato?.utente_id) {
    // Una volta sola: ricaricando la pagina resta quello che c'è sul "telefono" (accesso scaduto, uscita).
    await page.addInitScript((s) => {
      if (sessionStorage.getItem('prova.accesso-fatto')) return
      sessionStorage.setItem('prova.accesso-fatto', 'si')
      localStorage.setItem('arco.sessione', JSON.stringify(s))
    }, sessione(collegato.utente_id))
  }

  await page.route(`${URL_SUPABASE_FINTO}/**`, async (route) => {
    if (!server.raggiungibile) return route.abort('internetdisconnected')
    const richiesta = route.request()
    const url = new URL(richiesta.url())
    if (richiesta.method() === 'OPTIONS') {
      return route.fulfill({
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': '*',
          'Access-Control-Allow-Methods': '*',
        },
      })
    }

    // Come il server vero: senza accesso le tabelle e le funzioni del database non rispondono.
    if (
      url.pathname.startsWith('/rest/v1/') &&
      !richiesta.headers()['authorization']?.endsWith('.firma-finta')
    ) {
      return json(route, { code: '42501', message: 'permission denied' }, 401)
    }

    // Rinnovo dell'accesso (ogni ora).
    if (
      url.pathname === '/auth/v1/token' &&
      url.searchParams.get('grant_type') === 'refresh_token'
    ) {
      if (server.accessoRevocato || !collegato?.utente_id) {
        return json(
          route,
          { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' },
          400,
        )
      }
      return json(route, sessione(collegato.utente_id))
    }

    // Accesso con matricola e codice.
    if (url.pathname === '/auth/v1/token') {
      const { email, password } = richiesta.postDataJSON() as { email: string; password: string }
      const matricola = /matricola-(\d+)@/.exec(email)?.[1]
      const atleta = atleti.find((a) => a.matricola === matricola && a.utente_id)
      if (!atleta || password !== CODICE_PROVA) {
        return json(
          route,
          { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' },
          400,
        )
      }
      return json(route, sessione(atleta.utente_id!))
    }
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204 })

    // Tabella atleti.
    if (url.pathname === '/rest/v1/atleti') {
      // L'amministratore dà o toglie il ruolo di allenatore.
      if (richiesta.method() === 'PATCH') {
        const id = url.searchParams.get('id')?.replace(/^eq./, '')
        const campi = richiesta.postDataJSON() as { allenatore?: boolean }
        const atleta = atleti.find((a) => a.id === id)
        if (atleta) Object.assign(atleta, campi)
        richiesteFunzione.push({ azione: 'ruolo', id, ...campi })
        return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } })
      }
      if (richiesta.method() === 'POST') {
        const nuovo = richiesta.postDataJSON() as Pick<
          AtletaProva,
          'matricola' | 'nome' | 'cognome'
        >
        if (atleti.some((a) => a.matricola === nuovo.matricola)) {
          return json(route, { code: '23505', message: 'duplicate key' }, 409)
        }
        atleti.push({
          ...nuovo,
          id: `10000000-0000-0000-0000-${nuovo.matricola.padStart(12, '0')}`,
          ruolo: 'atleta',
          attivo: true,
          utente_id: null,
          allenatore: false,
          tecnico_regionale: false,
        })
        return route.fulfill({ status: 201, headers: { 'Access-Control-Allow-Origin': '*' } })
      }
      const filtroUtente = url.searchParams.get('utente_id')?.replace(/^eq\./, '')
      const righe = filtroUtente ? atleti.filter((a) => a.utente_id === filtroUtente) : atleti
      const oggetto = (richiesta.headers()['accept'] ?? '').includes('vnd.pgrst.object')
      // Come il server: `ha_accesso` è calcolato da `utente_id`.
      const conAccesso = (a: AtletaProva) => ({ ...a, ha_accesso: a.utente_id !== null })
      return json(route, oggetto ? (righe[0] ? conAccesso(righe[0]) : null) : righe.map(conAccesso))
    }

    // La sincronizzazione: le novità di tutte le tabelle in una richiesta (funzione `cambiamenti`).
    // Il finto restituisce sempre tutto, in una pagina sola, senza eliminazioni.
    if (url.pathname === '/rest/v1/rpc/cambiamenti') {
      richiesteCambiamenti.push(richiesta.postDataJSON())
      // Come il server: degli atleti solo le colonne del telefono (niente `utente_id`).
      const atletiTelefono = atleti.map(({ utente_id, ...a }) => ({
        ...a,
        ha_accesso: utente_id !== null,
      }))
      const elenchi: Record<string, Record<string, unknown>[]> = {
        atleti: atletiTelefono,
        gare: GARE_PROVA,
        inviti: [INVITO_PROVA],
        partecipazioni: PARTECIPAZIONI_PROVA,
        classifiche: CLASSIFICA_PROVA,
        allenatori_atleti: allenatoriAtleti,
        allenamento_giorni: allenamento,
        simulazioni,
        sondaggi,
        risposte_sondaggio: risposte,
        sessioni_frecce: sessioniFrecce,
        tacche_mirino: tacche,
        posizioni_mirino: posizioniMirino,
      }
      const tabelle = Object.fromEntries(
        Object.entries(elenchi)
          .filter(([, righe]) => righe.length > 0)
          .map(([nome, righe]) => [nome, { righe, cursore: { dal: '2000-01-01T00:00:00Z' } }]),
      )
      return json(route, { tabelle, eliminazioni: [], ultima_eliminazione: 0, altro: false })
    }

    // Letture dirette delle tabelle (le app non ancora aggiornate) e registro delle eliminazioni.
    const tabella = /^\/rest\/v1\/(\w+)$/.exec(url.pathname)?.[1]
    if (tabella === 'gare') return json(route, GARE_PROVA)
    if (tabella === 'inviti') return json(route, [INVITO_PROVA])
    if (tabella === 'classifiche') return json(route, CLASSIFICA_PROVA)
    if (tabella === 'partecipazioni') return json(route, PARTECIPAZIONI_PROVA)
    if (tabella === 'classifiche_ranking') {
      // Solo la classifica di prova esiste; le altre "non sono ancora scaricate".
      const ricercata = ['tipo', 'divisione', 'classe', 'genere'].every(
        (c) => url.searchParams.get(c) === `eq.${CLASSIFICA_RANKING_PROVA[c as 'tipo']}`,
      )
      const solaData = url.searchParams.get('select') === 'aggiornato_il'
      const corpo = solaData
        ? { aggiornato_il: CLASSIFICA_RANKING_PROVA.aggiornato_il }
        : CLASSIFICA_RANKING_PROVA
      // maybeSingle(): il server risponde con un elenco di 0 o 1 righe.
      return json(route, ricercata ? [corpo] : [])
    }
    if (tabella === 'eliminazioni') {
      return json(route, [])
    }

    // "La tua posizione": la riga di Bruno in ogni classifica in cui compare.
    if (url.pathname === '/rest/v1/rpc/mie_classifiche') {
      const { righe, ...testata } = CLASSIFICA_RANKING_PROVA
      const mia = righe.find(
        (r) => r.matricola === (richiesta.postDataJSON() as { p_matricola: string }).p_matricola,
      )
      return json(route, mia ? [{ ...testata, riga: mia }] : [])
    }

    // Il pulsante "Aggiorna" delle classifiche: Fitarco è stato letto da poco.
    if (url.pathname === '/functions/v1/aggiorna-classifica') {
      return json(
        route,
        {
          esito: 'troppo-presto',
          errore: 'Questa classifica è stata aggiornata da poco: si può rileggere ogni 6 ore.',
          riprovaDopo: new Date(Date.now() + 5 * 3_600_000).toISOString(),
        },
        429,
      )
    }

    // Il sondaggio delle gare: come sul server, ognuno risponde per sé e vince la risposta più recente.
    if (tabella === 'sondaggi') return json(route, sondaggi)
    if (tabella === 'risposte_sondaggio') return json(route, risposte)
    if (url.pathname === '/rest/v1/rpc/rispondi_sondaggio') {
      const p = richiesta.postDataJSON() as {
        p_gara: string
        p_partecipa: boolean
        p_modificato_il: string
        p_turno?: string | null
      }
      const aperto = sondaggi.some((x) => x.gara_codice === p.p_gara && x.aperto)
      let mia = risposte.find((x) => x.gara_codice === p.p_gara && x.atleta_id === collegato?.id)
      if (
        aperto &&
        (!mia || Date.parse(String(mia.modificato_il)) < Date.parse(p.p_modificato_il))
      ) {
        const nuova = {
          gara_codice: p.p_gara,
          atleta_id: collegato!.id,
          partecipa: p.p_partecipa,
          turno: p.p_partecipa ? (p.p_turno ?? null) : null,
          modificato_il: p.p_modificato_il,
          aggiornato_il: new Date().toISOString(),
        }
        if (mia) Object.assign(mia, nuova)
        else risposte.push((mia = nuova))
      }
      return json(route, mia ?? { gara_codice: null, atleta_id: null, partecipa: null })
    }

    // Chi segue chi: l'allenatore sceglie da solo (segui_atleta).
    if (tabella === 'allenatori_atleti') return json(route, allenatoriAtleti)
    // Quali avvisi riceve il telefono (Fase 7.3).
    if (url.pathname === '/rest/v1/rpc/imposta_avvisi') return json(route, true)
    if (url.pathname === '/rest/v1/rpc/segui_atleta') {
      const p = richiesta.postDataJSON() as { p_atleta: string; p_segui: boolean }
      richiesteFunzione.push({ azione: 'segui', ...p })
      const i = allenatoriAtleti.findIndex((r) => r.atleta_id === p.p_atleta)
      if (p.p_segui && i < 0) {
        allenatoriAtleti.push({
          allenatore_id: collegato!.id,
          atleta_id: p.p_atleta,
          aggiornato_il: new Date().toISOString(),
        })
      }
      if (!p.p_segui && i >= 0) allenatoriAtleti.splice(i, 1)
      return json(route, p.p_segui)
    }

    // Allenamento (privato): si legge e si salva come sul server, vince la modifica più recente.
    if (tabella === 'allenamento_giorni') return json(route, allenamento)
    if (url.pathname === '/rest/v1/rpc/salva_allenamento_giorno') {
      const p = richiesta.postDataJSON() as {
        p_atleta: string
        p_giorno: string
        p_programma: string
        p_fatto: boolean
        p_frecce_libere: number
        p_nota: string
        p_modificato_il: string
        p_programma_modificato_il?: string | null
      }
      const esistente = allenamento.find(
        (r) => r.atleta_id === p.p_atleta && r.giorno === p.p_giorno,
      )
      if (esistente && Date.parse(esistente.modificato_il) >= Date.parse(p.p_modificato_il)) {
        return json(route, esistente)
      }
      const nuova = {
        atleta_id: p.p_atleta,
        giorno: p.p_giorno,
        programma: p.p_programma,
        fatto: p.p_fatto,
        frecce_libere: p.p_frecce_libere,
        nota: p.p_nota,
        modificato_il: p.p_modificato_il,
        programma_modificato_il: p.p_programma_modificato_il ?? p.p_modificato_il,
        programma_modificato_da: collegato?.id ?? null,
        aggiornato_il: new Date().toISOString(),
      }
      if (esistente) Object.assign(esistente, nuova)
      else allenamento.push(nuova)
      return json(route, nuova)
    }

    // Simulazioni di gara di Bruno (private): come sul server, vince la modifica più recente.
    if (tabella === 'simulazioni') return json(route, simulazioni)
    if (url.pathname === '/rest/v1/rpc/salva_simulazione') {
      const p = richiesta.postDataJSON() as Record<string, unknown>
      const riga = {
        id: p.p_id,
        atleta_id: p.p_atleta,
        giorno: p.p_giorno,
        formato: p.p_formato,
        distanza: p.p_distanza,
        bersaglio: p.p_bersaglio,
        frecce: p.p_frecce,
        // Come il server: senza note nella richiesta restano quelle che c'erano.
        note: p.p_note ?? simulazioni.find((r) => r.id === p.p_id)?.note ?? {},
        posizioni: p.p_posizioni ?? simulazioni.find((r) => r.id === p.p_id)?.posizioni ?? [],
        compound: p.p_compound ?? simulazioni.find((r) => r.id === p.p_id)?.compound ?? false,
        conclusa: p.p_conclusa,
        eliminata: p.p_eliminata,
        creata_il: p.p_creata_il,
        modificato_il: p.p_modificato_il,
        aggiornato_il: new Date().toISOString(),
      }
      const esistente = simulazioni.find((r) => r.id === riga.id)
      // Come il server: finché la sta segnando l'orologio il telefono non la cambia.
      if (
        esistente &&
        (esistente.padrone === 'orologio' ||
          Date.parse(String(esistente.modificato_il)) >= Date.parse(String(riga.modificato_il)))
      ) {
        return json(route, esistente)
      }
      if (esistente) Object.assign(esistente, riga)
      else simulazioni.push(riga)
      return json(route, riga)
    }

    // "Continua sul telefono": la simulazione dell'orologio passa al telefono.
    if (url.pathname === '/rest/v1/rpc/prendi_simulazione') {
      const { p_id } = richiesta.postDataJSON() as { p_id: string }
      const riga = simulazioni.find((r) => r.id === p_id)
      if (!riga) return json(route, { code: '42501', message: 'Accesso non valido' }, 403)
      if (riga.padrone === 'orologio') {
        Object.assign(riga, { padrone: 'telefono', aggiornato_il: new Date().toISOString() })
      }
      return json(route, riga)
    }

    // Le tacche e la posizione del mirino: come sul server, vince la modifica più recente.
    if (url.pathname === '/rest/v1/rpc/salva_tacca_mirino') {
      const p = richiesta.postDataJSON() as Record<string, string | number | boolean>
      const riga = {
        atleta_id: p.p_atleta,
        divisione: p.p_divisione,
        disciplina: p.p_disciplina,
        distanza: p.p_distanza,
        valore: p.p_valore,
        nota: p.p_nota,
        eliminata: p.p_eliminata,
        // Come il server: l'app vecchia non manda `p_calcolata` e salva una tacca scritta a mano.
        calcolata: p.p_calcolata === true,
        modificato_il: p.p_modificato_il,
        aggiornato_il: new Date().toISOString(),
      }
      const i = tacche.findIndex(
        (r) =>
          r.atleta_id === riga.atleta_id &&
          r.divisione === riga.divisione &&
          r.disciplina === riga.disciplina &&
          r.distanza === riga.distanza,
      )
      const esistente = tacche[i]
      if (
        esistente &&
        (Date.parse(String(esistente.modificato_il)) >= Date.parse(String(riga.modificato_il)) ||
          // Una calcolata non prende il posto di una scritta a mano.
          (riga.calcolata && !esistente.calcolata && !esistente.eliminata))
      ) {
        return json(route, esistente)
      }
      if (i >= 0) tacche[i] = riga
      else tacche.push(riga)
      return json(route, riga)
    }
    if (url.pathname === '/rest/v1/rpc/salva_posizione_mirino') {
      const p = richiesta.postDataJSON() as Record<string, string | number | null>
      const riga = {
        atleta_id: p.p_atleta,
        divisione: p.p_divisione,
        disciplina: p.p_disciplina,
        posizione: p.p_posizione,
        modificato_il: p.p_modificato_il,
        aggiornato_il: new Date().toISOString(),
      }
      const i = posizioniMirino.findIndex(
        (r) =>
          r.atleta_id === riga.atleta_id &&
          r.divisione === riga.divisione &&
          r.disciplina === riga.disciplina,
      )
      const esistente = posizioniMirino[i]
      if (
        esistente &&
        Date.parse(String(esistente.modificato_il)) >= Date.parse(String(riga.modificato_il))
      ) {
        return json(route, esistente)
      }
      if (i >= 0) posizioniMirino[i] = riga
      else posizioniMirino.push(riga)
      return json(route, riga)
    }

    // La correzione di una sessione del contafrecce: solo chiuse (o di un giorno passato), poi è del telefono.
    if (url.pathname === '/rest/v1/rpc/correggi_sessione_frecce') {
      const p = richiesta.postDataJSON() as {
        p_id: string
        p_frecce: number
        p_eliminata: boolean
        p_modificato_il: string
      }
      const riga = sessioniFrecce.find((r) => r.id === p.p_id)
      if (!riga) return json(route, { id: null })
      if (riga.chiusa) {
        Object.assign(riga, {
          frecce: p.p_frecce,
          eliminata: p.p_eliminata,
          modificato_il: p.p_modificato_il,
          padrone: 'telefono',
          aggiornato_il: new Date().toISOString(),
        })
      }
      return json(route, riga)
    }

    // L'orologio: collegare con il codice (che vale una volta sola), elencare e scollegare.
    if (url.pathname === '/rest/v1/rpc/miei_orologi') return json(route, orologi)
    if (url.pathname === '/rest/v1/rpc/conferma_orologio') {
      const { p_codice } = richiesta.postDataJSON() as { p_codice: string }
      if (p_codice !== CODICE_OROLOGIO_PROVA || orologi.length > 0) return json(route, false)
      orologi.push({
        id: '20000000-0000-0000-0000-000000000001',
        nome: 'Instinct 2X',
        piattaforma: 'garmin',
        collegato_il: new Date().toISOString(),
        usato_il: null,
      })
      return json(route, true)
    }
    if (url.pathname === '/rest/v1/rpc/scollega_orologio') {
      const { p_id } = richiesta.postDataJSON() as { p_id: string }
      const i = orologi.findIndex((o) => o.id === p_id)
      if (i >= 0) orologi.splice(i, 1)
      return json(route, i >= 0)
    }

    // Funzione del server aggiorna-atleta (lettura immediata della scheda di un atleta appena aggiunto).
    if (url.pathname === '/functions/v1/aggiorna-atleta') {
      richiesteFunzione.push({ azione: 'aggiorna-atleta' })
      return json(route, { letture: [], fermato: null })
    }

    // Funzione del server crea-accesso.
    if (url.pathname === '/functions/v1/crea-accesso') {
      const corpo = richiesta.postDataJSON() as { azione: string; atletaId: string }
      richiesteFunzione.push(corpo)
      const atleta = atleti.find((a) => a.id === corpo.atletaId)!
      if (corpo.azione === 'revoca') {
        atleta.utente_id = null
        return json(route, { revocato: true })
      }
      atleta.utente_id = `00000000-0000-0000-0000-${atleta.matricola.padStart(12, '0')}`
      return json(route, {
        link: `https://arcieri-eugubini.pages.dev/accesso#m=${atleta.matricola}&c=${CODICE_PROVA}`,
        codice: CODICE_PROVA,
      })
    }

    return json(route, { message: `Non simulato: ${url.pathname}` }, 404)
  })

  return {
    server,
    atleti,
    richiesteFunzione,
    richiesteCambiamenti,
    allenamento,
    simulazioni,
    allenatoriAtleti,
    risposte,
    orologi,
    sessioniFrecce,
    tacche,
    posizioniMirino,
  }
}
