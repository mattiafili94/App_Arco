# PR 1 — Server: collegamento dell'orologio e frecce singole

**Obiettivo**: il database accetta le frecce mandate da un orologio collegato, senza doppioni e senza rompere le
simulazioni di oggi. Modello: Sonnet 5.5 alto; prima dell'unione revisione con Opus (tocca i permessi).

## Da leggere

`CLAUDE.md`; `docs/piani/orologio/README.md` (decisioni); le migrazioni `supabase/migrations/*simulazioni*.sql`
(l'ultima versione di `salva_simulazione` è in `20261114120000_simulazioni_bersaglio.sql`, i vincoli dei formati in
`20261115120000_simulazioni_campagna_3d.sql`); `allenamento_proprio` in `20261118120000_allenatore.sql`;
`supabase/functions/_shared/crea-accesso.ts` (la revoca mette `atleti.utente_id = null`); un test pgTAP esistente
sulle simulazioni come modello.

## Cosa fare (una migrazione `…_orologio.sql`)

1. Tabella **`orologi`**: `id`, `atleta_id` (null finché non è confermato), `impronta` (sha256 esadecimale del
   segreto, unica), `codice` + `codice_scade_il` (solo finché non è confermato), `nome` (≤ 60), `piattaforma`
   (`garmin`, `wearos`), `collegato_il`, `usato_il`, `creato_il`. RLS attiva, **nessuna lettura diretta** per
   anon e authenticated (l'impronta non esce mai).
2. Funzioni per l'orologio (`security definer`, `search_path = ''`, eseguibili da `anon`):
   - `orologio_nuovo(p_impronta, p_nome, p_piattaforma) → codice`: codice di 6 caratteri senza lettere che si
     confondono (0/O, 1/I), valido 10 minuti; cancella i non confermati scaduti; rifiuta oltre 50 in attesa.
   - `orologio_stato(p_segreto) → { collegato, nome_atleta }` (l'orologio la chiede ogni 5 s mentre aspetta).
   - `orologio_invia(p_segreto, p_simulazioni jsonb, p_frecce jsonb) → jsonb`: valido solo se l'orologio è
     collegato e l'atleta è attivo con un accesso (`utente_id` non nullo). Crea le simulazioni nuove con
     `padrone = 'orologio'`; inserisce le frecce per `id` (se esiste già vince `modificato_il` più recente;
     `eliminata` per "annulla"); rifiuta frecce e modifiche di simulazioni concluse o prese dal telefono, e date
     più avanti di un giorno. Ricompone `simulazioni.frecce` (valori in ordine di `indice`, solo non eliminate): i
     vincoli che ci sono già controllano valori e quantità. Aggiorna `usato_il`. Risponde con le simulazioni
     accettate e quelle rifiutate (con il motivo, es. `presa_dal_telefono`). Tutto ripetibile senza effetti doppi.
3. Funzioni per la web app (`authenticated`, solo per il proprio atleta): `conferma_orologio(p_codice)`,
   `miei_orologi()` (id, nome, piattaforma, collegato_il, usato_il), `scollega_orologio(p_id)`,
   `prendi_simulazione(p_id)` (passa `padrone` a `telefono`).
4. Tabella **`frecce_orologio`**: `id` (dall'orologio), `simulazione_id` (cascade), `indice` (0…143), `valore`,
   `eliminata`, `modificato_il`, `aggiornato_il`; indice unico `(simulazione_id, indice)` sulle non eliminate. Non
   va nella sincronizzazione del telefono.
5. Colonna **`simulazioni.padrone`** (`telefono` di default, o `orologio`). `salva_simulazione` (stessi parametri,
   nessuna versione nuova) **non cambia** una simulazione con padrone `orologio` non conclusa e restituisce la riga
   del server, come già fa quando vince il server.
6. Trigger: quando `atleti.utente_id` cambia o l'atleta non è più attivo, si cancellano i suoi `orologi`.
7. `npm run tipi:db`; aggiungere `padrone` ai tipi dell'app (`sync/righe.ts`, `controllo-database.ts`) e al
   database finto dei test (`apps/web/e2e/supabase-finto.ts`) se serve.

## Test (pgTAP, uno per regola)

Codice scaduto o già usato → no; segreto sbagliato → no; orologio di un altro atleta / scollegato / atleta
revocato → no; stessa freccia due volte → una riga; freccia corretta più recente → vince, più vecchia → no;
"annulla" → freccia tolta da `simulazioni.frecce`; valore non ammesso per quel bersaglio → errore; simulazione
conclusa o presa dal telefono → rifiutata; `salva_simulazione` su padrone `orologio` → riga invariata;
`miei_orologi` non mostra quelli degli altri; anon non legge `orologi` né `frecce_orologio`. `supabase db lint`
senza avvisi.

## Finito quando

CI verde, revisione Opus fatta. Poi, con l'ok di Mattia: `npx supabase db push`, unione.
