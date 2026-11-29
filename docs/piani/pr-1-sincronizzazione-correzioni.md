# PR 1 — Sincronizzazione: meno giri inutili

**Obiettivo**: meno richieste al nostro server (Supabase) dal telefono, senza che i dati arrivino più tardi.
Nessuna richiesta a Fitarco è coinvolta. Modello: Sonnet, impegno alto.

## Oggi

- `apps/web/src/sync/Sincronizzazione.tsx`: `aggiorna()` fa un giro completo (`sincronizza` in `sync/motore.ts`:
  invio delle modifiche + 1 richiesta per le eliminazioni + 1 per ognuna delle 10 tabelle = 11 richieste).
- `modificato()` (chiamato dopo ogni modifica locale: frecce della simulazione e giorno di allenamento tramite
  `allenamento/invioDifferito.ts` dopo 1,5 s, risposta al sondaggio, copia programmi, "Atleti che segui") fa partire
  **un giro completo**. Una simulazione da 60 frecce ≈ 20 giri ≈ 240 richieste.
- `visibilitychange` e `online` fanno partire un giro **ogni volta**, senza un minimo di distanza.

## Da fare

1. **Dopo una modifica, solo l'invio.** `modificato()` manda solo le righe `da_inviare` (esportare da `motore.ts`
   una funzione che esegue solo `inviaModifiche`, con la stessa regola "una alla volta" e lo stesso controllo del
   giro in corso: se un giro è in corso, l'invio parte appena finisce). Lo scarico delle novità resta all'apertura,
   al ritorno della rete o in primo piano e ogni 5 minuti.
   - Attenzione: dopo l'invio la risposta del server sostituisce già la copia locale (lo fa `inviaModifiche`):
     chi ha modificato vede subito la riga che vale.
   - Il pulsante "Aggiorna ora" e `aggiorna()` restano il giro completo.
   - Lo stato mostrato in Impostazioni ("ultimo aggiornamento") cambia solo con un giro completo; un invio fallito
     resta segnalato come oggi (fase `errore`).
2. **Freno al rientro**: `visibilitychange` (tornare in primo piano) fa partire un giro solo se l'ultimo giro
   completo **riuscito** è di almeno **30 secondi** prima (costante esportata, es. `MINIMO_RIENTRO_MS`). Non frenare
   l'apertura, il ritorno della rete (`online`), l'intervallo di 5 minuti né "Aggiorna ora".

## Test

- `sync/sincronizzazione.test.tsx`: `modificato()` chiama solo l'invio (il remoto finto `test/remotoFinto.ts` non
  riceve richieste `cambiamenti`/`eliminazioni`); con giro in corso l'invio parte dopo; due rientri a 10 s di
  distanza fanno un solo giro, a 31 s due; `online` non è frenato.
- `sync/motore.test.ts`: la nuova funzione di solo invio (righe inviate, errore segnalato, riga modificata durante
  l'invio non sovrascritta).
- I test esistenti della sincronizzazione, dell'allenamento, del segnapunti e del sondaggio devono restare verdi;
  controllare con `npx playwright test` che i percorsi offline/sincronizzazione passino.

## Finito quando

CI verde, nessun cambiamento visibile per l'utente tranne meno attese con la rete debole. Nessuna migrazione.
