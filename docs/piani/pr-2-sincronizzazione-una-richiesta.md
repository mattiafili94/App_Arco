# PR 2 — Sincronizzazione in una sola richiesta (e niente righe saltate)

**Obiettivo**: lo scarico delle novità con **una richiesta** (o poche, a pagine) invece di 11, e correggere un
errore raro che può **perdere righe per sempre**. Parte dopo l'unione della PR 1. Modello: Opus, impegno alto
(permessi del database e coerenza dei segnalibri: la PR più delicata).

## L'errore da correggere (prima il test che lo riproduce)

`apps/web/src/sync/remotoSupabase.ts` → `cambiamenti()` scarica a pagine con `range(da, da+999)` (posizione),
ordinando per `aggiornato_il` + chiave. Se durante lo scarico il server cambia o sostituisce righe (es.
`salva_classifica` sostituisce una classifica intera: righe eliminate e reinserite), le righe successive scivolano
indietro di posizione e **una viene saltata**; il cursore (`cursore:<tabella>` in `meta`) va oltre e non la
riprende più (il margine di 2 minuti non basta se lo scarico dura di più o la riga ha un `aggiornato_il` vecchio).
Succede solo con più di 1.000 righe da scaricare (primo giro, classifiche grandi). Soluzione: **paginazione per
chiave** ("dopo l'ultima riga ricevuta": confronto di riga `(aggiornato_il, chiave…) > (…)`), non per posizione.
Nota: le righe di una classifica salvata insieme hanno lo **stesso** `aggiornato_il`: serve la chiave completa.

## Da fare

- Migrazione con una funzione del database (es. `cambiamenti(p_cursori jsonb, p_limite int)`) che restituisce in una
  risposta le righe cambiate di **tutte** le tabelle di `sync/tabelle.ts` e le eliminazioni nuove, con i nuovi
  cursori (per tabella: `aggiornato_il` + chiave dell'ultima riga) e un segno "ce n'è ancora".
  - **`security invoker`**, mai `definer`: devono valere i permessi (RLS) di chi chiama. Allenamento e simulazioni
    sono privati (`allenamento_accessibile`), risposte e sondaggi per i membri. Le colonne di `atleti` sono quelle
    di `TABELLE` (mai `utente_id`).
  - Un limite complessivo di righe per risposta (es. 2.000); il telefono richiama finché "ce n'è ancora".
  - Stesso margine di 2 minuti di oggi per le transazioni lente (rileggere righe già viste non fa danni).
  - Le tabelle senza novità costano poco: indice su `aggiornato_il` (controllare che ci sia per ogni tabella; se
    manca, aggiungerlo nella migrazione).
- `sync/remoto.ts`, `remotoSupabase.ts`, `test/remotoFinto.ts` e **`apps/web/e2e/supabase-finto.ts`** (Supabase
  finto dei test nel browser) con la nuova chiamata; `sync/motore.ts` la usa al posto di `scaricaTabella` e
  `applicaEliminazioni`, mantenendo tutte le regole di oggi: prima l'invio delle modifiche, poi eliminazioni e
  righe; righe con `da_inviare` mai sovrascritte (`senzaModificheLocali`); primo giro = tutto con
  `ultimaEliminazione` segnata prima; telefono fermo da più di 45 giorni = da capo; `fermato()` rispettato.
- I segnalibri di oggi in `meta` (`cursore:<tabella>` = solo un istante) vanno convertiti: un telefono aggiornato
  usa il suo istante come punto di partenza (con il margine) senza ripartire da zero.
- Le app non ancora aggiornate continuano a usare le letture dirette delle tabelle: non togliere niente.

## Test

- Il test che riproduce le righe saltate (remoto finto che cambia righe tra una pagina e l'altra) deve fallire
  prima e passare dopo.
- pgTAP (`supabase/tests/database/`): un atleta non riceve allenamento, simulazioni o risposte private di un altro;
  l'allenatore riceve quelli di chi segue; `utente_id` non esce mai; paginazione con righe dallo stesso
  `aggiornato_il`.
- Motore: primo giro, giro normale, eliminazioni, "ce n'è ancora", conversione dei vecchi segnalibri, da capo dopo
  45 giorni, modifiche locali non sovrascritte.
- Playwright: percorsi offline e sincronizzazione verdi.

## Finito quando

CI verde (anche pgTAP e db lint), un giro senza novità = 1 richiesta. Poi, con l'ok di Mattia: `db push`, unione.
