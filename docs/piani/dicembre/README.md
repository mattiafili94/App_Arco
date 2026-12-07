# Piano di dicembre 2026 — robustezza, rosata, handicap, tacche del mirino

Approvato da Mattia il 7/12/2026. Una sessione nuova per ogni scheda, col modello della tabella. Regole comuni:
`docs/piani/README.md` (test prima del codice, `npm run check`, niente dati veri nella repo). Regola di Mattia:
**mai dati che si aggiornano più lentamente in app**.

## Le schede

| Scheda | Cosa | Modello e sforzo | Dipende da |
|---|---|---|---|
| [A](a-errori-versione.md) | 1a pagina d'errore e dati offline al sicuro; 1e versione che cresce da sola e versione minima | Sonnet 5.5 medio | — |
| [B](b-avvisi-server.md) | 1b avvisi del server all'amministratore (blocchi Fitarco, anomalie) | Sonnet 5.5 alto | — |
| [C](c-backup.md) | 1c backup settimanale cifrato del database | Sonnet 5.5 medio | Mattia: spazio R2 e segreti |
| [D](d-rosata.md) | 2a analisi della rosata | Sonnet 5.5 alto | — |
| [E](e-handicap.md) | 2b handicap e formati di gara come dati | **Opus 5.5 alto** (formule), poi Sonnet 5.5 alto (schermate) | D unita (file del segnapunti) |
| [F](f-tacche-mirino.md) | 2c tacche del mirino | Sonnet 5.5 alto | — |
| A2 | 1e seconda parte: togliere le versioni vecchie delle funzioni del database | Sonnet 5.5 medio | A unita **e 2 settimane** dopo la versione minima alzata |

Si possono fare insieme: A, B, C, D, F (file diversi). La E parte dopo la D. Conflitti attesi solo su
`packages/shared/src/database.ts` (B ed F hanno migrazioni: si risolve rigenerando con `npm run tipi:db`), sulla
versione Dexie (solo F la cambia) e sui markdown del piano (si risolvono con un merge di `main`).

## Regia e sessioni di lavoro (come per l'orologio)

- **Una sessione di regia** (Opus 5.5, sforzo alto) apre le sessioni di lavoro, rivede le PR e unisce. Mattia segue
  tutto dalla regia. **Le sessioni nuove non si possono aprire da un messaggio via Remote Control**: in quel caso
  la regia chiede a Mattia di scrivere dall'app sul PC.
- **Permesso di Mattia alla regia, solo per le schede di questo piano** (da confermare da Mattia nella regia):
  1. aprire le sessioni di lavoro senza chiedere, appena le schede da cui dipendono sono unite;
  2. rivedere ogni PR quando la CI è verde (`/code-review` livello medio; alto per B, F ed E perché toccano
     permessi, sincronizzazione o formule);
  3. se la revisione non trova problemi: `npx supabase db push` (prima dell'unione), unione in `main`,
     pubblicazione delle funzioni Deno se la PR le cambia (B);
  4. dopo l'unione: archiviare la sessione, cancellare branch e worktree, pulizia dei markdown (sotto).
- Le **sessioni di lavoro** non uniscono, non fanno `db push` e non pubblicano: aprono la PR, aspettano la CI verde,
  rispondono alla revisione. Una decisione non scritta nella scheda la chiedono alla regia.
- Restano **sempre a Mattia**: creare lo spazio R2 e scrivere password e chiavi (scheda C), le prove sul telefono
  vero, ogni cosa fuori da queste schede.

## Markdown e token

- **Scheda unita = scheda cancellata**; nella tabella la riga diventa "fatta". Il perché delle scelte in fondo a
  `docs/storia-decisioni.md`, al massimo 10 righe per scheda. `CLAUDE.md` cambia solo per una regola nuova.
- Primo messaggio di ogni sessione di lavoro: "Leggi `CLAUDE.md` e `docs/piani/dicembre/<scheda>.md` ed esegui la
  scheda". Ogni scheda dice quali file leggere: niente giri larghi nella repo.
- Test mirati durante il lavoro (un solo file), `npm run check` e Playwright completi solo prima del commit.
  Output lunghi filtrati (`| tail`). Se un problema non si risolve al secondo tentativo, lo guarda la regia.
- Sessione finita = PR aperta: la scheda dopo va in una sessione nuova.
- Plugin e connettori: **non servono** (`gh`, `supabase` e `wrangler` bastano).
