# App per l'orologio — piano approvato

Approvato da Mattia il 29/11/2026. Una PR per scheda, **ognuna in una sessione nuova**, con il modello scritto
nella tabella. Le regole comuni sono quelle di `docs/piani/README.md` (test prima, `npm run check`, unione e
`db push` solo con l'ok di Mattia).

## Le decisioni in breve

- **Prima Garmin** (Connect IQ, linguaggio Monkey C), perché è l'orologio di Mattia: Instinct 2X, schermo in
  bianco e nero, **solo tasti, niente touch**. **Wear OS dopo** (versione 1.1), solo quando un atleta ha un
  orologio Wear OS su cui provarla. Apple Watch: un giorno, forse.
- **Il server è lo stesso per tutti gli orologi.** L'orologio parla con il database con la chiave pubblica e un suo
  **segreto** (mai l'accesso dell'atleta): può solo aggiungere frecce e sessioni del contafrecce del suo atleta.
- **Collegamento**: l'orologio crea il segreto, mostra un **codice di 6 caratteri** (valido 10 minuti), l'atleta lo
  scrive nell'app in Impostazioni → Orologio. "Scollega" lo blocca subito; la revoca del link personale scollega
  anche gli orologi.
- **Frecce singole con codice unico** (tabella `frecce_orologio`): la stessa freccia mandata due volte è una riga
  sola. Il server ricompone da solo `simulazioni.frecce`, quindi web app, statistiche, record e sincronizzazione
  restano come oggi.
- **Un solo padrone** (`simulazioni.padrone`): finché la simulazione dell'orologio non è finita, il telefono la
  vede in sola lettura ("In corso sull'orologio"); "Continua sul telefono" la prende (le frecce non ancora
  arrivate si perdono). Finita, si corregge dal telefono come oggi. Iniziare sul telefono e continuare
  sull'orologio: per ora no.
- **Contafrecce**: sessioni con codice unico e tipo d'arco (`sessioni_frecce`), sommate a parte: nell'app
  "Frecce libere: 40 + 120 dall'orologio". Così telefono e orologio non si pestano i piedi.
- **Rete**: su Garmin passa dall'app Garmin Connect del telefono (Bluetooth). Senza rete le frecce restano
  sull'orologio e partono dopo. Il Bluetooth diretto con la web app **non si fa** (Garmin non lo permette).
- **Regole dei formati**: un file JSON generato da `packages/shared/src/segnapunti.ts`, usato da tutti gli
  orologi, controllato da `npm run check`: telefono e orologio non possono divergere.
- **Pubblicazione**: Connect IQ Store (gratis, Garmin controlla l'app prima). L'app da sola non contiene dati:
  senza codice non fa niente.
- Notifiche sull'orologio: già arrivano (Garmin Connect copia quelle del telefono).
- Niente dati veri nella repo (anche per le prove dei sensori: nomi mai, solo esempi anonimi).

## Le schede

| PR | Versione | Scheda | Modello e sforzo | Dipende da |
|---|---|---|---|---|
| 1 | 1.0 | [pr-01-server-orologio.md](pr-01-server-orologio.md) | Sonnet 5.5 alto; revisione Opus prima dell'unione | — |
| 2 | 1.0 | [pr-02-web-collega-orologio.md](pr-02-web-collega-orologio.md) | Sonnet 5.5 alto | PR 1 unita |
| 3 | 1.0 | [pr-03-web-simulazione-sull-orologio.md](pr-03-web-simulazione-sull-orologio.md) | Sonnet 5.5 alto | PR 1 unita |
| 4 | 1.0 | [pr-04-formati-per-orologio.md](pr-04-formati-per-orologio.md) | Sonnet 5.5 medio | — |
| 5 | 1.0 | [pr-05-garmin-base-e-collegamento.md](pr-05-garmin-base-e-collegamento.md) | **Opus 5.5 alto** | Passo 0, PR 1 e 4 unite |
| 6 | 1.0 | [pr-06-garmin-segnapunti.md](pr-06-garmin-segnapunti.md) | Sonnet 5.5 alto | PR 5 unita |
| 7 | 1.0 | [pr-07-garmin-riepilogo-e-vibrazioni.md](pr-07-garmin-riepilogo-e-vibrazioni.md) | Sonnet 5.5 alto | PR 6 unita |
| 8 | 1.0 | [pr-08-garmin-pubblicazione.md](pr-08-garmin-pubblicazione.md) | Sonnet 5.5 medio | PR 7 unita |
| 9 | 1.0 | [pr-09-contafrecce-server-web.md](pr-09-contafrecce-server-web.md) | Sonnet 5.5 alto; revisione Opus | PR 1 unita |
| 10 | 1.0 | [pr-10-garmin-contafrecce-e-riquadro.md](pr-10-garmin-contafrecce-e-riquadro.md) | Sonnet 5.5 alto | PR 6 e 9 unite |
| — | 1.1 | [versione-1-1-wear-os.md](versione-1-1-wear-os.md) | Opus per la base, poi Sonnet | 1.0 finita, un atleta con Wear OS |
| 11–12 | 1.2 | [versione-1-2-conteggio-automatico.md](versione-1-2-conteggio-automatico.md) | **Opus 5.5 alto** | 1.0 finita |

Si possono fare insieme (file diversi): PR 1 e PR 4; dopo la PR 1, le PR 2, 3 e 9 una alla volta (toccano tutte
la web app). Il Passo 0 lo fa Mattia quando vuole, prima della PR 5.

## Passo 0 — strumenti sul PC (lo fa Mattia, con Claude che guida)

1. Account sviluppatore Garmin (gratis) su developer.garmin.com.
2. Java (JDK 17 o più nuovo), Visual Studio Code, estensione **Monkey C** di Garmin.
3. **Connect IQ SDK Manager**: scaricare l'ultimo SDK e il dispositivo **Instinct 2X** (serve al simulatore).
4. Dall'estensione: "Generate a Developer Key". **La chiave resta fuori dalla repo** (per esempio in
   `C:\Users\<nome>\garmin\`): chi la perde non può più aggiornare l'app sullo store.
5. Prova: il progetto di esempio dell'estensione parte nel simulatore.
Android Studio **non serve** fino alla versione 1.1.

## Regia e sessioni di lavoro (deciso da Mattia il 29/11/2026)

- **Una sessione di regia** (Opus 5.5, sforzo alto) pensa e controlla; **una sessione di lavoro per ogni scheda**
  esegue, con il modello e lo sforzo della tabella, nel suo worktree. Mattia segue tutto dalla regia.
- **Permesso permanente di Mattia alla regia**, solo per le schede di questo piano:
  1. aprire le sessioni di lavoro senza chiedere, appena le schede da cui dipendono sono unite;
  2. rivedere ogni PR quando la CI è verde (`/code-review`, livello alto per le PR con permessi o sincronizzazione);
  3. se la revisione non trova problemi: `npx supabase db push` (solo PR con migrazioni, sempre **prima**
     dell'unione) e unione in `main`;
  4. dopo l'unione: archiviare la sessione di lavoro, cancellare branch e worktree, fare la pulizia dei markdown
     (sotto).
- Se la revisione trova problemi, la regia li manda alla sessione di lavoro, che li corregge; poi nuova revisione.
- Le **sessioni di lavoro** non uniscono e non fanno `db push`: aprono la PR, aspettano la CI verde, rispondono
  alla revisione. Una decisione non scritta nella scheda la chiedono alla regia (che chiede a Mattia se non è
  ovvia).
- Restano **sempre a Mattia**: il Passo 0; le prove sull'orologio vero (le PR 5–8 e 10 si uniscono solo dopo il suo
  "funziona"); la pubblicazione sul Connect IQ Store; qualsiasi pubblicazione di funzioni Deno o del Worker (il
  piano non ne prevede); ogni cosa fuori da queste schede.

## Markdown: corti fin da subito (come per la web app)

- `CLAUDE.md` (principale e `apps/garmin/CLAUDE.md`): **solo le regole in vigore**, frasi brevi; quello di Garmin
  sotto le 80 righe. Il principale cambia solo per una regola nuova o per lo stato.
- Il **perché** delle scelte va in fondo a `docs/storia-decisioni.md`: una sezione breve per PR
  (`## Orologio, PR N: titolo (data)`, al massimo 10 righe).
- **Scheda unita = scheda cancellata** (resta nella storia di git); nella tabella sopra la riga diventa "fatta".
  Finita la 1.0, in questa cartella restano solo il README e le schede delle versioni dopo.

## Come lavoriamo per risparmiare token

- **Una sessione nuova per ogni scheda.** Primo messaggio: "Leggi `CLAUDE.md` e
  `docs/piani/orologio/pr-NN-….md` ed esegui la scheda". Ogni scheda dice quali file leggere: niente giri larghi
  nella repo, niente `docs/storia-decisioni.md` intero.
- **Modello giusto**: la colonna "Modello e sforzo". Se un bug non si risolve al secondo tentativo, la regia lo
  guarda lei invece di far girare a vuoto la sessione di lavoro.
- **Test mirati durante il lavoro** (un solo file di test), `npm run check` e Playwright completi solo prima del
  commit. Output lunghi: filtrarli (`| tail`), non incollarli in chat.
- **Errori dal terminale**: dire "leggi il terminale" invece di incollare pagine di testo.
- **Garmin**: la PR 5 scrive in `apps/garmin/CLAUDE.md` un promemoria breve (comandi, tasti, limiti di memoria,
  API usate), così le sessioni dopo non ricercano la documentazione ogni volta.
- **Sessione finita = PR aperta**: non continuare la scheda dopo nella stessa sessione (il contesto lungo costa a
  ogni messaggio).
- Connettori e plugin: **non servono**. Per Garmin non ne esistono; per GitHub e Supabase bastano i comandi
  `gh` e `supabase` che usiamo già (i connettori aggiungerebbero solo strumenti da caricare). Per la versione 1.1
  si potrà aggiungere il plugin ufficiale `kotlin-lsp`.
