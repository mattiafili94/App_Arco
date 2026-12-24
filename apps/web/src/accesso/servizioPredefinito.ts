import type { ServizioAccesso } from './servizio'
import { creaServizioSupabase } from './servizioSupabase'

const url = import.meta.env.VITE_SUPABASE_URL
const chiave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/**
 * Servizio usato dall'app. Se la build non ha l'indirizzo di Supabase (es. una copia senza
 * configurazione), l'app resta sulla pagina Accedi e lo dice, invece di rompersi.
 */
export const servizioPredefinito: ServizioAccesso =
  url && chiave
    ? creaServizioSupabase(url, chiave)
    : {
        remoto: {
          cambiamenti: async () => ({
            tabelle: {},
            eliminazioni: [],
            ultima_eliminazione: 0,
            altro: false,
          }),
          salvaAllenamento: async () => {
            throw new Error('App non collegata al server.')
          },
          salvaSimulazione: async () => {
            throw new Error('App non collegata al server.')
          },
          prendiSimulazione: async () => {
            throw new Error('App non collegata al server.')
          },
          salvaRisposta: async () => {
            throw new Error('App non collegata al server.')
          },
          correggiSessione: async () => {
            throw new Error('App non collegata al server.')
          },
          salvaTacca: async () => {
            throw new Error('App non collegata al server.')
          },
          salvaPosizioneMirino: async () => {
            throw new Error('App non collegata al server.')
          },
        },
        classifica: {
          miePosizioni: async () => [],
          leggi: async () => null,
          aggiorna: async () => ({ esito: 'errore', errore: 'App non collegata al server.' }),
        },
        sessioneSalvata: async () => null,
        accedi: async () => ({ esito: 'errore' }),
        esci: async () => {},
        profilo: async () => null,
        quandoEsce: () => () => {},
        quandoRinnova: () => () => {},
        elencoAtleti: async () => [],
        aggiungiAtleta: async () => ({ esito: 'errore' }),
        generaLink: async () => {
          throw new Error('App non collegata al server.')
        },
        revocaAccesso: async () => {
          throw new Error('App non collegata al server.')
        },
        registraPush: async () => {
          throw new Error('App non collegata al server.')
        },
        rimuoviPush: async () => {},
        impostaAvvisi: async () => {},
        seguiAtleta: async () => {
          throw new Error('App non collegata al server.')
        },
        impostaAllenatore: async () => {
          throw new Error('App non collegata al server.')
        },
        impostaTecnicoRegionale: async () => {
          throw new Error('App non collegata al server.')
        },
        apriSondaggio: async () => {
          throw new Error('App non collegata al server.')
        },
        chiudiSondaggio: async () => {
          throw new Error('App non collegata al server.')
        },
        modificaTurniSondaggio: async () => {
          throw new Error('App non collegata al server.')
        },
        mieiOrologi: async () => [],
        collegaOrologio: async () => {
          throw new Error('App non collegata al server.')
        },
        scollegaOrologio: async () => {
          throw new Error('App non collegata al server.')
        },
      }
