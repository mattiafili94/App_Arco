# PR 4 — Regole dei formati in un file per gli orologi

**Obiettivo**: le regole del segnapunti (formati, bersagli, valori ammessi, frecce per volée, volée o piazzole,
conteggi finali, timer sì/no) in un file JSON **generato** dalle costanti di `packages/shared/src/segnapunti.ts`,
così Garmin e Wear OS usano le stesse regole della web app. Modello: Sonnet 5.5 medio. Indipendente dalla PR 1.

## Da leggere

`CLAUDE.md`; `packages/shared/src/segnapunti.ts`; come funziona `tokens:check` in `package.json` (stesso schema:
generare e controllare che il file sia aggiornato).

## Cosa fare

- Script `npm run formati:orologio` che scrive `packages/shared/generati/formati-orologio.json`: per ogni formato
  etichetta italiana breve (va su uno schermo da 176 px), bersagli possibili, distanze, valori ammessi in ordine dal
  più alto, frecce per volée/piazzola, numero di volée per prova, punti di ogni valore, cosa si conta in fondo
  (10 e 9, 10+X e X, 6 e 5, 11 e 10), timer sì/no.
- `formati:orologio:check` dentro `npm run check`: se il file non è aggiornato, il controllo si ferma.
- Niente logica nuova: lo script usa solo le funzioni e costanti che ci sono già.

## Test

Vitest: il JSON generato contiene tutti i `FORMATI`, i valori coincidono con `valoriAmmessi`, i totali di frecce
con `frecceTotaliSimulazione`.

## Finito quando

CI verde. Unione con l'ok di Mattia.
