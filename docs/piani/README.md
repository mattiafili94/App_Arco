# Piani di lavoro

Ottimizzazioni approvate da Mattia il 29/11/2026. Regola: **ottimizzare sì, ma mai dati che si aggiornano più
lentamente in app**. Una PR per scheda, ognuna in una sessione nuova.

| PR | Scheda | Modello consigliato | Dipende da |
|---|---|---|---|
| 1 | [pr-1-sincronizzazione-correzioni.md](pr-1-sincronizzazione-correzioni.md) | Sonnet, impegno alto | — |
| 2 | [pr-2-sincronizzazione-una-richiesta.md](pr-2-sincronizzazione-una-richiesta.md) | Opus, impegno alto | PR 1 unita |
| 3 | [pr-3-pdf-solo-se-cambiato.md](pr-3-pdf-solo-se-cambiato.md) | Sonnet, impegno medio | — |
| 4 | [pr-4-notifiche-a-evento.md](pr-4-notifiche-a-evento.md) | Opus (scelta) + Sonnet, impegno medio | — |
| 5 | [pr-5-pulizia.md](pr-5-pulizia.md) | Sonnet, impegno medio | PR 1–4 unite |

Le PR 1, 3 e 4 toccano file diversi e possono andare in parallelo. La 2 parte dopo la 1 (stessi file della
sincronizzazione), la 5 per ultima (tocca un po' tutto).

Regole comuni a tutte le schede:
- leggere `CLAUDE.md`; per il dettaglio di una fase `docs/storia-decisioni.md` (cercare, non leggerlo tutto);
- prima il test che riproduce il problema o descrive il comportamento nuovo, poi il codice;
- `npm run check` prima di ogni commit; per le parti dell'interfaccia anche `npx playwright test` da `apps/web`;
- a fine lavoro: PR verso `main` con descrizione in italiano semplice, aspettare la CI verde;
- **unione, `db push` e pubblicazione di funzioni o Worker solo con l'ok di Mattia** (chiederlo in sessione);
- aggiornare `CLAUDE.md` solo se cambia una regola in vigore (la storia va in `docs/storia-decisioni.md`, in fondo).

Altri piani:
- [dicembre/README.md](dicembre/README.md): **piano di dicembre 2026** (robustezza, rosata, handicap, tacche del
  mirino), approvato il 7/12/2026, una scheda per sessione, con regia.
- [ottimizzazioni-rimandate.md](ottimizzazioni-rimandate.md): proposte messe da parte (rallenterebbero i dati).
- [orologio/README.md](orologio/README.md): **app per l'orologio** (Garmin, poi Wear OS), approvata il 29/11/2026,
  una scheda per PR.
- [futuro-smartwatch.md](futuro-smartwatch.md): idee cambiate sull'orologio, foto della volée, app Android.
