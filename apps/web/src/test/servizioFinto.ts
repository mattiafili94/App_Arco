import { vi } from 'vitest'
import type { Orologio } from '@arco/shared'
import type { Atleta, IscrizionePush, ServizioAccesso } from '../accesso/servizio'
import type { Avvisi } from '../notifiche/servizio'
import { ClassificaFinta } from './classificaFinta'
import { RemotoFinto } from './remotoFinto'

/** Atleti inventati per i test (nessun dato vero). */
export const AMMINISTRATORE: Atleta = {
  id: 'id-anna',
  matricola: '900001',
  nome: 'Anna',
  cognome: 'Prova',
  ruolo: 'amministratore',
  attivo: true,
  haAccesso: true,
}
export const ATLETA: Atleta = {
  id: 'id-bruno',
  matricola: '900002',
  nome: 'Bruno',
  cognome: 'Prova',
  ruolo: 'atleta',
  attivo: true,
  haAccesso: true,
}
export const SENZA_ACCESSO: Atleta = {
  id: 'id-carla',
  matricola: '900003',
  nome: 'Carla',
  cognome: 'Esempio',
  ruolo: 'atleta',
  attivo: true,
  haAccesso: false,
}

export const CODICE_GIUSTO = 'K7PM3XQR9A'
/** Il codice mostrato dall'orologio finto. */
export const CODICE_OROLOGIO = 'AB3X9K'

/**
 * Servizio finto: si comporta come Supabase con questi atleti. `collegato` è l'atleta con
 * l'accesso già fatto su questo "telefono" (null = nessuno).
 */
