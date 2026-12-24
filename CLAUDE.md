# App Arco — istruzioni per Claude

Web app (PWA) per il tiro con l'arco della **A.S.D. Compagnia Arcieri Eugubini** (Gubbio, codice società Fitarco 11003).
Proprietario e amministratore: Mattia (repo `mattiafili94/App_Arco`). Indirizzo: https://arcieri-eugubini.pages.dev
Lingua di lavoro: **italiano** (testi dell'app, commenti, commit). Mattia è alle prime armi: spiegare in modo
semplice e conciso.

Questo file contiene **solo le regole in vigore**. Il perché di ogni scelta, fase per fase, è in
`docs/storia-decisioni.md` (leggerlo solo per il dettaglio di una fase: cercare il nome della funzione o della
tabella). Piani di lavoro e idee future: `docs/piani/`. Messa in funzione del server: `supabase/README.md`.

## Come lavorare

- Prima di modifiche grandi un piano breve, poi **l'ok di Mattia**. Niente codice senza il suo via.
- Commit piccoli, messaggi in italiano; una PR per passo. Prima di ogni commit `npm run check`.
- Ogni funzione nuova arriva con i suoi test **nella stessa PR**; ogni bug riceve **prima** il test che lo riproduce.
- Mai segreti o dati personali nella repo (matricole, nomi veri, risultati). **La repo su GitHub oggi è pubblica**
  (decisione da prendere con Mattia): a maggior ragione, niente dati veri.
- Ordine per le modifiche al server: CI verde → `npx supabase db push` → unione dell'app. Unioni, `db push` e
  pubblicazione delle funzioni o del Worker solo con il permesso di Mattia nella sessione. Eccezione: per le schede
  di `docs/piani/orologio/` e `docs/piani/dicembre/` la **sessione di regia** ha il suo permesso permanente (regole
  nel README di quelle cartelle); le sessioni di lavoro non uniscono mai.
- **Ottimizzare sì, ma mai dati che si aggiornano più lentamente in app** (Mattia, 29/11/2026).

## Obiettivo e principi

App privata per i 10-12 atleti attivi: calendario gare dell'Umbria con avviso dei nuovi inviti; risultati, storico,
record e classifica nazionale presi in automatico dal sito pubblico Fitarco; area allenamento privata con segnapunti.
- **Automatizzare tutto**: Mattia vuole scrivere il meno possibile.
- **Tutta l'app funziona offline**: copia dei dati sul telefono (Dexie), sincronizzazione quando c'è rete.
- **Niente AI sul server**: le letture Fitarco (HTML e PDF) si fanno con codice normale.
- Utenti: amministratore (Mattia) e atleta; in più i ruoli **allenatore** e **tecnico regionale** (colonne di `atleti`).

## Architettura

```
apps/web/            React + TypeScript + Vite, PWA (vite-plugin-pwa), Dexie, react-router
packages/shared/     logica pura (punteggi, prove, record, gare, sondaggi, segnapunti…) + riesporta i lettori Fitarco
packages/tokens/     token del design system → apps/web/src/styles/tokens.css (generato: non riformattarlo)
supabase/            migrazioni, funzioni Deno (aggiorna-fitarco, aggiorna-classifica, aggiorna-atleta, crea-accesso), test pgTAP
workers/controllo/   Worker Cloudflare con cron: fa partire i giri del server
apps/garmin/         app Connect IQ (Monkey C) per gli orologi Garmin: regole in apps/garmin/CLAUDE.md, niente CI
```
- **Pubblicazione**: Cloudflare Pages (`arcieri-eugubini`): ogni unione in `main` va in produzione, ogni PR ha
  un'anteprima. Build `npm run build`, output `apps/web/dist`, `NODE_VERSION=24`. Variabili `VITE_SUPABASE_URL`,
  `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_VAPID_PUBLIC_KEY`.
- **Server**: Supabase `flsdchsfdqurwjzpfmtr` (Francoforte, piano gratuito). I membri leggono, scrive il server; i
  telefoni scrivono solo con funzioni del database (`salva_allenamento_giorno`, `salva_simulazione`,
  `rispondi_sondaggio`, …) che fanno vincere la modifica più recente (`modificato_il`).
- **Accesso**: link personale `/accesso#m=<matricola>&c=<codice>` creato dall'amministratore (funzione
  `crea-accesso`): utente tecnico `matricola-<n>@accesso.arcieri-eugubini.pages.dev`. Sul telefono restano
  `arco.sessione` e `arco.profilo`.
