# Scheda B — avvisi del server all'amministratore

Modello: Sonnet 5.5, sforzo alto. Server (migrazione + funzione) e app. Una PR.

## Cosa vuole Mattia

Una notifica sul telefono dell'amministratore quando il server ha un problema, invece di scoprirlo guardando il
diario `letture`:
- **Fitarco blocca** (risposta 403/503: tutte le letture si fermano per 6 ore, `PAUSA_DOPO_BLOCCO_MS`, diario con
  prefisso `PREFISSO_BLOCCO` in `supabase/functions/_shared/aggiornamento/archivio.ts`): "Fitarco ha bloccato le
  letture alle 12:30: riprendono alle 18:30."
- **Anomalia della sentinella** (esito `anomalia` nel diario: dati strani non salvati, Eugubini non trovati nel PDF,
  calendario dimezzato…): "Dati strani nella lettura <tipo> <chiave>: <messaggio breve>. Non salvati."
- **Errore ripetuto** di una stessa lettura (es. 3 tentativi falliti di fila, `coda_letture.tentativi`).
- Al massimo **un avviso per blocco** e uno per lettura anomala (niente raffiche); di notte niente (come gli altri).

## Come (da verificare leggendo il codice, non ricercare altro)

- Leggere: `_shared/aggiornamento/notifiche.ts` (avvisi esistenti: inviti, sondaggi, programma; ripetizioni,
  telefoni scaduti), `giro.ts` (dove si scrive il diario e si decide la pausa), la migrazione degli avvisi del
  programma `20261119120000_avvisi_programma.sql` come modello, `avvisi_pronti()` (`20261129140000`: va estesa,
  altrimenti il Worker non chiama la funzione per il nuovo avviso), `apps/web/src/notifiche/servizio.ts` (`Avvisi`,
  `imposta_avvisi`).
- Coda `avvisi_sistema` (solo server) riempita dal giro; invio in `notifiche.ts` ai telefoni degli
  **amministratori** con la nuova colonna `iscrizioni_push.sistema` (di base accesa per gli amministratori).
  `imposta_avvisi` con un parametro in più (tenere la versione vecchia, regola di `CLAUDE.md`).
- App: Impostazioni → Notifiche, interruttore **"Avvisi del server"** solo per l'amministratore. Il tocco apre
  Impostazioni (non serve una pagina nuova).
- Dopo la migrazione: `npm run tipi:db` (se manca la password lo fa la regia).

## Test

Vitest (Fitarco e database finti, `packages/shared/src/aggiornamento/`): blocco → un avviso; secondo giro in pausa
→ nessun altro; anomalia → un avviso; stessa anomalia due volte → uno; di notte no. pgTAP: un atleta non vede né
scrive `avvisi_sistema`; `avvisi_pronti()` vero con un avviso di sistema in coda. App: interruttore solo per
l'amministratore. Dopo l'unione la regia pubblica `aggiorna-fitarco` (`--use-api --no-verify-jwt`).
