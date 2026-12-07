# Scheda E — handicap e formati di gara come dati

Modello: **Opus 5.5, sforzo alto** per la parte 1 (formule e modello dei formati); la parte 2 (schermate) può
andare in una sessione Sonnet 5.5 alto. Parte dopo l'unione della D (stessi file del segnapunti). Due PR.

## Perché

Un numero solo per il livello dell'atleta, confrontabile tra 18 m, 25 m, 70 m, simulazioni e gare: oggi 540 al
18 m e 610 al 70 m non si confrontano.

## Parte 1 — formule e formati (Opus) — fatta (PR in revisione)

Per la parte 2: `roundDelleProve({ formato, distanza, bersaglio, compound })` dà un round per prova (`null` per
campagna e 3D), `roundDellaProva({ bersaglio, distanza, frecce, compound })` per le gare (anche outdoor a 40 e
30 m), poi `handicapDaPunteggio(punteggio, round)` (intero, `null` se non c'è). Tutto in `packages/shared/src/
handicap.ts`. Campagna: **no** (motivi in `formati.ts` e `docs/storia-decisioni.md`).

- **Handicap Archery GB (2023)**: le formule sono nella libreria `archeryutils` (licenza MIT,
  https://github.com/jatkinson1000/archeryutils; citarla nel codice e in `docs/storia-decisioni.md`). Portarle in
  TypeScript in `packages/shared/src/handicap.ts`: punteggio atteso dato l'handicap, distanza e bersaglio; handicap
  dato il punteggio (inverso, arrotondato come fa Archery GB). **Verifica obbligatoria**: test con valori delle
  tabelle ufficiali o di `archeryutils` (calcolati una volta e scritti nei test), per ogni formato che usiamo.
- Formati coperti: indoor 18 m e 25 m (singolo, trispot, compound con 10 interno), outdoor 70/60/50/40/30 m
  (122 cm e 80 cm ridotto, X). **Campagna**: solo se `archeryutils` ha i round World Archery field con formule
  affidabili, altrimenti no (scriverlo). **3D**: no.
- **Formati come dati**: oggi le regole sono costanti sparse in `packages/shared/src/segnapunti.ts` (`PROVA_*`).
  Un modello unico (formato → prove → distanza, bersaglio, frecce per volée, numero di volée, valori, conteggi)
  da cui derivano segnapunti, handicap e il JSON per l'orologio (`npm run formati:orologio:check`: non deve
  cambiare l'output, o va rigenerato e controllato). Nessun cambiamento visibile.

## Parte 2 — dove si vede (Sonnet)

- Andamento: una serie **"Handicap"** con tutte le prove insieme (un solo asse; più basso = meglio, scriverlo).
- Scheda atleta: **miglior handicap** della stagione e della carriera; nelle gare il valore accanto al punteggio.
- Confronto simulazione/gare (`packages/shared/src/confronto.ts`): l'handicap accanto alla media per freccia.
- Classifica interna della compagnia: **no** per ora (da chiedere a Mattia in futuro).

## Test

Handicap: valori delle tabelle per ogni formato, inverso coerente con il diretto, casi limite (punteggio massimo,
zero). Formati: tutti i test del segnapunti e del JSON dell'orologio restano verdi senza cambiarli. Schermate:
componenti e Playwright.