export function servizioFinto({
  collegato = ATLETA as Atleta | null,
  atleti = [AMMINISTRATORE, ATLETA, SENZA_ACCESSO],
  rete = true,
  remoto = new RemotoFinto(),
  classifica = new ClassificaFinta(),
  orologi = [] as Orologio[],
} = {}) {
  let utente: string | null = collegato?.id ?? null
  // Copie: un test non deve modificare gli atleti usati dagli altri.
  const elenco = atleti.map((a) => ({ ...a }))
  let collegati = orologi.map((o) => ({ ...o }))
  let avvisaUscita: (() => void) | null = null
  let avvisaRinnovo: (() => void) | null = null

  const servizio = {
    remoto,
    classifica,
    sessioneSalvata: vi.fn(async () => (utente ? { utenteId: utente } : null)),
    accedi: vi.fn(async (matricola: string, codice: string) => {
      if (!rete) return { esito: 'offline' as const }
      const atleta = elenco.find((a) => a.matricola === matricola)
      if (!atleta || codice !== CODICE_GIUSTO) return { esito: 'errato' as const }
      utente = atleta.id
      return { esito: 'ok' as const, utenteId: atleta.id }
    }),
    esci: vi.fn(async () => {
      utente = null
    }),
    profilo: vi.fn(async (utenteId: string) => {
      if (!rete) throw new Error('offline')
      return elenco.find((a) => a.id === utenteId && a.attivo) ?? null
    }),
    quandoEsce: vi.fn((avvisa: () => void) => {
      avvisaUscita = avvisa
      return () => {
        avvisaUscita = null
      }
    }),
    quandoRinnova: vi.fn((avvisa: () => void) => {
      avvisaRinnovo = avvisa
      return () => {
        avvisaRinnovo = null
      }
    }),
    elencoAtleti: vi.fn(async () => {
      if (!rete) throw new Error('offline')
      return [...elenco].sort((a, b) => a.cognome.localeCompare(b.cognome))
    }),
    aggiungiAtleta: vi.fn(async (dati: { matricola: string; nome: string; cognome: string }) => {
      if (elenco.some((a) => a.matricola === dati.matricola)) return { esito: 'duplicato' as const }
      elenco.push({
        ...dati,
        id: `id-${dati.matricola}`,
        ruolo: 'atleta',
        attivo: true,
        haAccesso: false,
      })
      return { esito: 'ok' as const }
    }),
    generaLink: vi.fn(async (atletaId: string) => {
      const a = elenco.find((x) => x.id === atletaId)!
      a.haAccesso = true
      return {
        link: `https://arcieri-eugubini.pages.dev/accesso#m=${a.matricola}&c=${CODICE_GIUSTO}`,
        codice: CODICE_GIUSTO,
      }
    }),
    revocaAccesso: vi.fn(async (atletaId: string) => {
      elenco.find((x) => x.id === atletaId)!.haAccesso = false
    }),
    registraPush: vi.fn<(i: IscrizionePush) => Promise<void>>(async () => {}),
    rimuoviPush: vi.fn<(endpoint: string) => Promise<void>>(async () => {}),
    impostaAvvisi: vi.fn<(endpoint: string, avvisi: Avvisi) => Promise<void>>(async () => {}),
    impostaTecnicoRegionale: vi.fn(async (atletaId: string, tecnico: boolean) => {
      if (!rete) throw new Error('Serve la rete. Riprova quando sei connesso.')
      elenco.find((x) => x.id === atletaId)!.tecnicoRegionale = tecnico
      const riga = remoto.righe.atleti.find((r) => r.id === atletaId)
      if (riga)
        remoto.scrivi('atleti', {
          ...riga,
          tecnico_regionale: tecnico,
          aggiornato_il: new Date().toISOString(),
        })
    }),
    // Come il server: il sondaggio arriva ai telefoni con la sincronizzazione.
    apriSondaggio: vi.fn(async (garaCodice: string, turni: string[] = []) => {
      if (!rete) throw new Error('Serve la rete. Riprova quando sei connesso.')
      const esistente = remoto.righe.sondaggi.find((s) => s.gara_codice === garaCodice)
      const adesso = new Date().toISOString()
      remoto.scrivi('sondaggi', {
        gara_codice: garaCodice,
        aperto_da: esistente?.aperto_da ?? utente,
        aperto_il: esistente?.aperto_il ?? adesso,
        turni,
        ...esistente,
        aperto: true,
        chiuso_il: null,
        aggiornato_il: adesso,
      })
    }),
    chiudiSondaggio: vi.fn(async (garaCodice: string) => {
      if (!rete) throw new Error('Serve la rete. Riprova quando sei connesso.')
      const esistente = remoto.righe.sondaggi.find((s) => s.gara_codice === garaCodice)
      const adesso = new Date().toISOString()
      if (esistente)
        remoto.scrivi('sondaggi', {
          ...esistente,
          aperto: false,
          chiuso_il: adesso,
          aggiornato_il: adesso,
        })
    }),
    // Come il server: i turni nuovi; chi aveva un turno tolto resta senza turno.
    modificaTurniSondaggio: vi.fn(async (garaCodice: string, turni: string[]) => {
      if (!rete) throw new Error('Serve la rete. Riprova quando sei connesso.')
      const esistente = remoto.righe.sondaggi.find((s) => s.gara_codice === garaCodice)
      const adesso = new Date().toISOString()
      if (!esistente) throw new Error('Non riuscito. Riprova tra poco.')
      remoto.scrivi('sondaggi', { ...esistente, turni, aggiornato_il: adesso })
      for (const r of remoto.righe.risposte_sondaggio.filter((x) => x.gara_codice === garaCodice)) {
        if (r.turno && !turni.includes(String(r.turno)))
          remoto.scrivi('risposte_sondaggio', { ...r, turno: null, aggiornato_il: adesso })
      }
    }),
    // Come il server: la riga di "chi segue chi" arriva ai telefoni con la sincronizzazione.
    seguiAtleta: vi.fn(async (atletaId: string, segui: boolean) => {
      if (!rete) throw new Error('Serve la rete. Riprova quando sei connesso.')
      const riga = { allenatore_id: utente!, atleta_id: atletaId }
      if (segui)
        remoto.scrivi('allenatori_atleti', { ...riga, aggiornato_il: new Date().toISOString() })
      else remoto.elimina('allenatori_atleti', riga)
    }),
    impostaAllenatore: vi.fn(async (atletaId: string, allenatore: boolean) => {
      if (!rete) throw new Error('Serve la rete. Riprova quando sei connesso.')
      elenco.find((x) => x.id === atletaId)!.allenatore = allenatore
      const riga = remoto.righe.atleti.find((r) => r.id === atletaId)
      if (riga)
        remoto.scrivi('atleti', { ...riga, allenatore, aggiornato_il: new Date().toISOString() })
    }),
    mieiOrologi: vi.fn(async () => {
      if (!rete) throw new Error('Serve la rete. Riprova quando sei connesso.')
      return collegati.map((o) => ({ ...o }))
    }),
    // Come il server: il codice vale una volta sola.
    collegaOrologio: vi.fn(async (codice: string) => {
      if (!rete) throw new Error('Serve la rete. Riprova quando sei connesso.')
      if (codice !== CODICE_OROLOGIO || collegati.some((o) => o.id === 'orologio-nuovo'))
        return false
      collegati.push({
        id: 'orologio-nuovo',
        nome: 'Instinct 2X',
        piattaforma: 'garmin',
        collegato_il: new Date().toISOString(),
        usato_il: null,
      })
      return true
    }),
    scollegaOrologio: vi.fn(async (id: string) => {
      if (!rete) throw new Error('Serve la rete. Riprova quando sei connesso.')
      collegati = collegati.filter((o) => o.id !== id)
    }),
  } satisfies ServizioAccesso

  return {
    servizio,
    remoto,
    classifica,
    /** Simula un accesso terminato dal server (es. revocato dall'amministratore). */
    simulaUscita: () => avvisaUscita?.(),
    /** Simula l'accesso rinnovato (ogni ora, o quando torna la rete). */
    simulaRinnovo: () => avvisaRinnovo?.(),
    impostaRete: (valore: boolean) => {
      rete = valore
    },
  }
}
