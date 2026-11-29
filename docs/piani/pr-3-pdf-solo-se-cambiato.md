# PR 3 — PDF dei risultati scaricato solo se è cambiato

**Obiettivo**: stessa frequenza di controllo di oggi, ma meno dati scaricati da Fitarco. Modello: Sonnet, impegno
medio. Nessun cambiamento per l'app.

## Oggi

- `supabase/functions/_shared/aggiornamento/motore.ts` → `risultati()`: scarica sempre il PDF intero
  (`ctx.fonte.scarica`), poi confronta l'impronta SHA-256 con `gare.impronta_risultati`: se uguale (e lo stato
  provvisorio non cambia) esito `invariato`. Nelle ultime 3 settimane 16 PDF su 47 erano invariati. I risultati
  provvisori si ricontrollano ogni 3 giorni fino a 60 giorni dopo la gara (`pianifica.ts`).
- `_shared/fitarco/client.ts`: `scarica(url)` fa un `fetch` semplice; `leggi()` ha una cache in memoria di 10 minuti
  (`CACHE_PREDEFINITA_MS`).

## Passo 0: verificare (una sola richiesta, prima di scrivere codice)

Con **una** richiesta normale (curl standard, nessun User-Agent cambiato: regole Fitarco in `CLAUDE.md`) a un PDF
già noto (link in `gare.url_risultati` di una gara salvata), guardare se la risposta ha `ETag` e/o `Last-Modified`.
- Se **non** ci sono: fermarsi, scriverlo nella PR come esito e non cambiare il codice dei PDF (resta solo il punto
  sulla cache, sotto).
- Se ci sono: procedere.

## Da fare

1. `scarica(url, condizioni?)`: se si conoscono `etag`/`ultimaModifica` del file salvato, mandare `If-None-Match` /
   `If-Modified-Since` (intestazioni di cache standard, **non** intestazioni "da browser"). Risposta 304 → esito
   `{ ok: true, invariato: true }` senza dati; 200 → dati + nuovi `etag`/`ultimaModifica`.
2. Migrazione: colonne per `etag` e `Last-Modified` del PDF in `gare` (o accanto a `impronta_risultati`), scritte da
   `salvaClassifica` e quando il PDF risulta invariato. Aggiornare anche `archivio-finto.ts` (vincoli uguali) e
   l'archivio vero (`aggiorna-fitarco/archivio.ts`).
3. In `risultati()`: con 304, se lo stato provvisorio non cambia → `invariato` (come oggi); se la gara è diventata
   definitiva → aggiornare solo il segno `provvisoria` della classifica già salvata, senza riscaricare. Se la
   classifica non c'è (anomalia precedente) scaricare senza condizioni.
4. **Cache di `leggi()`**: verificare se in un giro (al massimo 6 letture, una chiamata della funzione) la stessa
   richiesta può ripetersi. Ogni giro crea un client nuovo? (vedi `aggiorna-fitarco/index.ts`). Se la cache non può
   mai servire, toglierla con i suoi test; se serve, lasciarla e scriverlo nella PR.

## Test

`packages/shared/src/fitarco/` e `packages/shared/src/aggiornamento/` (Fitarco finto): 304 → nessun dato e nessun
salvataggio; 200 con ETag nuovo → salvataggio con le nuove condizioni; diventata definitiva con 304 → solo il segno
provvisorio; classifica mancante → scarico completo; il conteggio `richiesteFatte` resta corretto.

## Finito quando

CI verde. Poi, con l'ok di Mattia: `db push`, `npx supabase functions deploy aggiorna-fitarco --use-api
--no-verify-jwt` (e `aggiorna-classifica`/`aggiorna-atleta` se usano il client cambiato), unione. Controllare nel
diario `letture` che il primo PDF dopo la pubblicazione si legga senza errori.