- **Sincronizzazione** (`apps/web/src/sync/`): solo righe cambiate (`aggiornato_il`, margine 2 minuti), eliminazioni
  dal registro `eliminazioni`, primo giro = tutto, fermo da più di 45 giorni = da capo. Un giro = **una richiesta**
  (funzione del database `cambiamenti`, `security invoker`): tutte le tabelle ed eliminazioni, pagine per chiave
  `(aggiornato_il, chiave…)`, mai per posizione; una tabella nuova va anche lì. Tabelle in `sync/tabelle.ts`
  (con `privata: true` quelle che vedono solo l'atleta e i suoi allenatori: storico e pulizia in `allineaSeguiti`);
  quelle scrivibili dal telefono in `SCRIVIBILI` (`sync/motore.ts`, campo `da_inviare`). Parte all'apertura, al
  ritorno della rete o in primo piano, ogni 5 minuti e dopo una modifica (`modificato()`).
- **Motore delle letture** (`supabase/functions/_shared/aggiornamento/`): `pianifica.ts` decide cosa leggere,
  `motore.ts` esegue un giro (al massimo 6 letture, 1 pesante: PDF, calendario o ranking), `sentinella.ts` blocca i
  dati anomali (`ErroreFormatoFitarco`), `notifiche.ts` manda gli avvisi push (Web Push, chiavi VAPID); `avvisi-sistema.ts` avvisa gli amministratori
  se Fitarco blocca, se una lettura è anomala o fallisce 3 volte (coda `avvisi_sistema`, un avviso per problema ogni 7 giorni).
- **Controllo automatico** (Worker, cron `* 5-22 * * *` UTC, ora italiana nel codice): giro completo ogni 15 minuti
  dalle 7:00 alle 22:45, **il lunedì ogni 5**; negli altri minuti solo `{"azione":"notifiche"}` (nessuna richiesta a
  Fitarco), e solo se `avvisi_pronti()` nel database dice che c'è un avviso pronto (segreto `CHIAVE_PUBBLICA`).
  Pubblicazione dalla cartella del Worker: `npx wrangler@4.152.0 deploy`.

## Fitarco: regole

- Si leggono solo **dati pubblici**, poco e di rado. **Mai travestirsi da browser** né cambiare User-Agent (con un
  User-Agent personalizzato il sito risponde "Service unavailable": non provarne altri). Mattia ha deciso di **non
  scrivere a Fitarco**.
- Il server usa il `fetch` standard di Deno: una richiesta alla volta, 2 s di pausa, nessun nuovo tentativo
  automatico. Se Fitarco non risponde (403/503) **tutte** le letture si fermano per 6 ore (`PAUSA_DOPO_BLOCCO_MS`).
  **Mai lanciare giri a raffica** (dopo ~100 richieste in mezz'ora il sito ha bloccato).
- Le GitHub Actions non leggono mai Fitarco. Nei test Fitarco e Supabase sono sempre finti.
- Riferimento tecnico delle richieste (POST `call`/`render`/`params`, PDF `fitarco-italia.org/upload_<anno>/…`):
  sezione "Riferimento tecnico Fitarco" di `docs/storia-decisioni.md`.
- Quanti dati: classifiche complete solo per anno in corso e anno scorso (`ANNI_CLASSIFICHE_COMPLETE`); per le gare
  più vecchie solo le righe degli Eugubini; calendario dell'anno in corso, e il prossimo **da dicembre** (ogni
  settimana) **anche se provvisorio**, con le gare dal codice temporaneo `tmp…`: quando una riceve il codice vero
  la temporanea si toglie; l'app scrive "(provvisorio)" finché ce n'è una (`nomeCalendario`; Mattia, 7/12/2026). Gli Eugubini nei PDF si riconoscono per cognome + nome + società (`CODICI_NOSTRI`).
- La classifica nazionale si cerca **solo nel nostro database** (`classifiche_ranking`); Fitarco si chiama il lunedì
  dalle 10 e con il pulsante "Aggiorna" (stessa classifica al massimo ogni 6 ore, 10 letture all'ora per tutti).

## Regole di record e segnapunti (in breve)

- Le gare composte si dividono in **prove** (25+18 → 25 m + 18 m; doppio 70 m → due 70 m; il 24+24 non si divide);
  record per prova, **divisione** (un arciere può cambiare arco, anche nella stessa gara) e distanza vera
  (`distanzaOutdoor`). I provvisori contano con la scritta; i DNF no.
- Segnapunti: indoor 3 frecce × 20 volée per prova (singolo o trispot, niente X, conteggi 10 e 9); outdoor 6 × 12
  (122 cm o 80 cm, X = 10, conteggi 10+X e X); campagna 12+12 / 24+24 (6…1, conteggi 6 e 5) e 3D (11, 10, 8, 5),
  3 frecce a piazzola, solo tastierino, niente timer. Costanti in `packages/shared/src/segnapunti.ts`.

## Trappole note (non ripeterle)

- `supabase/config.toml`: `[auth.email] enable_signup` deve restare `true` (con `false` nessuno entra); le
  iscrizioni libere le vieta `[auth] enable_signup = false`. Lo controlla `supabase/config.test.ts`.
- Non lanciare `prettier --write` su tutta `apps/web/src`: riformatta `tokens.css`, che è generato.
- Ogni funzione Deno che usa i lettori dichiara nel suo `deno.json` le stesse versioni npm della repo
  (`node-html-parser`, `unpdf`). pdf.js consuma il file: `estraiRighe` gli passa una copia.
- Il database finto dei test del motore (`packages/shared/src/aggiornamento/archivio-finto.ts`) imita i vincoli di
  quello vero: un vincolo nuovo va aggiunto anche lì. Nei test nel browser Supabase è finto
  (`apps/web/e2e/supabase-finto.ts`), mai il progetto vero.
- Aggiornamento parziale di una gara: `update` (`aggiornaGara`), non "inserisci o aggiorna".
- CI `supabase db lint --fail-on warning`: una funzione con conversioni di date è `stable`, non `immutable`.
- Le funzioni del database cambiate tengono la **versione vecchia** (con meno parametri) per le app non aggiornate.
- Ogni tabella nuova del telefono = nuova versione Dexie in `sync/db.ts` (con il suo tipo); all'uscita la copia si
  svuota.
- Dopo ogni migrazione: `npm run tipi:db` (rigenera `packages/shared/src/database.ts`; la CI controlla che sia
  aggiornato). I tipi dell'app sono confrontati con le colonne vere in `controllo-database.ts` e `sync/righe.ts`:
  una colonna rinominata ferma `npm run check`.
- Test nel browser: date delle gare relative a oggi; pagine lunghe con viewport alto (la barra dei tab coprirebbe un
  pezzo e axe lo segnala).
- Categorie nuove nei PDF fermano la lettura: aggiungerle a `DIVISIONI_PDF` dopo aver visto il PDF.

## Test e comandi

| Livello | Strumento | Soglia |
|---|---|---|
| Logica (`packages/shared`) | Vitest | copertura ≥ 90% |
| Lettori Fitarco | Vitest + esempi **anonimizzati** | un esempio reale per formato |
| Componenti | Vitest + Testing Library | ogni stato |
| Permessi database | pgTAP (solo su GitHub: serve Docker) | un test per regola |
| Percorsi, offline, accessibilità | Playwright + axe, schermo da telefono, 3 temi, 320 px, testo 200% | zero errori |

- `npm run check`: formattazione, lint, tipi, token, stili, test con copertura. `npm run test:e2e` (Playwright).
  Su un indirizzo pubblicato: `E2E_BASE_URL=https://arcieri-eugubini.pages.dev npm run test:e2e -w @arco/web`.
- Server: `npx supabase db push`; `npx supabase functions deploy <nome> --use-api` (per `aggiorna-fitarco` anche
  `--no-verify-jwt`); diario delle letture: `npx supabase db query --linked "select … from public.letture" -o csv`.
- GitHub: `.github/workflows/ci.yml` (check + build, Playwright, pgTAP + db lint): se è rosso la PR non si unisce.

## Design system "UI Top"

Artefatto https://claude.ai/artifact/BEUsaG1jRRShkG7r6DdHXN (dentro si chiama "UI Constitution"); token e glossario
in `design-system/`. Una schermata = un compito; temi **chiaro, scuro, alto contrasto**; solo **ruoli dei token**,
mai colori fissi (bersaglio: `target-*`); contrasto 4.5:1 (3:1 testo grande, bordi, icone); target touch 48 px
(`control-touch`); grafici con un solo asse e serie `chart-1`…`chart-5` etichettate; mai solo il colore per dare
un'informazione.

## Stato

Fatte: Base, Lettore Fitarco, tab Gare (con sondaggi e turni), Atleti, Classifica, Allenamento (segnapunti
completo), ruolo allenatore, ruolo tecnico regionale, app Garmin 1.0 (collegamento, segnapunti, contafrecce). In
corso: piano di dicembre (`docs/piani/dicembre/`: robustezza, rosata, handicap, tacche del mirino). Orologio, da fare (`docs/piani/orologio/`): 1.1 Wear OS e 1.2 conteggio
automatico. In futuro: soglia di ammissione, foto della volée.
