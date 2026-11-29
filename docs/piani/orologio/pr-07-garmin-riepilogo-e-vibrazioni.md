# PR 7 — Garmin: riepiloghi, vibrazioni e rifiniture

**Obiettivo**: l'orologio si usa senza guardarlo troppo e dice chiaramente a che punto sei. Modello: Sonnet 5.5
alto. Dipende dalla PR 6.

## Da leggere

`apps/garmin/CLAUDE.md`; le schermate fatte nella PR 6.

## Cosa fare

- **Fine volée/piazzola**: vibrazione breve + punteggio della volée e totale per 2-3 secondi, poi la volée dopo.
- **Fine simulazione**: "Fine" con conferma → simulazione conclusa (padrone al telefono); riepilogo con totale e
  conteggi del formato (10 e 9, 10+X e X, 6 e 5, 11 e 10), anche per prova nelle gare composte.
- **Stato della coda**: piccola icona "da inviare (12)"; nessun avviso se tutto è partito.
- Riprendere una simulazione lasciata a metà (app chiusa o batteria): all'avvio "Continua la simulazione?".
- Leggibilità: testo grande, contrasto pieno (schermo in bianco e nero), niente informazioni date solo con icone.

## Test

Test unitari dei conteggi finali per ogni formato (stessi risultati della web app: usare gli stessi esempi di
`packages/shared/src/segnapunti.test.ts` dove possibile). Prova vera di Mattia in allenamento.

## Finito quando

Mattia ha usato l'orologio per una sessione vera e i totali coincidono con quelli dell'app. Unione con il suo ok.
