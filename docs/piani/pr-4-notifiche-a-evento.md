# PR 4 — Notifiche che partono quando c'è qualcosa da mandare

**Obiettivo**: smettere di chiamare la funzione del server ogni minuto "per vedere se c'è qualcosa", **senza che
nessun avviso arrivi più tardi di oggi** (anzi, i sondaggi possono arrivare subito). Modello: Opus per scegliere la
soluzione, poi Sonnet per scriverla (impegno medio).

## Oggi

- Worker `workers/controllo/src/controllo.ts`: dalle 7:00 alle 22:59 (ora italiana) chiama ogni minuto
  `aggiorna-fitarco`; nei minuti dei giri con `{}` (giro completo), negli altri con `{"azione":"notifiche"}` (solo
  `mandaNotifiche`: nessuna richiesta a Fitarco). Sono ~960 chiamate al giorno, quasi tutte a vuoto.
- Code degli avvisi (`_shared/aggiornamento/notifiche.ts`): `notifiche` (nuovi inviti, accodate durante i giri),
  `avvisi_sondaggio` (sondaggio aperto; risposte raccolte per gara), `avvisi_programma` (programma cambiato
  dall'allenatore: parte **10 minuti dopo l'ultima modifica**). Ripetizione per 2 giorni se la consegna fallisce,
  telefoni scaduti tolti.

## Da decidere (Opus) e poi fare

Vincoli: nessun avviso più lento di oggi (oggi: entro ~1 minuto, il programma a 10–11 minuti); ripetizioni e
pulizia dei telefoni scaduti come oggi; niente chiamate quando le code sono vuote; di notte niente invii (come oggi).
Ipotesi da valutare:
- **pg_cron + pg_net nel database** (controllare che le estensioni siano disponibili sul piano gratuito): un lavoro
  ogni minuto, in SQL, che guarda se c'è un avviso **pronto** (sondaggio da mandare, risposte, programma con 10
  minuti passati, notifica da ripetere) e solo allora chiama la funzione con `{"azione":"notifiche"}` e la chiave
  segreta (da Vault, mai scritta nella migrazione). Il Worker resta solo per i giri completi.
- in più, facoltativo: un trigger che chiama subito la funzione quando si apre un sondaggio (avviso immediato).
- alternativa senza estensioni: il Worker legge prima, con una richiesta leggerissima (funzione del database
  `avvisi_pronti()`), se c'è qualcosa, e solo allora chiama la funzione.
Scegliere la più semplice che rispetta i vincoli e scriverne il perché nella PR.

## Test

Test della logica "c'è un avviso pronto?" (pgTAP se è nel database, Vitest se è nel Worker): code vuote → nessuna
chiamata; programma con 9 minuti → no, con 10 → sì; notifica da ripetere → sì; di notte → no. I test esistenti del
Worker (`workers/controllo/`) e di `notifiche.ts` restano verdi.

## Finito quando

CI verde. Poi, con l'ok di Mattia: `db push`, pubblicazione di funzione e/o Worker (`npx wrangler@4.152.0 deploy`
dalla cartella del Worker), unione; controllare nei log (Cloudflare → Workers → Logs, o `letture`/log Supabase) che
un sondaggio di prova arrivi entro un minuto.
