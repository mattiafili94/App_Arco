# PR 5 — Pulizia del codice

**Obiettivo**: codice più ordinato e uniforme, stesso comportamento. Parte dopo l'unione delle PR 1–4 (tocca file
di tutte). Modello: Sonnet, impegno medio. Se diventa grande, dividerla in 2–3 PR (es. app / server / stili).
Nessun cambiamento visibile per gli atleti: i test esistenti sono la rete di sicurezza.

## Da fare

1. **Dividere `Tiro`** in `apps/web/src/pagine/SimulazionePagina.tsx` (un componente di ~365 righe): volée in corso,
   scelta tastierino/bersaglio, elenco delle volée, riepilogo (con confronto), "Dove sono arrivate le frecce". File
   nuovi accanto (es. `apps/web/src/allenamento/simulazione/`).
2. **Una funzione unica "rete + chiamata + messaggio"** in `apps/web/src/accesso/servizioSupabase.ts`: le 6 azioni
   (apri/chiudi sondaggio, modifica turni, segui atleta, allenatore, tecnico regionale) ripetono "senza rete →
   'Serve la rete…'; errore → 'Non riuscito…'". Stessi messaggi di oggi.
3. **Hook `useAzione`** per "occupato / errore / doppio tocco" (oggi ripetuto in `SezioneSondaggio.tsx`,
   `Amministrazione.tsx`, `NuovaSimulazione.tsx`, `Accedi.tsx`, `classifica/dati.ts`, `notifiche/useNotifiche.ts`):
   usarlo dove il comportamento è davvero lo stesso, con i suoi test.
4. **Tabelle del telefono con i tipi**: generare i tipi del database (`npx supabase gen types typescript --linked`,
   file in `packages/shared`, con un controllo in `npm run check` o in CI che non siano vecchi) e dare a `ArcoDb`
   (`apps/web/src/sync/db.ts`) tabelle tipizzate, togliendo i 37 `as unknown as` della lettura dei dati
   (`*/dati.ts`, `gare/sondaggio.ts`…).
5. **Una sola funzione "giorno e ora in Italia"**: oggi 4 copie (`dataItaliana` in
   `_shared/aggiornamento/classifica.ts`, `giornoItaliano` in `motore.ts`, due in `workers/controllo/src/controllo.ts`).
   Una in `supabase/functions/_shared/date.ts` (esiste già), usata da tutti; il Worker può importarla se la build lo
   permette, altrimenti una copia sola con un test che la confronta.
6. **Impaginazione comune**: "colonna + spazio" (`display: flex; flex-direction: column; gap: …`) è scritto ~45 volte
   in 29 file `.module.css`. Un componente (es. `Pila` in `componenti/`, con `gap` dai token) o una classe comune;
   sostituire solo dove è identico. Rispettare `npm run check:design`.
7. **Pezzi usati solo dai test**: `giornoVuoto` (`allenamento.ts`) e `posizioneValida` (`bersaglio.ts`) non più
   esportati se non servono fuori; `esempioRisultati` e `pdfConRighe` spostati tra gli aiuti dei test. Il **lettore
   dei tesserati** (`leggiTesserati`, `richiestaTesserati`) **resta**: servirà per "Aggiungi atleta" che compila nome
   e cognome dalla matricola (idea futura, chiedere a Mattia prima di farla).
8. **Versione minima dell'app**: un valore sul server (es. tabella di configurazione con `versione_minima`) letto
   dalla sincronizzazione; se l'app è più vecchia, si aggiorna da sola (service worker) e si ricarica. Serve a
   togliere **più avanti** (almeno 2 settimane dopo, in una PR a parte) le versioni vecchie delle funzioni del
   database tenute per le app non aggiornate (`apri_sondaggio(text)`, `rispondi_sondaggio` a 3 parametri,
   `imposta_avvisi` a 3, …: cercare "versione vecchia"/"app vecchie" nelle migrazioni).
9. Dividere `supabase/functions/_shared/aggiornamento/motore.ts` (~760 righe): tipi dell'archivio, le singole letture,
   il giro, in file separati, senza cambiare le esportazioni di `index.ts`.

## Test

Tutti quelli esistenti verdi, copertura ≥ 90% in `packages/shared`; test nuovi per `useAzione`, la funzione unica
dei servizi, la data italiana e la versione minima. `npx playwright test` verde (axe nei 3 temi).

## Finito quando

CI verde; nessun testo dell'app cambiato; righe totali in calo. Per la versione minima: `db push` con l'ok di Mattia.
