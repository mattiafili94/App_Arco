export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      allenamento_giorni: {
        Row: {
          aggiornato_il: string
          atleta_id: string
          fatto: boolean
          frecce_libere: number
          giorno: string
          modificato_il: string
          nota: string
          programma: string
          programma_modificato_da: string | null
          programma_modificato_il: string
        }
        Insert: {
          aggiornato_il?: string
          atleta_id: string
          fatto?: boolean
          frecce_libere?: number
          giorno: string
          modificato_il: string
          nota?: string
          programma?: string
          programma_modificato_da?: string | null
          programma_modificato_il: string
        }
        Update: {
          aggiornato_il?: string
          atleta_id?: string
          fatto?: boolean
          frecce_libere?: number
          giorno?: string
          modificato_il?: string
          nota?: string
          programma?: string
          programma_modificato_da?: string | null
          programma_modificato_il?: string
        }
        Relationships: [
          {
            foreignKeyName: "allenamento_giorni_atleta_id_fkey"
            columns: ["atleta_id"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "allenamento_giorni_programma_modificato_da_fkey"
            columns: ["programma_modificato_da"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
        ]
      }
      allenatori_atleti: {
        Row: {
          aggiornato_il: string
          allenatore_id: string
          atleta_id: string
        }
        Insert: {
          aggiornato_il?: string
          allenatore_id: string
          atleta_id: string
        }
        Update: {
          aggiornato_il?: string
          allenatore_id?: string
          atleta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "allenatori_atleti_allenatore_id_fkey"
            columns: ["allenatore_id"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "allenatori_atleti_atleta_id_fkey"
            columns: ["atleta_id"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
        ]
      }
      atleti: {
        Row: {
          aggiornato_il: string
          allenatore: boolean
          attivo: boolean
          classe: string | null
          classi_ranking: Json
          cognome: string
          creato_il: string
          genere: string | null
          ha_accesso: boolean | null
          id: string
          matricola: string
          nome: string
          ruolo: Database["public"]["Enums"]["ruolo"]
          scheda_letta_il: string | null
          tecnico_regionale: boolean
          utente_id: string | null
        }
        Insert: {
          aggiornato_il?: string
          allenatore?: boolean
          attivo?: boolean
          classe?: string | null
          classi_ranking?: Json
          cognome: string
          creato_il?: string
          genere?: string | null
          ha_accesso?: boolean | null
          id?: string
          matricola: string
          nome: string
          ruolo?: Database["public"]["Enums"]["ruolo"]
          scheda_letta_il?: string | null
          tecnico_regionale?: boolean
          utente_id?: string | null
        }
        Update: {
          aggiornato_il?: string
          allenatore?: boolean
          attivo?: boolean
          classe?: string | null
          classi_ranking?: Json
          cognome?: string
          creato_il?: string
          genere?: string | null
          ha_accesso?: boolean | null
          id?: string
          matricola?: string
          nome?: string
          ruolo?: Database["public"]["Enums"]["ruolo"]
          scheda_letta_il?: string | null
          tecnico_regionale?: boolean
          utente_id?: string | null
        }
        Relationships: []
      }
      avvisi_programma: {
        Row: {
          allenatore_id: string
          atleta_id: string
          creato_il: string
          id: number
          inviato_il: string | null
          settimana: string
          ultima_modifica_il: string
        }
        Insert: {
          allenatore_id: string
          atleta_id: string
          creato_il?: string
          id?: never
          inviato_il?: string | null
          settimana: string
          ultima_modifica_il?: string
        }
        Update: {
          allenatore_id?: string
          atleta_id?: string
          creato_il?: string
          id?: never
          inviato_il?: string | null
          settimana?: string
          ultima_modifica_il?: string
        }
        Relationships: [
          {
            foreignKeyName: "avvisi_programma_allenatore_id_fkey"
            columns: ["allenatore_id"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avvisi_programma_atleta_id_fkey"
            columns: ["atleta_id"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
        ]
      }
      avvisi_sistema: {
        Row: {
          chiave: string
          creato_il: string
          id: number
          inviato_il: string | null
          testo: string
          tipo: string
          titolo: string
        }
        Insert: {
          chiave: string
          creato_il?: string
          id?: never
          inviato_il?: string | null
          testo: string
          tipo: string
          titolo: string
        }
        Update: {
          chiave?: string
          creato_il?: string
          id?: never
          inviato_il?: string | null
          testo?: string
          tipo?: string
          titolo?: string
        }
        Relationships: []
      }
      avvisi_sondaggio: {
        Row: {
          creato_il: string
          escluso_id: string | null
          gara_codice: string
          id: number
          inviato_il: string | null
          risposte: number
          tipo: string
        }
        Insert: {
          creato_il?: string
          escluso_id?: string | null
          gara_codice: string
          id?: never
          inviato_il?: string | null
          risposte?: number
          tipo: string
        }
        Update: {
          creato_il?: string
          escluso_id?: string | null
          gara_codice?: string
          id?: never
          inviato_il?: string | null
          risposte?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "avvisi_sondaggio_escluso_id_fkey"
            columns: ["escluso_id"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avvisi_sondaggio_gara_codice_fkey"
            columns: ["gara_codice"]
            isOneToOne: false
            referencedRelation: "gare"
            referencedColumns: ["codice"]
          },
        ]
      }
      classifiche: {
        Row: {
          aggiornato_il: string
          atleta_id: string | null
          categoria: string
          categoria_eta: string | null
          classe: string
          classe_atleta: string | null
          cognome: string
          colonne_conteggi: string[]
          conteggi: number[]
          divisione: string
          esito: string
          gara_codice: string
          nome: string
          nome_completo: string
          ordine: number
          parziali: Json
          posizione: number | null
          prove: Json
          provvisoria: boolean
          societa_codice: string
          societa_nome: string
          totale: number
          turno: string | null
        }
        Insert: {
          aggiornato_il?: string
          atleta_id?: string | null
          categoria: string
          categoria_eta?: string | null
          classe: string
          classe_atleta?: string | null
          cognome: string
          colonne_conteggi: string[]
          conteggi: number[]
          divisione: string
          esito: string
          gara_codice: string
          nome: string
          nome_completo: string
          ordine: number
          parziali?: Json
          posizione?: number | null
          prove?: Json
          provvisoria: boolean
          societa_codice: string
          societa_nome: string
          totale: number
          turno?: string | null
        }
        Update: {
          aggiornato_il?: string
          atleta_id?: string | null
          categoria?: string
          categoria_eta?: string | null
          classe?: string
          classe_atleta?: string | null
          cognome?: string
          colonne_conteggi?: string[]
          conteggi?: number[]
          divisione?: string
          esito?: string
          gara_codice?: string
          nome?: string
          nome_completo?: string
          ordine?: number
          parziali?: Json
          posizione?: number | null
          prove?: Json
          provvisoria?: boolean
          societa_codice?: string
          societa_nome?: string
          totale?: number
          turno?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "classifiche_atleta_id_fkey"
            columns: ["atleta_id"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "classifiche_gara_codice_fkey"
            columns: ["gara_codice"]
            isOneToOne: false
            referencedRelation: "gare"
            referencedColumns: ["codice"]
          },
        ]
      }
      classifiche_ranking: {
        Row: {
          aggiornato_il: string
          categoria: string
          classe: string
          divisione: string
          genere: string
          letta_il: string
          righe: Json
          tipo: string
          totale: number
        }
        Insert: {
          aggiornato_il?: string
          categoria: string
          classe: string
          divisione: string
          genere: string
          letta_il?: string
          righe?: Json
          tipo: string
          totale: number
        }
        Update: {
          aggiornato_il?: string
          categoria?: string
          classe?: string
          divisione?: string
          genere?: string
          letta_il?: string
          righe?: Json
          tipo?: string
          totale?: number
        }
        Relationships: []
      }
      coda_letture: {
        Row: {
          chiave: string
          creato_il: string
          da_fare_dal: string
          priorita: number
          tentativi: number
          tipo: string
          ultimo_errore: string | null
        }
        Insert: {
          chiave: string
          creato_il?: string
          da_fare_dal?: string
          priorita?: number
          tentativi?: number
          tipo: string
          ultimo_errore?: string | null
        }
        Update: {
          chiave?: string
          creato_il?: string
          da_fare_dal?: string
          priorita?: number
          tentativi?: number
          tipo?: string
          ultimo_errore?: string | null
        }
        Relationships: []
      }
      configurazione: {
        Row: {
          chiave: string
          valore: string
        }
        Insert: {
          chiave: string
          valore: string
        }
        Update: {
          chiave?: string
          valore?: string
        }
        Relationships: []
      }
      eliminazioni: {
        Row: {
          chiave: Json
          eliminato_il: string
          id: number
          tabella: string
        }
        Insert: {
          chiave: Json
          eliminato_il?: string
          id?: never
          tabella: string
        }
        Update: {
          chiave?: Json
          eliminato_il?: string
          id?: never
          tabella?: string
        }
        Relationships: []
      }
      frecce_orologio: {
        Row: {
          aggiornato_il: string
          eliminata: boolean
          id: string
          indice: number
          modificato_il: string
          simulazione_id: string
          valore: string
        }
        Insert: {
          aggiornato_il?: string
          eliminata?: boolean
          id: string
          indice: number
          modificato_il: string
          simulazione_id: string
          valore: string
        }
        Update: {
          aggiornato_il?: string
          eliminata?: boolean
          id?: string
          indice?: number
          modificato_il?: string
          simulazione_id?: string
          valore?: string
        }
        Relationships: [
          {
            foreignKeyName: "frecce_orologio_simulazione_id_fkey"
            columns: ["simulazione_id"]
            isOneToOne: false
            referencedRelation: "simulazioni"
            referencedColumns: ["id"]
          },
        ]
      }
      gare: {
        Row: {
          aggiornato_il: string
          al: string
          calendario: string
          codice: string
          creato_il: string
          dal: string
          dettaglio: string | null
          etag_risultati: string | null
          ha_invito: boolean
          impronta_risultati: string | null
          in_calendario_umbria: boolean
          localita: string
          modificato_risultati: string | null
          regione: string | null
          risultati_aggiornati_il: string | null
          societa_codice: string | null
          societa_nome: string | null
          stato: string
          tipologia: string
          url_risultati: string | null
        }
        Insert: {
          aggiornato_il?: string
          al: string
          calendario: string
          codice: string
          creato_il?: string
          dal: string
          dettaglio?: string | null
          etag_risultati?: string | null
          ha_invito?: boolean
          impronta_risultati?: string | null
          in_calendario_umbria?: boolean
          localita: string
          modificato_risultati?: string | null
          regione?: string | null
          risultati_aggiornati_il?: string | null
          societa_codice?: string | null
          societa_nome?: string | null
          stato: string
          tipologia: string
          url_risultati?: string | null
        }
        Update: {
          aggiornato_il?: string
          al?: string
          calendario?: string
          codice?: string
          creato_il?: string
          dal?: string
          dettaglio?: string | null
          etag_risultati?: string | null
          ha_invito?: boolean
          impronta_risultati?: string | null
          in_calendario_umbria?: boolean
          localita?: string
          modificato_risultati?: string | null
          regione?: string | null
          risultati_aggiornati_il?: string | null
          societa_codice?: string | null
          societa_nome?: string | null
          stato?: string
          tipologia?: string
          url_risultati?: string | null
        }
        Relationships: []
      }
      inviti: {
        Row: {
          aggiornato_il: string
          email: string | null
          gara_codice: string
          luogo: string | null
          riferimento: string | null
          testo: string
          trovato_il: string
          verificato: boolean
          web: string | null
        }
        Insert: {
          aggiornato_il?: string
          email?: string | null
          gara_codice: string
          luogo?: string | null
          riferimento?: string | null
          testo: string
          trovato_il?: string
          verificato?: boolean
          web?: string | null
        }
        Update: {
          aggiornato_il?: string
          email?: string | null
          gara_codice?: string
          luogo?: string | null
          riferimento?: string | null
          testo?: string
          trovato_il?: string
          verificato?: boolean
          web?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inviti_gara_codice_fkey"
            columns: ["gara_codice"]
            isOneToOne: true
            referencedRelation: "gare"
            referencedColumns: ["codice"]
          },
        ]
      }
      iscrizioni_push: {
        Row: {
          atleta_id: string
          auth: string
          creato_il: string
          endpoint: string
          inviti: boolean
          p256dh: string
          programma: boolean
          risposte: boolean
          sistema: boolean
          sondaggi: boolean
        }
        Insert: {
          atleta_id: string
          auth: string
          creato_il?: string
          endpoint: string
          inviti?: boolean
          p256dh: string
          programma?: boolean
          risposte?: boolean
          sistema?: boolean
          sondaggi?: boolean
        }
        Update: {
          atleta_id?: string
          auth?: string
          creato_il?: string
          endpoint?: string
          inviti?: boolean
          p256dh?: string
          programma?: boolean
          risposte?: boolean
          sistema?: boolean
          sondaggi?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "iscrizioni_push_atleta_id_fkey"
            columns: ["atleta_id"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
        ]
      }
      letture: {
        Row: {
          chiave: string
          creato_il: string
          esito: string
          id: number
          messaggio: string | null
          richieste: number
          tipo: string
        }
        Insert: {
          chiave: string
          creato_il?: string
          esito: string
          id?: never
          messaggio?: string | null
          richieste?: number
          tipo: string
        }
        Update: {
          chiave?: string
          creato_il?: string
          esito?: string
          id?: never
          messaggio?: string | null
          richieste?: number
          tipo?: string
        }
        Relationships: []
      }
      notifiche: {
        Row: {
          creata_il: string
          gara_codice: string
          id: number
          inviata_il: string | null
          testo: string
          titolo: string
        }
        Insert: {
          creata_il?: string
          gara_codice: string
          id?: never
          inviata_il?: string | null
          testo: string
          titolo: string
        }
        Update: {
          creata_il?: string
          gara_codice?: string
          id?: never
          inviata_il?: string | null
          testo?: string
          titolo?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifiche_gara_codice_fkey"
            columns: ["gara_codice"]
            isOneToOne: true
            referencedRelation: "gare"
            referencedColumns: ["codice"]
          },
        ]
      }
      orologi: {
        Row: {
          atleta_id: string | null
          codice: string | null
          codice_scade_il: string | null
          collegato_il: string | null
          creato_il: string
          id: string
          impronta: string
          nome: string
          piattaforma: string
          usato_il: string | null
        }
        Insert: {
          atleta_id?: string | null
          codice?: string | null
          codice_scade_il?: string | null
          collegato_il?: string | null
          creato_il?: string
          id?: string
          impronta: string
          nome: string
          piattaforma: string
          usato_il?: string | null
        }
        Update: {
          atleta_id?: string | null
          codice?: string | null
          codice_scade_il?: string | null
          collegato_il?: string | null
          creato_il?: string
          id?: string
          impronta?: string
          nome?: string
          piattaforma?: string
          usato_il?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orologi_atleta_id_fkey"
            columns: ["atleta_id"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
        ]
      }
      partecipazioni: {
        Row: {
          aggiornato_il: string
          atleta_id: string
          classe: string
          divisione: string
          gara_codice: string
          posizione: number | null
          rank: string
          totale: number | null
        }
        Insert: {
          aggiornato_il?: string
          atleta_id: string
          classe: string
          divisione: string
          gara_codice: string
          posizione?: number | null
          rank: string
          totale?: number | null
        }
        Update: {
          aggiornato_il?: string
          atleta_id?: string
          classe?: string
          divisione?: string
          gara_codice?: string
          posizione?: number | null
          rank?: string
          totale?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "partecipazioni_atleta_id_fkey"
            columns: ["atleta_id"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partecipazioni_gara_codice_fkey"
            columns: ["gara_codice"]
            isOneToOne: false
            referencedRelation: "gare"
            referencedColumns: ["codice"]
          },
        ]
      }
      posizioni_mirino: {
        Row: {
          aggiornato_il: string
          atleta_id: string
          disciplina: string
          divisione: string
          modificato_il: string
          posizione: number | null
        }
        Insert: {
          aggiornato_il?: string
          atleta_id: string
          disciplina: string
          divisione: string
          modificato_il: string
          posizione?: number | null
        }
        Update: {
          aggiornato_il?: string
          atleta_id?: string
          disciplina?: string
          divisione?: string
          modificato_il?: string
          posizione?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "posizioni_mirino_atleta_id_fkey"
            columns: ["atleta_id"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
        ]
      }
      risposte_sondaggio: {
        Row: {
          aggiornato_il: string
          atleta_id: string
          gara_codice: string
          modificato_il: string
          partecipa: boolean
          turno: string | null
        }
        Insert: {
          aggiornato_il?: string
          atleta_id: string
          gara_codice: string
          modificato_il: string
          partecipa: boolean
          turno?: string | null
        }
        Update: {
          aggiornato_il?: string
          atleta_id?: string
          gara_codice?: string
          modificato_il?: string
          partecipa?: boolean
          turno?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "risposte_sondaggio_atleta_id_fkey"
            columns: ["atleta_id"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "risposte_sondaggio_gara_codice_fkey"
            columns: ["gara_codice"]
            isOneToOne: false
            referencedRelation: "sondaggi"
            referencedColumns: ["gara_codice"]
          },
        ]
      }
      sessioni_frecce: {
        Row: {
          aggiornato_il: string
          arco: string
          atleta_id: string
          chiusa: boolean
          eliminata: boolean
          frecce: number
          giorno: string
          id: string
          iniziata_il: string
          modificato_il: string
          padrone: string
        }
        Insert: {
          aggiornato_il?: string
          arco: string
          atleta_id: string
          chiusa?: boolean
          eliminata?: boolean
          frecce: number
          giorno: string
          id: string
          iniziata_il: string
          modificato_il: string
          padrone?: string
        }
        Update: {
          aggiornato_il?: string
          arco?: string
          atleta_id?: string
          chiusa?: boolean
          eliminata?: boolean
          frecce?: number
          giorno?: string
          id?: string
          iniziata_il?: string
          modificato_il?: string
          padrone?: string
        }
        Relationships: [
          {
            foreignKeyName: "sessioni_frecce_atleta_id_fkey"
            columns: ["atleta_id"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
        ]
      }
      simulazioni: {
        Row: {
          aggiornato_il: string
          atleta_id: string
          bersaglio: string
          compound: boolean
          conclusa: boolean
          creata_il: string
          distanza: number | null
          eliminata: boolean
          formato: string
          frecce: Json
          giorno: string
          id: string
          modificato_il: string
          note: Json
          padrone: string
          posizioni: Json
        }
        Insert: {
          aggiornato_il?: string
          atleta_id: string
          bersaglio: string
          compound?: boolean
          conclusa?: boolean
          creata_il: string
          distanza?: number | null
          eliminata?: boolean
          formato: string
          frecce?: Json
          giorno: string
          id: string
          modificato_il: string
          note?: Json
          padrone?: string
          posizioni?: Json
        }
        Update: {
          aggiornato_il?: string
          atleta_id?: string
          bersaglio?: string
          compound?: boolean
          conclusa?: boolean
          creata_il?: string
          distanza?: number | null
          eliminata?: boolean
          formato?: string
          frecce?: Json
          giorno?: string
          id?: string
          modificato_il?: string
          note?: Json
          padrone?: string
          posizioni?: Json
        }
        Relationships: [
          {
            foreignKeyName: "simulazioni_atleta_id_fkey"
            columns: ["atleta_id"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
        ]
      }
      sondaggi: {
        Row: {
          aggiornato_il: string
          aperto: boolean
          aperto_da: string | null
          aperto_il: string
          chiuso_il: string | null
          gara_codice: string
          turni: string[]
        }
        Insert: {
          aggiornato_il?: string
          aperto?: boolean
          aperto_da?: string | null
          aperto_il?: string
          chiuso_il?: string | null
          gara_codice: string
          turni?: string[]
        }
        Update: {
          aggiornato_il?: string
          aperto?: boolean
          aperto_da?: string | null
          aperto_il?: string
          chiuso_il?: string | null
          gara_codice?: string
          turni?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "sondaggi_aperto_da_fkey"
            columns: ["aperto_da"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sondaggi_gara_codice_fkey"
            columns: ["gara_codice"]
            isOneToOne: true
            referencedRelation: "gare"
            referencedColumns: ["codice"]
          },
        ]
      }
      tacche_mirino: {
        Row: {
          aggiornato_il: string
          atleta_id: string
          calcolata: boolean
          disciplina: string
          distanza: number
          divisione: string
          eliminata: boolean
          modificato_il: string
          nota: string
          valore: number
        }
        Insert: {
          aggiornato_il?: string
          atleta_id: string
          calcolata?: boolean
          disciplina: string
          distanza: number
          divisione: string
          eliminata?: boolean
          modificato_il: string
          nota?: string
          valore: number
        }
        Update: {
          aggiornato_il?: string
          atleta_id?: string
          calcolata?: boolean
          disciplina?: string
          distanza?: number
          divisione?: string
          eliminata?: boolean
          modificato_il?: string
          nota?: string
          valore?: number
        }
        Relationships: [
          {
            foreignKeyName: "tacche_mirino_atleta_id_fkey"
            columns: ["atleta_id"]
            isOneToOne: false
            referencedRelation: "atleti"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accoda_avviso_sistema: {
        Args: {
          p_chiave: string
          p_testo: string
          p_tipo: string
          p_titolo: string
        }
        Returns: boolean
      }
      allenamento_accessibile: { Args: { p_atleta: string }; Returns: boolean }
      allenamento_proprio: { Args: { p_atleta: string }; Returns: boolean }
      apri_sondaggio:
        | { Args: { p_gara: string }; Returns: undefined }
        | { Args: { p_gara: string; p_turni: string[] }; Returns: undefined }
      avvisi_pronti: { Args: never; Returns: boolean }
      cambiamenti: {
        Args: { p_cursori?: Json; p_eliminazione?: number; p_limite?: number }
        Returns: Json
      }
      cambiamenti_dati: {
        Args: { p_cursori?: Json; p_eliminazione?: number; p_limite?: number }
        Returns: Json
      }
      chiudi_sondaggio: { Args: { p_gara: string }; Returns: undefined }
      conferma_orologio: { Args: { p_codice: string }; Returns: boolean }
      collega_righe: { Args: { p_righe: Json }; Returns: number }
      controlla_turni: {
        Args: {
          g: Database["public"]["Tables"]["gare"]["Row"]
          turni: string[]
        }
        Returns: undefined
      }
      correggi_sessione_frecce: {
        Args: {
          p_eliminata: boolean
          p_frecce: number
          p_id: string
          p_modificato_il: string
        }
        Returns: {
          aggiornato_il: string
          arco: string
          atleta_id: string
          chiusa: boolean
          eliminata: boolean
          frecce: number
          giorno: string
          id: string
          iniziata_il: string
          modificato_il: string
          padrone: string
        }
        SetofOptions: {
          from: "*"
          to: "sessioni_frecce"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      e_amministratore: { Args: never; Returns: boolean }
      e_membro: { Args: never; Returns: boolean }
      imposta_avvisi:
        | {
            Args: {
              p_endpoint: string
              p_inviti: boolean
              p_programma: boolean
            }
            Returns: boolean
          }
        | {
            Args: {
              p_endpoint: string
              p_inviti: boolean
              p_programma: boolean
              p_risposte: boolean
              p_sondaggi: boolean
            }
            Returns: boolean
          }
        | {
            Args: {
              p_endpoint: string
              p_inviti: boolean
              p_programma: boolean
              p_risposte: boolean
              p_sistema: boolean
              p_sondaggi: boolean
            }
            Returns: boolean
          }
      mie_classifiche: {
        Args: { p_matricola: string }
        Returns: {
          aggiornato_il: string
          categoria: string
          classe: string
          divisione: string
          genere: string
          letta_il: string
          riga: Json
          tipo: string
          totale: number
        }[]
      }
      miei_orologi: {
        Args: never
        Returns: {
          collegato_il: string
          id: string
          nome: string
          piattaforma: string
          usato_il: string
        }[]
      }
      mio_atleta_id: { Args: never; Returns: string }
      modifica_turni_sondaggio: {
        Args: { p_gara: string; p_turni: string[] }
        Returns: undefined
      }
      oggi_italia: { Args: never; Returns: string }
      orologio_di: {
        Args: { p_segreto: string }
        Returns: {
          atleta_id: string
          orologio_id: string
        }[]
      }
      orologio_invia: {
        Args: { p_frecce: Json; p_segreto: string; p_simulazioni: Json }
        Returns: Json
      }
      orologio_invia_sessioni: {
        Args: { p_segreto: string; p_sessioni: Json }
        Returns: Json
      }
      orologio_nuovo: {
        Args: { p_impronta: string; p_nome: string; p_piattaforma: string }
        Returns: string
      }
      orologio_nuovo_codice: {
        Args: { p_impronta: string; p_nome: string; p_piattaforma: string }
        Returns: Json
      }
      orologio_stato: { Args: { p_segreto: string }; Returns: Json }
      pota_classifiche: { Args: { p_prima_del: string }; Returns: number }
      pota_gare: { Args: { p_prima_del: string }; Returns: number }
      prendi_simulazione: {
        Args: { p_id: string }
        Returns: {
          aggiornato_il: string
          atleta_id: string
          bersaglio: string
          compound: boolean
          conclusa: boolean
          creata_il: string
          distanza: number | null
          eliminata: boolean
          formato: string
          frecce: Json
          giorno: string
          id: string
          modificato_il: string
          note: Json
          padrone: string
          posizioni: Json
        }
        SetofOptions: {
          from: "*"
          to: "simulazioni"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      registra_push: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string }
        Returns: undefined
      }
      rimuovi_push: { Args: { p_endpoint: string }; Returns: undefined }
      rispondi_sondaggio:
        | {
            Args: {
              p_gara: string
              p_modificato_il: string
              p_partecipa: boolean
            }
            Returns: {
              aggiornato_il: string
              atleta_id: string
              gara_codice: string
              modificato_il: string
              partecipa: boolean
              turno: string | null
            }
            SetofOptions: {
              from: "*"
              to: "risposte_sondaggio"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              p_gara: string
              p_modificato_il: string
              p_partecipa: boolean
              p_turno: string
            }
            Returns: {
              aggiornato_il: string
              atleta_id: string
              gara_codice: string
              modificato_il: string
              partecipa: boolean
              turno: string | null
            }
            SetofOptions: {
              from: "*"
              to: "risposte_sondaggio"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      salva_allenamento_giorno: {
        Args: {
          p_atleta: string
          p_fatto: boolean
          p_frecce_libere: number
          p_giorno: string
          p_modificato_il: string
          p_nota: string
          p_programma: string
          p_programma_modificato_il?: string
        }
        Returns: {
          aggiornato_il: string
          atleta_id: string
          fatto: boolean
          frecce_libere: number
          giorno: string
          modificato_il: string
          nota: string
          programma: string
          programma_modificato_da: string | null
          programma_modificato_il: string
        }
        SetofOptions: {
          from: "*"
          to: "allenamento_giorni"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      salva_classifica: {
        Args: {
          p_gara: string
          p_impronta: string
          p_provvisoria: boolean
          p_righe: Json
        }
        Returns: number
      }
      salva_classifica_ranking: {
        Args: {
          p_categoria: string
          p_classe: string
          p_divisione: string
          p_genere: string
          p_righe: Json
          p_tipo: string
          p_totale: number
        }
        Returns: undefined
      }
      salva_posizione_mirino: {
        Args: {
          p_atleta: string
          p_disciplina: string
          p_divisione: string
          p_modificato_il: string
          p_posizione: number
        }
        Returns: {
          aggiornato_il: string
          atleta_id: string
          disciplina: string
          divisione: string
          modificato_il: string
          posizione: number | null
        }
        SetofOptions: {
          from: "*"
          to: "posizioni_mirino"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      salva_simulazione: {
        Args: {
          p_atleta: string
          p_bersaglio: string
          p_compound?: boolean
          p_conclusa: boolean
          p_creata_il: string
          p_distanza: number
          p_eliminata: boolean
          p_formato: string
          p_frecce: Json
          p_giorno: string
          p_id: string
          p_modificato_il: string
          p_note?: Json
          p_posizioni?: Json
        }
        Returns: {
          aggiornato_il: string
          atleta_id: string
          bersaglio: string
          compound: boolean
          conclusa: boolean
          creata_il: string
          distanza: number | null
          eliminata: boolean
          formato: string
          frecce: Json
          giorno: string
          id: string
          modificato_il: string
          note: Json
          padrone: string
          posizioni: Json
        }
        SetofOptions: {
          from: "*"
          to: "simulazioni"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      salva_storico: {
        Args: { p_atleta: string; p_righe: Json }
        Returns: number
      }
      salva_tacca_mirino:
        | {
            Args: {
              p_atleta: string
              p_disciplina: string
              p_distanza: number
              p_divisione: string
              p_eliminata: boolean
              p_modificato_il: string
              p_nota: string
              p_valore: number
            }
            Returns: {
              aggiornato_il: string
              atleta_id: string
              calcolata: boolean
              disciplina: string
              distanza: number
              divisione: string
              eliminata: boolean
              modificato_il: string
              nota: string
              valore: number
            }
            SetofOptions: {
              from: "*"
              to: "tacche_mirino"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              p_atleta: string
              p_calcolata: boolean
              p_disciplina: string
              p_distanza: number
              p_divisione: string
              p_eliminata: boolean
              p_modificato_il: string
              p_nota: string
              p_valore: number
            }
            Returns: {
              aggiornato_il: string
              atleta_id: string
              calcolata: boolean
              disciplina: string
              distanza: number
              divisione: string
              eliminata: boolean
              modificato_il: string
              nota: string
              valore: number
            }
            SetofOptions: {
              from: "*"
              to: "tacche_mirino"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      scollega_orologio: { Args: { p_id: string }; Returns: boolean }
      segui_atleta: {
        Args: { p_atleta: string; p_segui: boolean }
        Returns: boolean
      }
      stato_aggiornamento: { Args: never; Returns: Json }
    }
    Enums: {
      ruolo: "atleta" | "amministratore"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      ruolo: ["atleta", "amministratore"],
    },
  },
} as const
