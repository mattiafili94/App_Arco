# PR 10b — Correggere dall'app le sessioni del contafrecce

**Obiettivo**: le sessioni del contafrecce **chiuse** sull'orologio si modificano (numero di frecce) o si eliminano
dall'app; quelle ancora aperte si vedono soltanto. Approvata da Mattia il 30/11/2026. Modello: Sonnet 5.5 alto.
Tocca server, app web e Garmin: **si unisce solo dopo il "funziona" di Mattia** (prova nel simulatore).

## Da leggere

`apps/garmin/CLAUDE.md`; `supabase/migrations/20261129180000_sessioni_frecce.sql` (tabella e
`orologio_invia_sessioni`); `supabase/tests/database/sessioni_frecce.test.sql`; `apps/garmin/source/Contatore.mc`;
nell'app `apps/web/src/allenamento/dati.ts`, `packages/shared/src/allenamento.ts`, `apps/web/src/sync/db.ts`,
`sync/tabelle.ts`, `sync/motore.ts` (`SCRIVIBILI`) e la pagina che mostra "+ N dall'orologio".

## Cosa fare

- **Orologio**: alla chiusura ("Chiudi sessione" e chiusura automatica al cambio di giorno) la riga mandata ha
  `"chiusa": true` (e `modificato_il` nuovo). Nessun'altra modifica; attenzione alla memoria del background.
- **Server** (migrazione nuova):
  - colonne `chiusa boolean not null default false` e `padrone text not null default 'orologio'`
    (`'orologio'|'telefono'`);
  - `orologio_invia_sessioni` salva `chiusa` (una volta vera resta vera) e **ignora** le righe con
    `padrone = 'telefono'` (le conta tra le accettate, così l'orologio non le rimanda); tenere la versione vecchia
    se cambia la firma (regola di `CLAUDE.md`);
  - funzione nuova per il telefono (es. `correggi_sessione_frecce(p_id, p_frecce, p_eliminata, p_modificato_il)`):
    solo sessioni del proprio atleta, solo se `chiusa` **o** `giorno < current_date`; mette `padrone = 'telefono'`;
    vince `modificato_il` più recente; frecce 0–2000;
  - `cambiamenti_dati` invariata salvo le colonne nuove se servono; `npm run tipi:db`; vincoli nuovi anche in
    `archivio-finto.ts` se toccati; test pgTAP (solo le proprie, non le aperte di oggi, invio dell'orologio ignorato
    dopo la correzione, permessi di allenatore/altro atleta).
- **App**: toccando "+ N dall'orologio" si apre l'elenco delle sessioni del giorno: in alto il totale
  ("Dall'orologio oggi: 95 frecce"), poi una riga per sessione (ora, arco, frecce). Chiuse: "Modifica" (numero) ed
  "Elimina" (con conferma). Aperte: "In corso sull'orologio", solo lettura. Le sessioni restano **separate** (non si
  fondono). Scrittura offline come le altre tabelle scrivibili (`da_inviare`, Dexie nuova versione se cambia lo
  schema). Design system: token, 48 px, tre temi, niente solo colore.

## Test

Unitari (somma, chi si può modificare), componenti (ogni stato), pgTAP, Playwright con axe (elenco e modifica),
test Garmin (`chiusa` nella riga chiusa). Prova di Mattia nel simulatore: due sessioni, chiuderne una, nell'app
modificarla ed eliminare l'altra quando chiusa.

## Finito quando

Le sessioni chiuse si correggono dall'app, quelle aperte no, e l'orologio non sovrascrive una correzione. Alla fine:
cancellare questa scheda, riga "10b" "fatta" nel README, sezione breve in fondo a `docs/storia-decisioni.md`.
