# Storia delle decisioni (App Arco)

> Questo è il vecchio `CLAUDE.md` completo (fino al 29/11/2026), spostato qui per non caricarlo a ogni messaggio.
> Contiene il perché di ogni scelta, fase per fase. Le regole in vigore sono in `CLAUDE.md`.
> Va letto solo quando serve il dettaglio di una fase (cercare con il nome della funzione o della tabella).

# App Arco — istruzioni per Claude

Web app per il tiro con l'arco della **A.S.D. Compagnia Arcieri Eugubini** (Gubbio, codice società Fitarco 11003).
Proprietario e amministratore: Mattia (repo `mattiafili94/App_Arco`).
Lingua di lavoro: **italiano** (testi dell'app, commenti, messaggi di commit). Mattia è alle prime armi con
Claude Code: spiegare le cose in modo semplice.

## Obiettivo

Un'app privata per i 10-12 atleti attivi della compagnia che:
1. mostra **calendario gare dell'Umbria** e iscrizioni, con avviso quando esce un invito;
2. mostra **risultati, storico, record personali e posizione in classifica** (ammissione ai Campionati Italiani)
   di tutti, presi in automatico dal sito pubblico Fitarco;
3. offre un'area **allenamento** personale: programma settimanale, diario, segnapunti per le simulazioni di gara.

Principio guida: **automatizzare tutto quello che si può**, Mattia vuole scrivere il meno possibile.

## Decisioni prese (brainstorming del 7/11/2026)

Queste decisioni sostituiscono quelle della prima versione di questo file (app Expo personale e solo offline).

### Tecnologia
- **Web app installabile (PWA)** per tutti: si apre da un link e si aggiunge alla schermata Home.
  Stessa app per Android e iPhone, niente store e niente account Apple Developer.
- **React + TypeScript + Vite** (non più Expo). Monorepo:
  ```
  apps/web/          ← la web app (PWA)
  packages/shared/   ← tipi e logica comune: punteggi, prove, record, lettura dei PDF
  supabase/          ← database, permessi, funzioni che leggono Fitarco
  ```
- **Server: Supabase** (piano gratuito): database Postgres condiviso, permessi (row-level security), funzioni.
  - Il piano gratuito va **in pausa dopo una settimana di inattività** (es. ad agosto): un controllo automatico
    giornaliero lo tiene attivo e avvia anche le letture periodiche di Fitarco.
- **Cloudflare** (gratis): **Cloudflare Pages** pubblica la web app (anche da repo privata, indirizzo `…pages.dev`;
  GitHub Pages con repo privata è a pagamento) e un **Cloudflare Worker** con cron fa il controllo giornaliero.
  - **Indirizzo dell'app: https://arcieri-eugubini.pages.dev** (progetto Pages `arcieri-eugubini`, account
    Cloudflare di Mattia collegato a GitHub, accesso solo alla repo App_Arco).
  - Pubblicazione automatica: ogni unione in `main` va in produzione; ogni PR riceve un indirizzo di anteprima
    (Cloudflare lo scrive nella PR). Impostazioni: build `npm run build`, output `apps/web/dist`,
    `NODE_VERSION=24`. Nessun segreto nella build per ora.
  - Per provare i test nel browser su un indirizzo pubblicato:
    `E2E_BASE_URL=https://arcieri-eugubini.pages.dev npm run test:e2e -w @arco/web`.
- Scelte confermate dalla verifica "avvocato del diavolo" del 7/11/2026: React + Vite (non Next.js: non serve un
  server per le pagine), Supabase (non Firebase: dati relazionali; non PocketBase: niente server da gestire),
  Dexie + sincronizzazione scritta da noi (non PowerSync/RxDB/Dexie Cloud: troppo per 12 persone o a pagamento).
  Se in futuro servirà un'app nativa (es. smartwatch) si può impacchettare la stessa web app con **Capacitor**.
- **Niente AI sul server**: tutte le letture (JSON Fitarco, PDF dei risultati) con codice normale (estrazione testo + regole).
- **Tutta l'app funziona offline** (in palestra la rete è debole):
  - database nel telefono (IndexedDB con Dexie) con la copia di **tutti** i dati: calendario, risultati, record, classifica, allenamento;
  - sincronizzazione quando c'è rete (all'apertura, al ritorno della connessione, periodicamente), con indicatore di stato;
  - dati condivisi: solo dal server al telefono, scaricando solo le novità;
  - dati di allenamento: nei due sensi, vince la modifica più recente;
  - l'app stessa si apre offline (service worker). La copia sul server fa anche da backup.

### Utenti e accesso
- Si parte con i **10-12 atleti attivi** (la società ha 34 tesserati). Un atleta entra nella lista quando fa il
  primo accesso, e solo allora se ne scaricano i dati.
- Accesso con **matricola + link personale** generato dall'amministratore (contiene anche un codice breve da
  digitare se serve, es. su iPhone dopo "Aggiungi a Home"). Il telefono si ricorda la persona: niente password.
  - Realizzazione: Supabase Auth è pensato per email/password, quindi per ogni atleta il server crea un utente
    "tecnico" e il link personale ne contiene le credenziali. Per l'atleta resta "tocca il link e sei dentro".
  - Dettagli (passo 5 della Base): codice di 10 caratteri senza caratteri ambigui; email tecnica
    `matricola-<n>@accesso.arcieri-eugubini.pages.dev`; link `/accesso#m=<matricola>&c=<codice>` (dopo il `#`,
    mai inviato ai server). Tabella `atleti` con `utente_id` collegato all'utente tecnico (gestito solo dalla
    funzione `crea-accesso`). Rigenerare il link elimina il vecchio utente tecnico (il vecchio telefono si
    scollega); revocare lo elimina. Il primo amministratore si crea a mano: vedi `supabase/README.md`.
  - Sul telefono restano la sessione (`arco.sessione`) e la scheda dell'atleta (`arco.profilo`): l'app si apre
    anche offline. Senza accesso si vede solo la pagina Accedi.
- Ruoli: amministratore (Mattia) e atleta.

### Struttura dell'app: 4 tab + impostazioni
1. **Gare**: calendario Umbria (tutte le tipologie) con stato delle iscrizioni. Scheda gara: invito completo,
   risultati (classifica come schermata con gli Eugubini evidenziati + PDF originale), "Aggiungi al calendario".
2. **Atleti**: elenco membri (l'utente in cima). Scheda atleta: record personali, andamento, storico gare.
3. **Classifica**: la ranking per l'ammissione ai Campionati Italiani, **completa** come sul sito Fitarco (tutti gli
   atleti, punti totali e le due gare che contano), con filtri (tipo di gara, arco, classe, genere, regione). In
   primo piano **solo la tua posizione**; gli altri si cercano con i filtri. Pulsante "Aggiorna" con data
   dell'ultimo aggiornamento (Mattia, 10/11/2026). Soglia di ammissione: più avanti.
4. **Allenamento** (privato, visibile solo all'atleta): settimana con il programma dettato dall'allenatore e
   scritto dall'atleta, attività da segnare come fatte, "copia la settimana scorsa", diario, segnapunti.
   Ogni giorno (lunedì–domenica): programma (testo libero), spunta "fatto", **frecce tirate liberamente** e nota
   facoltativa; le simulazioni di gara del giorno contano le loro frecce da sole (senza doppi conteggi) e la
   settimana ha un riepilogo (frecce libere, in gara, totali, giorni allenati). Privacy: solo l'atleta; in futuro
   un ruolo **allenatore**, separato dall'amministratore, potrà modificarlo (Mattia, 11/11/2026).
- **Impostazioni** (icona in alto): tema, interruttore "Notifiche nuovi inviti", stato sincronizzazione.
  **Area amministratore** (solo Mattia): membri e link di accesso, importazione calendario, primo caricamento storico.

### Dati Fitarco: cosa, da dove, quando
| Dato | Fonte | Quando |
|---|---|---|
| Membri e matricole | ricerca tesserati per società | al primo accesso di ognuno |
| Storico gare | scheda atleta (dalla matricola) | una volta, poi in automatico |
| Risultati dettagliati (parziali, 10, X…) | PDF dei risultati della gara | quando la gara risulta "Terminata" |
| Record personali | **calcolati da noi** (Fitarco non li pubblica) | a ogni nuovo risultato |
| Classifica Campionati Italiani | ranking (nazionale completa) | **lunedì alle 10:00** (una classifica ogni 15 minuti) e pulsante "Aggiorna" (stessa classifica al massimo ogni 6 ore); cercare con i filtri legge solo il nostro database |
| Calendario Umbria | calendario | **solo l'anno in corso**, tutto ogni settimana; **ogni giorno** solo i mesi con gare dell'Umbria dei **prossimi 60 giorni** ancora senza invito (`GIORNI_CONTROLLO_INVITI`) (`mese` nella richiesta, chiave `AAAA-MM`); il **prossimo anno** solo a dicembre, ogni settimana, e si salva solo quando non è più "provvisorio" (Mattia, 10/11/2026); gli anni passati no (Mattia, 8/11/2026): delle gare passate restano solo quelle dei nostri atleti |
| Inviti (date iscrizioni) | scheda gara → invito | quando il calendario dice che c'è l'invito (entro un giorno), poi ogni settimana per le gare future |

- **Inviti** (decisione di Mattia, 10/11/2026, sostituisce i promemoria gestiti dall'app): niente estrazione
  automatica delle date e **nessun promemoria creato nell'app**. Quando esce l'invito NUOVO di una gara
  **futura**, a tutti i telefoni con l'interruttore "Notifiche → Nuovi inviti" acceso arriva una notifica push
  ("È arrivato l'invito di 18 m · Perugia (12 dic 2026). Tocca per leggerlo."); toccandola si apre la scheda
  gara, dove c'è il testo completo e "Aggiungi al calendario": gli orari li legge ognuno e si crea il suo
  promemoria. Niente notifica per inviti già salvati, modificati, di gare passate o annullate.
- **Come funzionano le notifiche** (una web app non può programmare da sola notifiche future sul telefono):
  **Web Push dal server** (gratis, chiavi VAPID). Android sì; iPhone da iOS 16.4 e solo con l'app aggiunta
  alla schermata Home (l'interruttore lo spiega). Il telefono deve aver dato il permesso almeno una volta.
  Il "Aggiungi al calendario" (file `.ics` per iPhone, link Google Calendar per Android) resta il modo più
  affidabile per avere l'allarme.
- **Quanti dati tenere** (deciso l'8/11/2026, finestra ridotta il 9/11/2026): classifiche **complete** (tutti
  gli atleti) solo per le gare dell'anno in corso e dell'**anno scorso** (oggi 2025–2026,
  `ANNI_CLASSIFICHE_COMPLETE = 1`); le letture rimaste in lista per gare più vecchie escono senza richieste.
  **Inviti**: solo per le gare future dell'Umbria (promemoria iscrizioni); per le gare passate si legge solo la
  scheda, una volta, per il link al PDF. Per le gare più vecchie della finestra si tengono
  solo le righe degli Eugubini, **anche di chi non è ancora nell'app** (società 11003: quando entra avrà i
  dettagli), con parziali e prove. A inizio anno il server riduce da solo la stagione uscita dalla finestra
  (`pota_classifiche`) e toglie le gare uscite dalla finestra senza nostri atleti (`pota_gare`). Lo storico
  dalla scheda atleta resta intero.
  **Quali gare si leggono** (scheda gara + PDF, Mattia 9/11/2026, `DATA_AVVIO` = 7/11/2026, primo accesso
  dell'amministratore): le gare finite **prima** dell'avvio solo se le ha fatte un nostro atleta (dallo
  storico); le gare dell'Umbria **dall'avvio in poi** tutte, chiunque abbia partecipato (`garaRilevante`).
  **Atleta che entra dopo**: alla lettura della sua scheda il server collega a lui le sue righe nelle
  classifiche già salvate (`collega_righe`, per cognome + nome + società 11003): niente da riscaricare.
  **Per risparmiare richieste** (Mattia, 8/11/2026): le gare più vecchie della finestra si conoscono SOLO dallo
  storico della scheda atleta (una richiesta per atleta): niente calendari, schede gara né PDF per loro (un
  arciere che tira dal 2009 non costa ~500 richieste). Compromesso: per quelle gare ci sono totale e posizione
  ma non parziali, prove e conteggi 10/X, quindi i 25+18 e i doppi 70 m vecchi non si dividono in prove per i
  record. Le gare lette mentre erano nella finestra tengono invece i dettagli dei nostri atleti per sempre.
- **Storico automatico**: dopo ogni gara il server legge il PDF, trova gli Eugubini (per nome + società, il PDF non
  ha la matricola) e aggiorna storico e record. Risultato "provvisorio" finché la gara non è omologata.
  **Se i dati sono nel database si mostrano** (Mattia, 10/11/2026): una gara che l'atleta ha nel PDF (riga collegata,
  `atleta_id`) ma che la sua scheda Fitarco non ha ancora (si rilegge ogni settimana, e Fitarco può aggiungerla tardi)
  entra lo stesso nello storico dell'app: `partecipazioniConPdf` (packages/shared/src/atleti.ts) aggiunge una
  partecipazione presa dal PDF (arco, posizione, totale; DNF senza punteggio) senza doppioni (gara + arco); la usano
  `usePartecipazioni`, `usePartecipazioniDi` e `useMieGare`, quindi record, andamento, storico, ultima gara e
  "Hai partecipato". Solo nell'app: il server non cambia.
  Le gare fuori dall'Umbria si trovano tramite i codici gara nelle schede atleta.
- **Classifica**: il server scarica solo le classifiche necessarie (tipo × divisione × classe × genere), senza
  doppioni: quelle dei nostri atleti (se mancano, subito; poi ogni lunedì dalle 10) e quelle che qualcuno ha
  scaricato col pulsante "Aggiorna" (anche queste si rileggono il lunedì). Una classifica nazionale ha centinaia
  di atleti (421 per Ricurvo Senior M indoor, ~150 KB salvata): una richiesta ciascuna.

### Regole di record e statistiche
Le gare composte si dividono in **prove**; record, andamento e medie si calcolano per prova.
Nello storico la gara resta una sola, con totale e posizione.
- **Indoor** (stessa ranking): 18 m e 25 m con record separati. **25+18** → prova 25 m (record 25 m) + prova 18 m (record 18 m).
- **Outdoor**: 70 m (60 m o 50 m secondo classe/divisione). **Doppio 70 m** → prova 1 + prova 2, ognuna come un 70 m singolo.
- **Campagna** (su Fitarco si chiama Hunter & Field): **12+12** e **24+24** con record separati; il 24+24 **non** si divide.
- **3D**: un record.
- Record divisi anche per **divisione** (ricurvo, compound, nudo, istintivo, longbow).
- **Un arciere può cambiare arco** nella carriera (detto da Mattia l'8/11/2026): può avere record e ranking su più
  divisioni e perfino tirare **nella stessa gara due sessioni con due archi diversi**. In quel caso ha due righe
  nello storico (una per divisione) e due nella classifica del PDF; la sentinella confronta atleta + divisione.
  Le ranking da chiedere usano solo gli archi delle ultime stagioni.
- Il numero di 10 / X / 9 nei PDF c'è solo sul totale della gara, non per prova.

### Segnapunti (simulazioni di gara, nel tab Allenamento, privato)
- Tutti i tipi: 18/25 m (bersaglio singolo e trispot), 70/60/50 m (122 cm e 80 cm ridotto), 12+12 e 24+24, 3D,
  anche le gare composte divise in prove.
- Inserimento con tocco sul bersaglio (posizione della freccia, lente d'ingrandimento) + tastierino veloce;
  per il 3D solo tastierino.
- Timer della volée con segnale acustico, note per volée, confronto media allenamento / gara.
- Regole di campagna e 3D confermate da Mattia il 15/11/2026 (vedi 6.3b): per piazzola, 3 frecce a piazzola.

### Rapporto con il sito Fitarco
- Si leggono solo **dati pubblici**, poco e di rado, con cache. Niente area riservata Fitarco.
- **Mai travestirsi da browser** né aggirare filtri anti-bot. Mattia ha deciso di **non scrivere a Fitarco**.
- Test del 7/11/2026 dal PC: con curl standard le richieste passano; con un User-Agent personalizzato
  ("AppArco…") il sito risponde subito "Service unavailable" (filtro sul nome). Non provare altri User-Agent per
  trovare quello che passa.
- Il server usa il suo client HTTP standard (`fetch` di Deno, User-Agent non modificato).
  **Test di lettura dal cloud dell'8/11/2026: superato.** Da una funzione Supabase (Francoforte) il calendario
  Umbria risponde 200 in meno di un secondo (51 gare). Il codice della prova resta in
  `supabase/functions/prova-fitarco/` per rifarla se un giorno il sito bloccasse (vedi `supabase/README.md`).
  Se succede: prova onesta da Cloudflare Workers (stessa regola: niente travestimenti), poi piano B: lettura
  dal browser vero di Mattia sul sito Fitarco (pulsante/bookmarklet) che invia i dati al server.
- **Condizioni d'uso** (controllate l'8/11/2026): il sito non ha una pagina di condizioni d'uso, solo privacy e
  cookie (che non parlano di letture automatiche). `robots.txt` di fitarco.it vieta solo cartelle tecniche;
  quello di fitarco-italia.org (PDF) solo `/cartefederali/giustizia/`.
- I risultati contengono nomi di atleti: **non pubblicarli** (repo privata, nessun dump pubblico).

### Riferimento tecnico Fitarco (verificato il 7/11/2026)
Tutte le richieste dati sono POST con campi form `call`, `render`, `params` (JSON), senza captcha né chiavi.
La risposta è `{"status":"OK","content":"<html…>"}`.
- **Elenchi** → `https://www.fitarco.it/index.php?option=com_tesseramentofiv&view=risultati&format=json`
  - Ranking: `call=ranking_gare`, `render=lista_ranking_gare_results` (oppure `lista_ranking_gare_excel`: righe JSON
    pronte). Params: `idRankingTipo` (I indoor, T targa, C campagna, 3 3D), `idDivisione` (OL, CO, AN, AI, LB),
    `idClasse` (M, S, J, A, R), `idGenere` (M, F), `idTipoSquadra` (0, 1), `idComitato` (11 Umbria; **vuoto = tutta Italia**: "00" non
    dà risultati, verificato il 10/11/2026). La posizione restituita è quella nazionale anche filtrando per regione.
    Con comitato vuoto ogni riga ha la sua società e le due gare con i punti (Ricurvo Senior M indoor: 421 atleti).
    Nessun risultato = `<div class="no-results">`.
  - Calendario: `call=calendario`, `render=lista_calendario_results`, params `idPeriodo` (anno), `idComitato`,
    `mese`, `idClasseEvento`, `idsTipoGare`, `idMatchRound`. Esiste già il "Calendario provvisorio 2027".
  - Tesserati: `call=tesserati`, `render=lista_tesserati_results`, params `tesserato_nome`, `tesserato_cognome`,
    `tesserato_matricola`, `nome_societa`.
- **Dettagli** → `…&view=dettaglio&format=json`
  - Scheda atleta: `call=scheda_tesserato`, `render=scheda_tesserato_result`, `{"matricola": …}` → anagrafica,
    classe di ranking, posizione, storico completo (codice, data, località, tipologia, divisione, posizione, totale).
  - Scheda gara: `call=calendario`, `render=scheda_gara_result`, `{"codice": …}` → stato e link ai PDF.
  - Invito: `call=invito`, `render=scheda_invito_result`, `{"codiceGara": …}` → testo libero (date iscrizioni lì dentro).
  - Società: `call=societa`, `render=scheda_societa_result`, `{"codiceAffiliazione": …}`.
- **Valori dei filtri** (letti dinamicamente, non scriverli a mano): GET
  `…&view=filtri&format=json&call=filtri/<kind>&kind=<kind>&classe=<classe>` con `ranking_gare`/`ranking` oppure
  `calendario`/`ricerca_gare`.
- **PDF risultati**: prendere i link dalla scheda gara (le gare annullate non li hanno), di solito
  `https://www.fitarco-italia.org/upload_<anno>/<codice>.pdf` e `_team.pdf`; con scontri diretti anche `_abs`, `_grid`, `_rank`.
  - Sono PDF di testo (`pdftotext -raw`). Per categoria c'è una riga d'intestazione che dichiara le colonne
    (`18m-1 18m-2 Totale 10 9`, `70m-1 70m-2 Totale 10+X X`, `H&F Totale 6 5`, `Hunter Field Totale 6 5`, `Perc. Totale 11 10`).
  - Riga atleta: posizione, turno-piazzola, COGNOME Nome (a volte con una parola in più, es. "Junior"),
    categoria (2 cifre), codice società (5 cifre), società, parziali `punti/ posizione`, totale, due conteggi.
  - Gare doppie e 25+18: **più righe per atleta** (una riga per prova + riga finale con totale tipo `1.107`,
    punto delle migliaia).
  - Nei PDF vecchi il ricurvo si chiama "Arco Olimpico".

## Test (obbligatori, decisi il 7/11/2026)

Obiettivo: nessuna regressione quando si modifica l'app, e accorgersi subito se Fitarco cambia formato.

**Regole**
1. Ogni funzione nuova arriva con i suoi test **nella stessa pull request**. Niente test, niente unione.
2. Ogni bug corretto riceve **prima** un test che lo riproduce (deve fallire), poi la correzione.
3. Su GitHub il workflow `.github/workflows/ci.yml` esegue `npm run check` e la build a ogni PR:
   se è rosso, la PR non si unisce. (Le GitHub Actions servono solo ai test, **mai** a leggere Fitarco.)
4. Prima di ogni commit eseguire in locale `npm run check`.

**Livelli**
| Livello | Cosa | Strumento | Soglia |
|---|---|---|---|
| Logica | regole in `packages/shared` (tipologie, prove, record, classifica, date, sincronizzazione) | Vitest | copertura **≥ 90%** (controllata in automatico) |
| Lettori Fitarco | risposte JSON, schede, calendario, PDF dei risultati | Vitest + esempi salvati | almeno un esempio reale per ogni formato + casi strani noti |
| Componenti | pezzi dell'interfaccia e loro stati | Vitest + Testing Library | ogni componente con i suoi stati |
| Database | permessi (row-level security) | test di Supabase | un test per ogni regola (es. un atleta non legge l'allenamento di un altro) |
| App completa | percorsi veri nel browser, schermo da telefono, offline e sincronizzazione | Playwright | un test per ogni percorso importante |
| Accessibilità | contrasti e leggibilità nei 3 temi | axe dentro Playwright | zero errori |
| Sentinella | in produzione: letture Fitarco con risultati anomali | controllo giornaliero | avvisa invece di salvare dati sbagliati |

**Privacy degli esempi**: i PDF e le risposte Fitarco contengono nomi di atleti. Prima di salvarli nella repo
come esempi di test vanno **anonimizzati** (nomi finti, formato e punteggi veri).

**Quando arrivano**: logica e controllo su GitHub dal passo 1; componenti, Playwright, offline e accessibilità dal
passo 3 della Base; permessi con Supabase; esempi Fitarco e sentinella dalla fase del lettore Fitarco.

**Comandi**: `npm run check` (tutto tranne il browser) e `npm run test:e2e` (Playwright, schermo da telefono:
percorsi, offline, accessibilità axe nei 3 temi, 320 px e testo al 200%). Su GitHub girano entrambi, più
`npm run test:db` (permessi pgTAP su un Supabase di prova; in locale serve Docker, che sul PC di Mattia non c'è).
Nei test nel browser Supabase è simulato (`apps/web/e2e/supabase-finto.ts`): mai il progetto vero.

## Ordine di lavoro (provvisorio, il piano dettagliato va approvato da Mattia)

1. **Base**, a passi, una PR per passo:
   1. monorepo e test automatici ✅;
   2. design system UI Top: token, temi, componenti ✅;
   3. scheletro PWA: pagine, Impostazioni, installabile, offline, test nel browser ✅;
   4. pubblicazione su **Cloudflare Pages** (anteprima per ogni PR; serve per installarla sul telefono) ✅;
   5. **Supabase** e accesso con link personale (+ test dei permessi) ✅. Progetto vero `flsdchsfdqurwjzpfmtr`
      (Francoforte, piano gratuito), messo in funzione il 7/11/2026 (`supabase/README.md`); Mattia è amministratore.
      Variabili `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` su Cloudflare (Production e Preview).
      Attenzione: in `config.toml` `[auth.email] enable_signup` deve restare `true` (con `false` nessuno entra);
      le iscrizioni libere le vieta `[auth] enable_signup = false`. Lo controlla `supabase/config.test.ts`.
      Eliminare un atleta per ora si fa a mano (Revoca accesso + SQL); in futuro un "Disattiva atleta".
2. **Lettore Fitarco**, una PR per passo (piano approvato l'8/11/2026):
   1. condizioni d'uso e prova di lettura dal cloud ✅;
   2. lettori delle risposte Fitarco (calendario, scheda gara, invito, scheda atleta, tesserati, classifica),
      client "educato" (una richiesta alla volta, 2 s di pausa, cache 10 min, nessun nuovo tentativo
      automatico), esempi anonimizzati ✅. Note:
      - il codice sta in `supabase/functions/_shared/fitarco/` (lo usano le funzioni Deno) e `packages/shared`
        lo riesporta; esempi e test in `packages/shared/src/fitarco/` (esempi esclusi da Prettier: vanno
        tenuti esattamente come li manda Fitarco, spazi "non separabili" compresi);
      - HTML letto con `node-html-parser`: ogni funzione Deno che usa il lettore deve dichiararlo nel suo
        `deno.json` (`"node-html-parser": "npm:node-html-parser@<stessa versione>"`);
      - se il formato non è quello atteso i lettori lanciano `ErroreFormatoFitarco` (base della sentinella);
        stati del calendario nuovi diventano `sconosciuto`;
      - la versione "excel" della ranking non è JSON valido: si usa quella HTML;
      - nello storico atleta la posizione 999 compare in alcuni Campionati Regionali (da capire con i PDF);
      - dalla scheda atleta non si prendono data di nascita né tecnico (non servono);
   3. lettore dei PDF dei risultati ✅ (`pdf-testo.ts` dal PDF alle righe, `risultati.ts` dalle righe alla
      classifica). Note:
      - libreria `unpdf` (pdf.js): i pezzi di una riga hanno altezze leggermente diverse, si uniscono entro
        3 punti. Per le gare semplici il testo è identico a `pdftotext -raw`; provato anche sul server
        Supabase (stessi risultati). Nel `deno.json` delle funzioni: `"unpdf": "npm:unpdf@<stessa versione>"`;
      - gare composte (25+18, doppio 70 m): la riga atleta ha solo totale e conteggi, le due prove stanno
        nella riga **sopra** (prima prova) e **sotto** (seconda), abbinate per vicinanza (~6 punti);
      - casi veri gestiti: "DNF" (ritirato, parziale senza posizione), colonna "Cat." a volte vuota,
        classe dell'atleta dopo il nome ("Rita MF", "Brando GM"), "… Continua" nella pagina dopo,
        "Arco Olimpico", gare annullate senza PDF (il link dà una pagina 404: errore "non è un PDF"),
        atleti di club esteri (paese al posto del codice società, es. "04 ESTONIA Club…": codice
        `CODICE_SOCIETA_ESTERA` = "00000", il paese resta nel nome della società; scelta di Mattia,
        8/11/2026, così il database non cambia);
      - sentinella: la somma dei parziali deve fare il totale (e le due prove il totale); una divisione
        sconosciuta o una riga atleta che non torna fermano la lettura con `ErroreFormatoFitarco`;
      - esempi: le righe di testo di 7 PDF veri (18 m, 70 m, 12+12, 3D, doppio 70 m, 24+24 del 2022,
        25+18), con atleti e giudici rinominati; i PDF veri restano fuori dalla repo;
   4. database e salvataggio, in due PR (piano approvato l'8/11/2026):
      - **2.4a** ✅ migrazione `20261108120000_dati_fitarco.sql`: tabelle `gare`, `inviti`, `partecipazioni`
        (storico), `classifiche` (complete, dai PDF, con `atleta_id` per gli Eugubini e `provvisoria`),
        `ranking` (solo i nostri atleti), `letture` (diario/sentinella, solo admin), `coda_letture` (solo
        server); colonne `classe`, `genere`, `classi_ranking`, `scheda_letta_il` in `atleti`. I membri
        leggono, scrive solo il server (anche l'admin non può modificare). Salvataggi "tutto insieme":
        `salva_classifica`, `salva_storico`, `salva_ranking` (solo service_role). Ogni riga ha
        `aggiornato_il`; le classifiche si sostituiscono intere (i telefoni le riscaricano quando cambia
        `gare.risultati_aggiornati_il`). I record non hanno tabella: si calcolano dalle prove (Fase 4).
        Regole pure in `supabase/functions/_shared/aggiornamento/`: riconoscere gli Eugubini nei PDF
        (cognome + nome + società 11003, senza accenti; omonimi → nessun collegamento), righe per il
        database, combinazioni di ranking, `pianificaLetture` (calendario anno in corso ogni 7 giorni, i mesi
        con gare dei prossimi 60 giorni senza invito ogni giorno, il prossimo anno solo a dicembre — dal 10/11/2026 —, mai gli
        anni passati; inviti delle gare future
        dell'Umbria ogni 7 giorni; scheda gara ogni giorno per un mese dopo la gara, poi ogni settimana,
        finché c'è il PDF; risultati provvisori ogni 3 giorni e subito quando la gara è omologata o compie
        60 giorni; schede
        atleta subito per i nuovi, poi ogni 7 giorni), sentinella (calendario vuoto/dimezzato, storico più
        corto, Eugubini attesi non trovati nel PDF o con totale diverso). Le "ultime letture" vengono dal
        diario `letture`. Posizione 999 dello storico → nessuna posizione;
      - **2.4b** ✅ funzione `aggiorna-fitarco` (motore in `_shared/aggiornamento/motore.ts`, provato con
        database e Fitarco finti in `packages/shared/src/aggiornamento/`). Ogni chiamata (header
        `x-aggiorna-chiave` = segreto `AGGIORNA_CHIAVE`): pianifica, accoda, fa al massimo 6 letture di cui
        1 "pesante" (PDF o calendario) in 40 s, salva solo le novità, scrive il diario; si ferma se Fitarco
        non risponde; letture fallite riprovate dopo 2, 4, 8… ore (max 1 giorno). `{"azione":"ranking"}`
        accoda le classifiche dei nostri atleti. Stato dal database con `stato_aggiornamento()`.
        Scoperte dal primo caricamento (8/11/2026):
        - il calendario con comitato "00" NON è tutta Italia: sono solo le gare nazionali/internazionali
          (46 nel 2026). Lo stato delle gare fuori Umbria non si conosce, e quello delle gare di fine anno si
          perde a gennaio (si legge solo il calendario dell'anno in corso): **ogni** gara si considera
          definitiva quando è omologata o 60 giorni dopo la fine; PDF cercato al massimo per 90 giorni
          dopo la gara (`risultatiProvvisori`). A ogni giro `pota_gare` toglie le gare degli anni passati
          che nessun nostro atleta ha fatto (con classifiche e inviti);
        - il calendario provvisorio del prossimo anno ha quasi tutte le gare con codice temporaneo
          (`tmp11564`): si salvano solo i codici definitivi, le altre arrivano quando hanno il codice vero.
          **Dal 10/11/2026** (Mattia) il calendario del prossimo anno **non si salva finché è provvisorio**: il titolo
          della risposta è "Calendario provvisorio 2027" (`calendarioProvvisorio`); quando diventa "Calendario
          2027" si salva e le gare compaiono nell'app. Le 3 gare 2027 salvate prima le toglie la migrazione
          `20261116120000`. Il calendario dell'anno in corso si salva sempre;
        - un aggiornamento parziale di una gara va fatto con `update` (`aggiornaGara`), non con "inserisci o
          aggiorna" (Postgres vuole comunque i campi obbligatori);
        - pdf.js consuma il file che riceve: `estraiRighe` gli passa una copia;
        - il database finto dei test (`archivio-finto.ts`) imita i vincoli di quello vero (colonne del
          diario, campi obbligatori delle gare): se si aggiunge un vincolo, aggiungerlo anche lì;
        - nei PDF ci sono categorie paralimpiche: "Compound W1" → divisione `W1`, "Visually Impaired 1" →
          `V1` (codice divisione `^[A-Z][A-Z0-9]$`). Altre categorie nuove fermano la lettura: aggiungerle
          a `DIVISIONI_PDF` dopo aver visto il PDF;
        - un PDF senza atleti è un'anomalia (non si salva, si riprova ogni 3 giorni);
        - **12/11/2026**: club esteri con un codice di lettere e numeri (`ROU01 CSM Iasi 2020 Romania`): il codice
          si salta e la società resta `CODICE_SOCIETA_ESTERA`; nella **Coppa Italia delle Regioni** la "società" è il
          comitato regionale (`11000 Umbria`, `CODICE_RAPPRESENTATIVA_UMBRIA`): i nostri atleti si riconoscono anche
          lì (`CODICI_NOSTRI`, anche in `collega_righe`); chi nello storico è **senza posizione** (999, "fuori
          classifica", es. il campionato regionale di un'altra regione, dove il PDF ha solo i locali) non è più
          "atteso" dalla sentinella;
        - **dopo circa 100 richieste in mezz'ora (giri lanciati uno dopo l'altro) Fitarco ha risposto 503.**
          Da allora: se Fitarco non risponde, TUTTE le letture si fermano per 6 ore (`PAUSA_DOPO_BLOCCO_MS`,
          diario con prefisso `PREFISSO_BLOCCO`). Non lanciare giri a raffica: il controllo automatico li
          distanzia (Fase 2.5);
   5. controllo automatico ✅ (9/11/2026): Worker Cloudflare `arcieri-eugubini-controllo` in
      `workers/controllo/` (logica in `src/controllo.ts`, con test). Cron `* 5-22 * * *` (UTC) e
      controllo dell'ora italiana nel codice: giro **ogni 15 minuti dalle 7:00 alle 22:45**, **il lunedì ogni 5** (Mattia, 15/11/2026: `daChiamare`);
      negli **altri minuti (7:00–22:59) solo le notifiche** (`{"azione":"notifiche"}`: nessuna richiesta a Fitarco, arrivano entro un
      minuto; Mattia, 15/11/2026). Ogni giro di `aggiorna-fitarco` (al massimo 6 letture, 1 pesante; zero richieste se non
      c'è niente da fare); tiene anche sveglio Supabase. La chiave è il segreto `AGGIORNA_CHIAVE` del
      Worker (uguale a quello della funzione). Pubblicazione dalla cartella del Worker:
      `npx wrangler@4.152.0 deploy` (serve `npx wrangler@4.152.0 login` di Mattia, già fatto); log in
      Cloudflare → Workers → arcieri-eugubini-controllo → Logs. Wrangler non è una dipendenza della repo
      (scarica parecchio): si usa con `npx` alla versione indicata. La classifica (ranking) resta solo su
      richiesta (`{"azione":"ranking"}`, poi pulsante "Aggiorna" nel tab Classifica).
      **Atleta nuovo, scheda subito** (Mattia, 10/11/2026): quando l'amministratore aggiunge un atleta
      (matricola, nome e cognome si salvano in `atleti`; la matricola serve a leggere la scheda) l'app chiama la
      funzione `aggiorna-atleta` (solo amministratore, `_shared/aggiornamento/aggiorna-atleta.ts`): un giro del
      motore con una sola lettura di tipo `scheda-atleta` (opzione `soloTipi` di `giro`), così storico, classe,
      genere e righe già salvate nelle classifiche sono pronti prima che mandi il link. Fire-and-forget: se
      fallisce, il controllo automatico legge la scheda al giro dopo (al massimo 15 minuti). Le classifiche
      ranking del nuovo atleta restano al giro automatico. Pubblicazione:
      `npx supabase functions deploy aggiorna-atleta --use-api`.
3. **Tab Gare**, una PR per passo (piano approvato il 9/11/2026):
   1. sincronizzazione offline ✅ (`apps/web/src/sync/`): database sul telefono con Dexie (`ArcoDb`: atleti,
      gare, inviti, partecipazioni, classifiche, ranking + `meta` con i cursori). Si scaricano solo le righe
      cambiate (`aggiornato_il`, margine di 2 minuti, pagine da 1000, ordine stabile data + chiave); le
      eliminazioni arrivano dal registro `eliminazioni` (migrazione `20261109130000`, trigger su ogni tabella,
      tracce tenute 60 giorni, ripulite da `pota_classifiche`); primo giro = tutto; telefono fermo da più di
      45 giorni = riparte da zero. Solo dal server al telefono (dati condivisi). Parte all'apertura, al
      ritorno della rete, quando l'app torna in primo piano e ogni 5 minuti; senza rete non fa niente.
      `Sincronizzazione` (provider nei soli membri) espone `useSincronizzazione()` con `db`, stato e `aggiorna`;
      Impostazioni → "Dati" mostra l'ultimo aggiornamento e il pulsante "Aggiorna ora". All'uscita
      (`servizio.esci` e SIGNED_OUT) la copia si svuota. `remoto` è parte di `ServizioAccesso`
      (finto nei test: `test/remotoFinto.ts`). Attenzione: non lanciare `prettier --write` sull'intera
      `apps/web/src` (riformatta `tokens.css`, che è generato);
   2. tab Gare ✅: calendario e scheda gara (invito, "Aggiungi al calendario"), con le gare fuori regione dei
      nostri atleti nella parte "Passate". Elenco (`pagine/Gare.tsx`): "Prossime" (la più vicina per prima) e
      "Passate" (la più recente per prima), riga = tipologia · luogo, date, e sotto stato / "Fuori regione" /
      "Hai partecipato" (`gare/RigaGara.tsx`). **Dal 10/11/2026** (Mattia) il tab mostra solo **6 prossime** e
      **6 passate** (`GARE_IN_EVIDENZA`); sotto le prossime i pulsanti **"Calendario 2026"** e, quando il
      calendario dell'anno dopo è definitivo (cioè ci sono le sue gare), **"Calendario 2027"**; da gennaio resta
      solo quello dell'anno in corso (`anniDelCalendario`). `/gare/calendario/:anno`: tutte le gare dell'anno,
      mese per mese, anche quelle già fatte; sotto le passate **"Storico completo"** → `/gare/storico`: le gare
      passate dell'**anno in corso e dell'anno prima** (Mattia, 11/11/2026; le più vecchie restano nella scheda
      dell'atleta), anno per anno (`pagine/ElenchiGare.tsx`, logica in `packages/shared/src/gare.ts`). Un
      collegamento con l'aspetto di un pulsante è `LinkButton` (`componenti/Button.tsx`). Scheda (`pagine/DettaglioGara.tsx`, `/gare/:codice`): dettagli, "Aggiungi al
      calendario" solo per le gare future non annullate (file `.ics` per iPhone e Android con avviso alle 9:00
      del giorno prima + link Google Calendar), contatti e testo completo dell'invito (a capo rispettati),
      link al PDF dei risultati. Logica pura in `packages/shared/src/gare.ts` (date italiane, stato,
      `creaIcs` con righe piegate a 75 byte, `linkGoogleCalendar`). Dati dal telefono con `useLiveQuery`
      (`gare/dati.ts`), quindi anche offline. `ListRow` ha ora `description` (seconda riga) ed `esterno`
      (link fuori dall'app). Nei test del browser le date delle gare sono relative a oggi e le pagine lunghe
      si controllano con viewport alto (la barra dei tab coprirebbe un pezzo e axe lo segnala);
   3. risultati nella scheda gara ✅ (`pagine/Risultati.tsx`, `/gare/:codice/risultati`): la scheda gara ha
      la riga "Classifica" (atleti, nostri, provvisori) accanto al PDF. La pagina mostra prima "I nostri
      atleti" (di tutte le categorie: atleti riconosciuti o della società 11003, anche non ancora nell'app),
      poi le "Categorie" (conteggio atleti e nostri); aprendo una categoria (`?categoria=`) si vede la sua
      classifica: posizione o DNF, nome ("Rossi Mario": il PDF scrive il cognome in maiuscolo), totale, società,
      punteggi per parziale o per prova ("272 (25 m) + 378 (18 m)") e conteggi con i nomi delle colonne della
      gara ("10: 21 · 9: 26", "10+X: 13 · X: 3"). Gli atleti della compagnia sono evidenziati con bordo e
      grassetto e con "Della compagnia:" per i lettori di schermo (non solo il colore). Avviso "Risultati
      provvisori" finché la gara non è omologata. Logica pura in `packages/shared/src/risultati.ts`;
   4. notifiche push "nuovo invito" ✅ (migrazione `20261110120000_notifiche_push.sql`). Note:
      - tabelle `iscrizioni_push` (un telefono per riga, chiave = `endpoint`) e `notifiche` (coda, una per
        gara); nessun permesso diretto a chi usa l'app: il telefono si registra o si toglie con le funzioni
        `registra_push` e `rimuovi_push` (se sul telefono entra un'altra persona la registrazione passa a
        lei; all'uscita dall'app il telefono viene tolto);
      - il motore (`invito()`) accoda la notifica con `vaNotificato`; l'invio (`inviaNotifiche`, in
        `_shared/aggiornamento/notifiche.ts`) parte alla fine di ogni giro di `aggiorna-fitarco` e, tra un giro e
        l'altro, ogni minuto con `{"azione":"notifiche"}` (dal 15/11/2026; vale per tutti gli avvisi). Nessun telefono registrato → la notifica si chiude; consegna
        fallita per tutti → riprova (per 2 giorni); telefono scaduto (404/410) → registrazione cancellata;
      - invio con `web-push` (`aggiorna-fitarco/push.ts`): segreti `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` su
        Supabase, `VITE_VAPID_PUBLIC_KEY` su Cloudflare Pages (vedi `supabase/README.md`). Senza chiavi le
        notifiche restano in coda e l'interruttore dice "non può ricevere";
      - app: `apps/web/src/notifiche/` (regole in `servizio.ts`, browser vero in `browser.ts`), interruttore
        in Impostazioni; il service worker carica `apps/web/public/push.js` (`importScripts`), che mostra la
        notifica e apre la gara al tocco. Il test dei permessi (pgTAP) gira solo su GitHub (serve Docker).
   5. **sondaggio "Partecipo / Non partecipo"** (Mattia, 15/11/2026), due PR:
      - **3.5a ✅ server** (migrazione `20261120120000_sondaggi.sql`): l'amministratore apre il sondaggio di una gara
        futura, non annullata, con l'invito (`apri_sondaggio`; un sondaggio per gara) e lo chiude quando vuole
        (`chiudi_sondaggio`, si può riaprire). Ogni atleta risponde solo per sé (`rispondi_sondaggio`, anche offline:
        vince la risposta più recente, `modificato_il`; a sondaggio chiuso o gara passata non si salva e torna la
        risposta che vale, anche vuota). **Tutti i membri vedono tutte le risposte** (`sondaggi`,
        `risposte_sondaggio`, si sincronizzano). Niente "Forse". Avvisi in `avvisi_sondaggio` (solo server), mandati
        alla fine di ogni giro di `aggiorna-fitarco` (`inviaAvvisiSondaggi`): **sondaggio aperto** (solo la prima
        volta, non se nel frattempo è chiuso) a tutti i telefoni con `iscrizioni_push.sondaggi`, tranne chi l'ha
        aperto; **risposte** raccolte in un avviso solo per gara ("3 nuove risposte al sondaggio di …": a Mattia
        basta l'avviso, chi ha risposto lo vede nella scheda) agli amministratori con `iscrizioni_push.risposte`; le
        risposte degli amministratori non si contano. `imposta_avvisi` ha una versione con 5 parametri (quella
        vecchia a 3 resta per le app non aggiornate);
      - **3.5b ✅ app**: `gare/SezioneSondaggio.tsx` nella scheda gara, sotto "Gara". L'amministratore vede "Apri
        sondaggio" (solo gare con l'invito, future, non annullate; serve la rete: `servizio.apriSondaggio`, poi
        `aggiorna()`), poi "Chiudi sondaggio" / "Riapri sondaggio". Tutti: "Partecipi a questa gara?" con le
        `Scelte` **Partecipo / Non partecipo** (solo a sondaggio aperto e gara non passata), riga "Partecipano" con
        i nomi; l'amministratore vede anche "Non partecipano" e "Non hanno risposto" (gli atleti con l'accesso,
        `riepilogoSondaggio` in `packages/shared/src/sondaggi.ts`). Chi partecipa vede l'avviso verde "Partecipi a
        questa gara.". Negli elenchi delle gare future (Mattia, 15/11/2026, `statoSondaggioGara`, `useSondaggiPerMe`,
        `ListRow tono`): **giallo** "Sondaggio aperto: rispondi" (aperto, senza risposta), **verde** "Partecipi", **rosso**
        "Non partecipi" (anche a sondaggio chiuso; ruoli `status-warning`/`-success`/`-error`, fondo `-subtle`). La
        risposta si salva sul telefono (`gare/sondaggio.ts`, `da_inviare`) e la manda la sincronizzazione
        (`SCRIVIBILI`, `remoto.salvaRisposta`): se il server non la salva (sondaggio chiuso) la copia si toglie.
        Dexie versione 7 (`sondaggi`, `risposte_sondaggio`). Impostazioni → Notifiche: **"Sondaggi delle gare"**
        per tutti e **"Risposte ai sondaggi"** solo per l'amministratore (`Avvisi` ha 4 campi; `imposta_avvisi`
        con 5 parametri; le scelte salvate dalle versioni vecchie hanno i sondaggi accesi).
      - **3.5c ✅ turni** (Mattia, 15/11/2026: la gara si tira a turni). Migrazione `20261122120000_sondaggi_turni.sql`:
        `sondaggi.turni` (`'AAAA-MM-GG:mattina|pomeriggio'`, giorni della gara; vuoto = senza turni, scelti all'apertura,
        riaprire non li cambia) e `risposte_sondaggio.turno` (**uno solo**, per ora). `apri_sondaggio(gara, turni)` e
        `rispondi_sondaggio(…, p_turno)` controllano i turni; le versioni vecchie restano (un "Partecipo" senza turno
        lascia quello che c'era); anche il cambio di turno conta nell'avviso all'amministratore. App: "Apri sondaggio"
        → caselle "Turni della gara" (`turniPossibili`); l'atleta sceglie tra i turni ("Sabato mattina"…,
        `etichetteTurni`: con la data se un giorno della settimana si ripete) o "Non partecipo"; "Partecipano" diviso
        per turno (`partecipantiPerTurno`, più "Turno non indicato"); riga verde "Partecipi · Sabato mattina";
        gialla "Scegli il turno" se partecipi senza turno a un sondaggio aperto con i turni.
      - **3.5d ✅ "Modifica turni"** (Mattia, 15/11/2026: i sondaggi aperti prima dei turni): l'amministratore cambia i
        turni di un sondaggio di una gara non passata (`modifica_turni_sondaggio`, migrazione `20261123120000`, stessi
        controlli in `controlla_turni`); chi aveva un turno tolto resta "Partecipo" senza turno (gialla "Scegli il
        turno"), senza avviso di nuove risposte. App: riga "Modifica turni" nel sondaggio, caselle `SceltaTurni`
        partendo dai turni attuali.
4. **Tab Atleti**, due PR (piano approvato il 10/11/2026):
   1. elenco, scheda con record e storico ✅. Note:
      - elenco (`pagine/Atleti.tsx`): gli atleti **attivi con l'accesso** (link generato, anche se non sono ancora
        entrati: Mattia 10/11/2026), tu in cima con "Tu", poi per cognome; sotto il nome "Ricurvo · ultima gara
        31 ott". Il telefono sa chi ha il link grazie a `atleti.ha_accesso` (colonna calcolata da `utente_id`,
        migrazione `20261110130000`; `utente_id` non esce dal server);
      - scheda (`pagine/SchedaAtleta.tsx`, `/atleti/:id`): "Record personali" e "Storico gare"; logica pura in
        `packages/shared/src/atleti.ts`;
      - **record per prova, arco e distanza vera**: dai PDF (colonne "70m-1", "60m-1"…) con le gare composte
        divise in prove; per le gare vecchie senza PDF solo il totale e solo se la gara è a prova unica, con la
        distanza outdoor ricavata da divisione e classe (`distanzaOutdoor`: OL S/J 70, M/A 60, R 40, G 25; CO
        e AN/AI/LB S/J/M 50…; le combinazioni mai viste restano senza distanza e non contano). I DNF non
        contano; i **provvisori contano** con la scritta "provvisorio" (Mattia, 10/11/2026). Record a parità:
        il primo ottenuto. Indoor 25 m e outdoor 25 m (Giovanissimi) sono prove diverse (`indoor:25m` e
        `outdoor:25m`);
   2. andamento ✅ (`pagine/Andamento.tsx`, grafico in `componenti/GraficoAndamento.tsx`, logica in
      `packages/shared/src/andamento.ts`): nella scheda atleta, tra record e storico. Una **serie = una prova
      con un arco** (mai due prove o due archi nello stesso grafico: un solo asse, UI Top); si sceglie con i
      pulsanti "Prova e arco" (compaiono solo con più serie); serve almeno **due punteggi**, altrimenti la
      sezione non c'è. Tutta la carriera. Il punto si sceglie con tocco o tastiera e la sua descrizione
      compare sotto il grafico (di base l'ultimo); i **provvisori** hanno il punto vuoto e la scritta;
      "Mostra come tabella" dà gli stessi dati per chi non vede il grafico. "Media per anno" = anno
      solare, un decimale. Colori: `chart-1` per la linea, `chart-grid` per la griglia, testo sempre nei
      colori del testo (mai nel colore della serie).
   3. scheda per prova ✅ (Mattia, 10/11/2026): la scheda (`/atleti/:id`) ha solo i **pulsanti delle prove**
      (una prova con il suo arco, ordine dei record: `serieAtleta`, almeno un punteggio) e **"Tutte le gare"**
      (`/atleti/:id/gare`, lo storico completo anno per anno, anche le gare che non stanno in una prova). Ogni
      pulsante apre `/atleti/:id/prova/:serie` (`serie` = `idSerie` codificato, es. `indoor:18m|OL`): **record
      personale**, **andamento** (solo con almeno due punteggi) con la **tendina a scelta multipla degli anni**
      (`componenti/SceltaMultipla.tsx`: "Tutta la carriera" + un anno per riga; di base l'anno in corso o, se
      quest'anno non ci sono punteggi, il più recente; togliendo tutto si torna a tutta la carriera; il filtro vale
      solo per grafico e tabella), **media per anno** e **storico della prova anno per anno** (le gare composte
      con il punteggio della prova e "gara 25+18 m"). Logica in `packages/shared/src/andamento.ts`.
      **Freccia indietro**: chi apre una scheda gara le passa `state: { indietro: { label, href } }`
      (`leggiIndietro` in `navigazione.ts`, `ListRow` e `RigaGara` hanno `state`/`indietro`); la scheda gara
      torna lì (anche passando dai Risultati), altrimenti al tab Gare. Lo usano prova, tutte le gare,
      calendario e storico del tab Gare.
5. **Tab Classifica**, due PR (piano approvato il 10/11/2026):
   1. server ✅: tabella `classifiche_ranking` (una riga per classifica, con tutte le righe in `righe`, `letta_il` e
      `aggiornato_il`; i membri leggono, scrive solo `salva_classifica_ranking`), migrazione `20261110140000`.
      Lettura nazionale (`richiestaRanking` senza comitato); `ranking` è ora una lettura **pesante** (una per
      giro, cioè ogni 15 minuti: il lunedì le classifiche partono una alla volta); pianificazione in
      `_shared/aggiornamento/classifica.ts` (nostre mancanti subito, lunedì dalle 10 anche quelle già scaricate);
      **ordine** dall'1/1/2027 (`letturaClassifica`): prima le classifiche di stagione, a parità quelle dei nostri
      atleti. Motivo: il lunedì Fitarco blocca quasi sempre (403) durante le 48 letture, circa una volta ogni 28,
      e il rischio non cala andando più piano; le classifiche fuori stagione non cambiano quasi mai;
      sentinella `controllaRanking` (i conti devono tornare con "Numero totale", niente classifica vuota o
      dimezzata); funzione `aggiorna-classifica` per il pulsante (solo membri, **6 ore** per la stessa classifica,
      tetto di 10 letture all'ora per tutti, pausa se Fitarco non risponde; risposte 200/400/403/429/502/503
      con `riprovaDopo`). Una combinazione senza atleti si salva vuota. Pubblicazione:
      `npx supabase functions deploy aggiorna-classifica --use-api` e `… aggiorna-fitarco …`.
      La vecchia tabella `ranking` e `salva_ranking` sono state **tolte** l'11/11/2026 (migrazione `20261117120000`,
      Dexie versione 5 la toglie dal telefono, la sincronizzazione non la chiede più);
   2. app ✅ (`pagine/Classifica.tsx`, `pagine/ClassificaCompleta.tsx`, dati in `classifica/dati.ts`):
      - tab: "La tua posizione" in primo piano (una riga per classifica in cui compari: posto, punti, le due
        gare; funzione `mie_classifiche(matricola)`, migrazione `20261110150000`, restituisce solo la tua riga) e
        "Cerca una classifica" con filtri come sul sito (tipo, arco, classe, genere, regione); i filtri partono
        dalla tua classifica;
      - `/classifica/:tipo/:divisione/:classe/:genere` (`?regione=umbria`, `?mia=1`): tutti gli atleti, 50 alla
        volta, posizione nazionale, punti, società e le due gare; ricerca per nome o società; "Umbria" = società
        con codice che inizia per 11 (il numero del comitato); le nostre società evidenziate, tu con "· Tu";
        "Vai alla mia posizione"; l'elenco parte **sempre dal 1°** e, aperto dalla tua posizione, arriva fino a te
        e a 3 posti sotto (Mattia, 10/11/2026; niente "Torna all'inizio", resta "Mostra altri 50"); pulsante "Aggiorna" (rifiuti spiegati con l'ora per riprovare);
      - **cercare legge solo il nostro database** (`classifiche_ranking`), mai Fitarco. La classifica non
        scaricata dice "Questa classifica non è ancora scaricata" e offre "Scarica da Fitarco" (stessa funzione
        del pulsante Aggiorna);
      - offline: la copia di ogni classifica aperta e le tue posizioni restano nel database del telefono (Dexie
        versione 2: `classifiche_ranking` e `mie_posizioni`, svuotate all'uscita); all'apertura con rete si
        legge prima solo `aggiornato_il` (pochi byte) e si riscarica la classifica (~150 KB) solo se è cambiata.
      - nuovi componenti `Select` e `Scelte` (gruppo di scelte alternative). Nei test del browser Supabase è
        simulato anche per classifiche, `mie_classifiche` e `aggiorna-classifica`.
6. **Tab Allenamento**, una PR per passo (piano approvato l'11/11/2026):
   1. settimana e sincronizzazione nei due sensi ✅. Note:
      - tabella `allenamento_giorni` (una riga per atleta e giorno: `programma`, `fatto`, `frecce_libere`, `nota`,
        `modificato_il`, `aggiornato_il`), migrazione `20261111120000`. **Privata**: la legge solo l'atleta, nemmeno
        l'amministratore; chi può accedere lo decide `allenamento_accessibile(atleta)` (oggi solo l'atleta: il futuro
        allenatore si aggiunge lì, senza toccare tabelle e app). Nessuna scrittura diretta: si salva con
        `salva_allenamento_giorno`, che fa **vincere la modifica più recente** (`modificato_il`, ora del telefono;
        a parità resta quella del server) e restituisce la riga che vale;
      - sincronizzazione **nei due sensi** (`sync/motore.ts`): prima `inviaModifiche` (le righe con `da_inviare: 1`
        nel database del telefono, una alla volta; la risposta del server sostituisce la copia, salvo modifiche
        arrivate nel frattempo), poi lo scarico delle novità. Una riga con modifiche non inviate non si
        sovrascrive mai con quella del server; un invio fallito non ferma gli altri e l'errore si segnala dopo lo
        scarico; il telefono fermo da molto con modifiche in sospeso non riparte da zero. Dexie versione 3.
        `Sincronizzazione.modificato()` fa partire la sincronizzazione dopo una modifica (o appena finito il giro
        in corso). All'uscita dall'app, con modifiche non inviate, Impostazioni avvisa che si perdono (dal
        24/12/2026 quelle di ogni tipo, non solo i giorni: `contaDaInviare`);
      - app: `pagine/Allenamento.tsx` (settimana: scorri avanti e indietro, riepilogo, "Copia la settimana
        scorsa" = solo i programmi, senza sovrascrivere) e `pagine/GiornoAllenamento.tsx` (`/allenamento/AAAA-MM-GG`:
        ogni modifica si salva subito sul telefono e si invia dopo 1,5 s; "Salvato" / "Si invia appena c'è la rete");
        logica pura in `packages/shared/src/allenamento.ts` (`riepilogoSettimana` accetta già le frecce delle
        simulazioni: arriveranno con il segnapunti); nuovi componenti `Textarea` e `Checkbox`;
   2. diario: **saltato** (Mattia, 11/11/2026): basta la nota libera facoltativa di ogni giorno;
   3. segnapunti (simulazioni di gara), in tre PR:
      - **6.3a-1 ✅** gare a bersaglio con tastierino. **Regole** (Mattia, 11/11/2026, solo formati ufficiali):
        *indoor* (18 m, 25 m, 25+18) 3 frecce a volée, 20 volée = 60 frecce per prova, 2 parziali da 30, bersaglio
        singolo (10…1, M) o trispot (10…6, M), **niente X**, in fondo si contano **10 e 9** (anche compound, nudo,
        olimpico); *outdoor* (70, 60 o 50 m; doppio = due prove) 6 frecce a volée, 12 volée = 72 frecce per prova,
        2 parziali da 36, 122 cm (X, 10…1, M) o 80 cm ridotto (X, 10…5, M), si contano **10+X e X**; X = 10 punti,
        M = 0; 25+18 = prima 25 m poi 18 m. Logica pura in `packages/shared/src/segnapunti.ts`.
        Tabella `simulazioni` (migrazione `20261112120000`): una riga per simulazione con **tutte le frecce**
        (`'X','10'…'1','M'`), formato, distanza, bersaglio; volée, prove, parziali, totali e conteggi si
        **ricalcolano** dalle frecce. Privata come l'allenamento (`allenamento_accessibile`), nessuna scrittura
        diretta: `salva_simulazione` fa vincere la modifica più recente, una simulazione non passa mai da un atleta
        a un altro; "cancellata" = `eliminata: true` (la riga resta, così lo sanno tutti i telefoni).
        Sincronizzazione nei due sensi **generalizzata** (`SCRIVIBILI` in `sync/motore.ts`: allenamento_giorni e
        simulazioni; Dexie versione 4); `conclusa` segue le frecce (vera a gara completa).
        App: dal giorno "Nuova simulazione" (`/allenamento/:giorno/nuova`: gara, distanza, bersaglio) poi
        `/allenamento/:giorno/simulazione/:id`: volée in corso, **tastierino** (tasti con i colori del bersaglio,
        sempre col numero scritto), "Annulla ultima freccia", **correzione** di qualunque freccia (tocco sulla freccia,
        poi il valore giusto), riepilogo (punteggio, parziali, conteggi, media) ed elenco delle volée con
        progressivo, cancellazione con conferma. Le frecce delle simulazioni si **sommano da sole** al giorno e
        alla settimana (libere + in gara, senza doppi conteggi). L'area sopra il tastierino ha sempre due righe:
        il tastierino non si sposta mentre si tocca;
      - **6.3a-2a ✅** **timer facoltativo** della volée e **note per volée**:
        - timer (`componenti/TimerVolee.tsx`, suoni in `allenamento/suoni.ts`, logica pura in
          `packages/shared/src/timer.ts`): "Avvia timer" → 1 fischio → 10 secondi per andare in linea (rosso,
          "Preparazione") → 1 fischio e parte il tempo di tiro (indoor 2 minuti, outdoor 4 minuti, verde, "Tiro") →
          a 30 secondi dalla fine giallo ("Ultimi 30 secondi") con un breve avviso sonoro (due bip più bassi,
          diversi dal fischio) → a tempo scaduto 2 fischi ("Tempo scaduto"). **Sempre facoltativo** (volée per
          volée), si può fermare prima, i tasti restano utilizzabili, funziona offline (suoni generati dal telefono
          con Web Audio, più vibrazione); il tempo si legge dall'orologio (non "deriva") e, se il telefono resta
          fermo, i suoni saltati arrivano tutti in ordine; chiede il blocco dello schermo dove possibile. Le fasi si
          distinguono anche dalla scritta grande, non solo dal colore (verificato con axe nei 3 temi);
        - note: colonna `simulazioni.note` (oggetto `{ "indice volée da 0": "testo" }`, migrazione
          `20261113120000`), la chiave conta le volée su tutta la simulazione (nel 25+18 la prima dei 18 m è la 20).
          `salva_simulazione` ha il parametro `p_note` (se manca o è null le note restano: le versioni vecchie
          dell'app non le cancellano). Nella pagina: "Nota della volée N" per quella in corso e, nell'elenco,
          "Aggiungi/Modifica" per ogni volée;
      - **6.3a-2b ✅** **tocco sul bersaglio con lente** (`componenti/BersaglioTocco.tsx`, geometria pura in
        `packages/shared/src/bersaglio.ts`). Scelta "Come segni le frecce": **Tastierino** o **Bersaglio** (il
        telefono si ricorda l'ultima, `localStorage` `arco.segnapunti.modo`); si possono mischiare. Sul bersaglio si
        **tiene premuto e si trascina**: la **lente d'ingrandimento** sopra il bersaglio (area sempre riservata, il
        bersaglio non si sposta sotto il dito) mostra dove cade la freccia e che valore ha; alzando il dito si
        segna; un tocco veloce segna subito. Le **posizioni** sono normalizzate ([x, y]: centro 0,0, bordo
        esterno 1, y verso il basso; massimo 2 dal centro) e si salvano insieme alle frecce (`simulazioni.posizioni`,
        una per freccia, `null` col tastierino; migrazione `20261114120000`). **Anelli** tutti della stessa
        larghezza: singolo 10 anelli; trispot 5 (10…6); 122 cm 10 anelli + X (metà del 10); 80 cm 6 anelli (10…5)
        + X. **Compound indoor** (`simulazioni.compound`, casella in "Nuova simulazione"): il 10 vale solo la metà
        interna dell'anello, il resto vale 9 (conta solo toccando il bersaglio; col tastierino si segna il valore
        a mano). Si corregge una freccia toccandola e poi toccando di nuovo il bersaglio (cambia anche la
        posizione). Nel riepilogo, "Dove sono arrivate le frecce": bersaglio di sola lettura con tutti i punti (uno
        per prova nel 25+18 e nel doppio), solo se c'è almeno una posizione. `salva_simulazione` ha `p_posizioni` e
        `p_compound` (null = restano com'erano). **Elenco delle volée**: da tabella a elenco (`ol`) perché su
        telefono la colonna delle frecce si spezzava in verticale. Alternativa da tastiera: il tastierino (il
        bersaglio è `role="img"`);
      - **6.3b ✅** campagna e 3D, con confronto tra le medie. **Regole** (Mattia, 15/11/2026): si tira per
        **piazzola**, **3 frecce a piazzola**, solo tastierino (niente tocco sul bersaglio) e **niente timer**.
        *Campagna* (Hunter & Field): punteggi **6…1** e M; **12+12** = 24 piazzole = 72 frecce, **24+24** = 48
        piazzole = 144 frecce, una prova sola (il 24+24 non si divide); in fondo si contano **6 e 5**; i due
        parziali sono le due metà (12+12: 36 + 36; 24+24: 72 + 72). *3D*: 24 piazzole = 72 frecce, punteggi
        **11, 10, 8, 5** e M (zero); in fondo si contano **11 e 10**. Se un giorno cambiano (es. il 3D con meno
        frecce per piazzola) basta cambiare le costanti `PROVA_CAMPAGNA_12`, `PROVA_CAMPAGNA_24` e `PROVA_3D` in
        `packages/shared/src/segnapunti.ts` (e il tetto di frecce in una nuova migrazione).
        Migrazione `20261115120000_simulazioni_campagna_3d.sql`: cambiano solo i vincoli (formati `12+12`,
        `24+24`, `3d`; bersagli `campagna` e `3d`, senza distanza; valori e numero di frecce per bersaglio);
        `salva_simulazione` e le colonne restano uguali, quindi le app vecchie non si rompono.
        Nel codice: `Bersaglio` ora include `campagna` e `3d`; `BersaglioConAnelli` (singolo, trispot, 122, 80)
        è l'unico che si può toccare (`eBersaglioConAnelli`); `Prova.distanza` è `null` per campagna e 3D;
        `eAPiazzole`/`haTimer`/`unitaDiTiro` (volée o piazzola, con il plurale) guidano i testi dell'app.
        **Confronto con le gare** (`packages/shared/src/confronto.ts`, `pagine/ConfrontoMedie.tsx`, dentro il
        riepilogo): una riga per prova (il 25+18 ne ha due) con la **media per freccia** (due decimali) di
        questa simulazione, delle **altre simulazioni** dello stesso tipo (stesso formato, distanza, bersaglio e
        compound; solo prove tirate fino in fondo, mai le cancellate né quella in corso) e delle **ultime 5 gare**
        della stessa prova con **un solo arco** (il compound se la simulazione è compound, altrimenti l'arco
        dell'ultima gara). Per le gare il numero di frecce è quello del formato della simulazione. Non compare
        se non c'è niente con cui confrontare. Tutto dai dati del telefono, anche offline.
      - **6.3c ✅** pagina della simulazione più semplice (Mattia, 11/11/2026): titolo con la sola gara ("18 m", senza
        il bersaglio); **"Avvia timer" accanto al titolo** (`useTimerVolee` in `componenti/useTimerVolee.ts`,
        `PulsanteTimer` nell'intestazione, `PannelloTimer` sotto quando va); tolti i testi di spiegazione (timer,
        bersaglio, "Bersaglio con le frecce segnate") e la nota della volée in corso (le note si scrivono
        dall'elenco delle volée). **Bersaglio**: anelli grandi come prima, ma attorno solo l'**anello della mancata**
        largo come un anello (`raggioMancata`), non più il quadrato; fuori dal cerchio il tocco non segna niente e
        la pagina si scorre (`clip-path: circle` e controllo della distanza); le frecce vecchie più lontane si
        disegnano sul bordo. **Ordine**: volée in corso, scelta tastierino/bersaglio, "Annulla ultima freccia",
        **elenco delle volée**, **riepilogo** (con il confronto), in fondo **"Dove sono arrivate le frecce"**.
7. **Ruolo allenatore**, tre PR (piano approvato l'11/11/2026). L'allenatore è un **atleta con in più il ruolo**
   (`atleti.allenatore`, lo dà o lo toglie l'amministratore); sceglie **da solo** chi seguire (Impostazioni →
   "Atleti che segui"); ha un **quinto tab "I miei atleti"**; degli atleti seguiti **vede tutto** l'allenamento
   (anche le simulazioni, in sola lettura) e **scrive solo il programma** (tutti e due lo possono cambiare; si vede
   chi l'ha modificato per ultimo); può **copiare il programma della settimana su altri atleti** (i giorni già
   scritti si sostituiscono solo se lo si conferma); l'atleta vede **"Ti seguono: …"** e riceve una **notifica** solo
   lui quando l'allenatore cambia il suo programma. L'amministratore senza ruolo non vede niente (per le prove
   Mattia ha anche il ruolo, poi lo toglierà).
   1. server ✅: migrazione `20261118120000_allenatore.sql`. Tabella `allenatori_atleti` (allenatore, atleta,
      `aggiornato_il`, traccia delle eliminazioni: si sincronizza); si segue o si smette con `segui_atleta` (solo
      allenatori attivi, mai sé stessi); la vedono l'allenatore e l'atleta seguito. `allenamento_accessibile` =
      l'atleta **o** un allenatore (con il ruolo) che lo segue; `allenamento_proprio` = solo l'atleta (lo usa
      `salva_simulazione`: le simulazioni le scrive solo l'atleta). Il **programma ha la sua data e il suo autore**
      (`programma_modificato_il`, `programma_modificato_da`): `salva_allenamento_giorno` ha `p_programma_modificato_il`
      (facoltativo); l'allenatore cambia solo il programma; le app vecchie (senza quella data) non sovrascrivono mai
      il programma dell'allenatore; un giorno creato dall'allenatore ha `modificato_il` al 1970, così ogni modifica
      dell'atleta vince. Tolto il ruolo (o disattivato l'atleta) l'allenatore smette di seguire tutti (trigger
      `allenatore_tolto`). Test in `supabase/tests/database/allenatore.test.sql`.
   2. app ✅: quinto tab **"I miei atleti"** (`pagine/MieiAtleti.tsx`, `/allenatore`, solo con il ruolo: `destinazioniPer` in
      `navigazione.ts`, `useSonoAllenatore` dai dati sincronizzati) con gli atleti seguiti; `/allenatore/:atleta` è la
      stessa settimana dell'atleta (`SettimanaAllenamento`), `/allenatore/:atleta/:giorno` lo stesso giorno
      (`GiornoAllenamento`: l'allenatore scrive solo il programma, "fatto", frecce e nota li vede in "Segnato
      dall'atleta") e le simulazioni **solo da guardare** (`SimulazioneAtleta` con `solaLettura`). Sotto il programma
      "Programma scritto da te / dall'atleta / da X (allenatore)"; nella settimana "scritto dall'atleta" o "scritto
      da X" quando non l'ha scritto chi guarda (`allenatore/autore.ts`). **"Copia il programma su…"**
      (`copiaProgrammaSuAtleti`, logica `programmiDaCopiare`): gli atleti seguiti da spuntare e "Sostituisci anche i
      giorni che hanno già un programma". Impostazioni: **"Atleti che segui"** (spunte, serve la rete:
      `servizio.seguiAtleta` → `segui_atleta`; la spunta si vede subito) e **"Ti seguono: …"**; Amministrazione: casella
      **"Allenatore"** nella scheda dell'atleta (`servizio.impostaAllenatore`). Sincronizzazione: tabella
      `allenatori_atleti` e colonna `atleti.allenatore`, Dexie versione 6; `salvaGiorno` tiene data e autore del
      programma (`programma_modificato_il`, `programma_modificato_da`) e manda `p_programma_modificato_il`.
      La sincronizzazione smette di scrivere sul telefono quando la schermata si chiude (`fermato` di `sincronizza`):
      toglie anche i test "ballerini" dove una sincronizzazione del test prima scriveva dopo la pulizia.
   3. avviso all'atleta ✅ (migrazione `20261119120000_avvisi_programma.sql`): quando un allenatore cambia il programma
      (trigger su `allenamento_giorni`, solo se `programma_modificato_da` non è l'atleta) si mette in coda **un avviso per
      atleta, allenatore e settimana** (`avvisi_programma`; tante modifiche di fila = un avviso). Parte alla fine di
      un giro di `aggiorna-fitarco` (`inviaAvvisiProgramma` in `_shared/aggiornamento/notifiche.ts`) quando dall'ultima
      modifica sono passati **10 minuti**, **solo ai telefoni di quell'atleta**: "Mattia Rossi ha aggiornato il tuo
      programma della settimana 16–22 nov. Tocca per vederlo." (apre `/allenamento?settimana=…`); stesse regole degli
      inviti (2 giorni di validità, telefoni scaduti tolti). Ogni telefono sceglie i suoi avvisi: colonne
      `iscrizioni_push.inviti` e `.programma` (di base tutti e due), `imposta_avvisi`; gli inviti partono solo ai
      telefoni con `inviti`. App: in Impostazioni → Notifiche l'interruttore **"Programma dell'allenatore"** (solo per
      chi ha un allenatore) accanto a "Nuovi inviti"; il telefono resta registrato finché un avviso è acceso
      (`useNotifiche`, scelta ricordata in `localStorage` `arco.avvisi`).
8. **Ruolo tecnico regionale** (Mattia, 15/11/2026), tre PR. Si dà come il ruolo allenatore (`atleti.tecnico_regionale`,
   solo l'amministratore). Chi ce l'ha vede nel **tab Classifica** la sezione **"Coppa delle Regioni"**: solo da guardare,
   nessuna azione. Categorie della Coppa Italia delle Regioni (regolamento 2024, il più recente trovato; confermate dai
   PDF di Venaria 2025): **Targa** Olimpico e Compound × Senior, Junior, Allievi, Ragazzi (**niente Master**); **Campagna**
   Nudo, Olimpico e Compound × Senior, Junior, Master; tutte M e F = **34 classifiche** (`CLASSIFICHE_COPPA_REGIONI` in
   `_shared/aggiornamento/classifica.ts`, con la distanza della Targa: Olimpico S/J 70, A 60, R 40; Compound 50).
   Niente controllo di chi è "già occupato" né esclusioni (Mattia).
   1. server ✅: migrazione `20261121120000_tecnico_regionale.sql`; finché c'è un tecnico regionale attivo, `combinazioni`
      (motore) aggiunge le 34 classifiche a quelle dei nostri atleti: si scaricano se mancano e si rileggono il lunedì
      dalle 10 (una lettura pesante per giro);
   2. Worker: **il lunedì ogni 5 minuti** (7:00–22:45), gli altri giorni ogni 15 (le notifiche ogni minuto);
   3. app ✅ (`pagine/CoppaRegioni.tsx`, `/classifica/coppa-regioni`, riga "Coppa delle Regioni" nel tab per chi ha il
      ruolo, `useSonoTecnicoRegionale`; casella in Amministrazione): elenco delle 34 classifiche (tipo, arco, classe
      con distanza, genere); toccando si apre la classifica
      esistente con `?regione=umbria`.
9. **In futuro**: smartwatch (servirebbe un'app nativa: valutare Capacitor sulla stessa web app).

## Design system

L'interfaccia segue il design system **"UI Top"**, salvato come artefatto nell'account di Mattia:
https://claude.ai/artifact/BEUsaG1jRRShkG7r6DdHXN (all'interno si chiama "UI Constitution": è la stessa cosa).

Se non riesci ad aprirlo, chiedi a Mattia di esportarne token e linee guida (sezione *Files*) nella repo
sotto `design-system/`. Punti chiave da rispettare:
- Una schermata = un compito; mostrare solo l'informazione che serve ora, il resto nel dettaglio.
- Ordine di priorità: comprensione, accessibilità, efficienza, gerarchia, continuità degli stati, identità, rifinitura, decorazione.
- Temi: **chiaro, scuro e alto contrasto** (utile al sole sul campo), scelta manuale nelle impostazioni.
  Usare i **ruoli dei token**, mai colori fissi. I colori del bersaglio diventano token del progetto (`target-*`).
- Testo con contrasto 4.5:1 (3:1 testo grande, bordi e icone); target touch comodi (`control-touch`, 48 px).
- Inserimento ripetitivo pensato per la velocità: vedi il componente `RapidEntry` (→ segnapunti).
- Grafici: mai due assi di valori; serie `chart-1`…`chart-5` etichettate direttamente.

## Come lavorare

- Prima di modifiche grandi, proponi un piano breve e aspetta l'ok. Niente codice senza il via di Mattia.
- Commit piccoli, messaggi in italiano. Non pushare segreti o dati personali (niente matricole o risultati nella repo).
- Ambiente di Mattia: Windows, app desktop Claude (scheda Code), Git e Node.js LTS installati; prova l'app sul
  telefono aprendo un link (stessa rete Wi-Fi del PC durante lo sviluppo).

## PDF dei risultati solo se è cambiato (29/11/2026, PR 3 delle ottimizzazioni)

- Verifica (una sola richiesta, curl standard): il sito dei PDF risponde con `ETag` e `Last-Modified`.
- `scarica(url, condizioni)` manda `If-None-Match` / `If-Modified-Since` (intestazioni di cache standard, niente
  "da browser"); 304 = `{ ok: true, invariato: true }`. Colonne nuove in `gare`: `etag_risultati`,
  `modificato_risultati`, scritte dopo `salvaClassifica` (con `aggiornaGara`, non nella funzione del database).
- `risultati()`: le condizioni si mandano solo se la classifica è già salvata. Con 304 e gara diventata definitiva si
  cambia solo il segno `provvisoria` (`segnaClassificaProvvisoria`). Un PDF anomalo non salva le condizioni.
- La cache in memoria di `leggi()` (10 minuti) è stata tolta: il client nasce a ogni chiamata delle funzioni e in un
  giro ogni lettura ha una richiesta diversa, quindi non serviva mai.

## Sincronizzazione in una sola richiesta (29/11/2026, PR 2 delle ottimizzazioni)

- Prima: 11 richieste per giro (una per tabella più le eliminazioni) e pagine per **posizione** (`range`). Errore raro:
  se tra una pagina e l'altra il server eliminava o sostituiva righe (`salva_classifica`), le righe dopo scivolavano
  indietro e qualcuna veniva saltata per sempre (con più di 1.000 righe da scaricare). Riprodotto dal test "non salta
  righe…" in `sync/motore.test.ts`.
- Ora: funzione del database `cambiamenti(p_cursori, p_eliminazione, p_limite)`, `security invoker` (valgono le
  regole di accesso di chi chiama) e `stable` (tutte le letture vedono lo stesso istante). Pagine per **chiave**:
  "dopo l'ultima riga ricevuta", confronto `(aggiornato_il, chiave…) > (…)`; serve la chiave completa perché le righe
  di una classifica salvata insieme hanno lo stesso `aggiornato_il`. Limite di 2.000 righe per risposta (eliminazioni
  comprese), poi `altro: true` e il telefono richiama. Un giro senza novità = 1 richiesta.
- Le eliminazioni vengono **prima** delle righe e, se superano il limite, la risposta ha solo quelle: così una riga
  eliminata e riscritta arriva sempre dopo la sua eliminazione. Primo giro: `p_eliminazione` null, il server dice solo
  fin dove arriva il registro.
- Segnalibri sul telefono: invariati (`cursore:<tabella>` = istante dell'ultima riga, ms). All'inizio di un giro si
  chiede `{ dal: istante − 2 minuti }`; tra le pagine dello stesso giro si rimanda il cursore del server così com'è
  (precisione al microsecondo). Un telefono aggiornato quindi non riparte da zero. Ogni risposta si scrive in una
  transazione Dexie (eliminazioni, righe, segnalibri).
- Degli atleti escono solo le colonne di `TABELLE` (mai `utente_id`). Nuovi indici `(aggiornato_il, chiave…)` su
  tutte le tabelle; tolti quelli su solo `aggiornato_il` (il nuovo comincia con la stessa colonna).
- Le letture dirette delle tabelle restano per le app non ancora aggiornate.
- Test: con l'orologio finto di Vitest `setImmediate` deve restare vero (lo usa fake-indexeddb), altrimenti le
  transazioni di Dexie si chiudono prima del tempo (`PrematureCommitError`).
- Rimasto com'era (da valutare): le eliminazioni si leggono per `id` crescente; un `id` preso da una transazione
  che finisce dopo una più recente potrebbe sfuggire (raro: le eliminazioni le fa quasi solo il server, una alla volta).

## Ottimizzazioni, PR 4: notifiche solo quando c'è qualcosa da mandare (29/11/2026)

Prima il Worker chiamava `aggiorna-fitarco` con `{"azione":"notifiche"}` ogni minuto, anche a code vuote (~960
chiamate al giorno). Ora tra un giro e l'altro chiede prima al database `avvisi_pronti()` (risponde solo sì/no,
con la chiave pubblica: segreto `CHIAVE_PUBBLICA` del Worker) e chiama la funzione solo se c'è un invito o un avviso
di sondaggio in coda, o un avviso del programma fermo da almeno 10 minuti. Se la domanda non riesce (chiave mancante,
errore, rete) chiama la funzione come prima: nessun avviso può arrivare più tardi. Scartato pg_cron + pg_net: due
estensioni in più e la chiave della funzione da salvare a mano in Vault, per lo stesso risultato. La regola dei 10
minuti è scritta due volte (`ATTESA_AVVISO_PROGRAMMA_MS` e `avvisi_pronti()`): se cambia, cambiarla in tutti e due.

## Pulizia (PR 5, 29/11/2026)

- **Data italiana**: una sola `dataItaliana` in `supabase/functions/_shared/date.ts` (giorno, giorno della settimana, ora);
  la usano il motore, le tre funzioni e il Worker (che la importa: wrangler la include nel pacchetto).
- **motore.ts** diviso in `archivio.ts` (tipi e stato), `letture.ts` (le singole letture), `giro.ts` (il giro);
  `motore.ts` le riesporta, `index.ts` non cambia.
- **Versione minima dell'app**: tabella `configurazione` (`versione_minima`, di base `0.0.0`); `cambiamenti` la
  restituisce (la vecchia diventa `cambiamenti_dati`, interna). Se `__VERSIONE_APP__` è più vecchia, `Shell` cerca
  l'aggiornamento del service worker e ricarica da sola. Per alzarla: `update public.configurazione set valore =
  '0.2.0' where chiave = 'versione_minima'`. Serve a togliere **almeno 2 settimane dopo** le versioni vecchie delle
  funzioni del database (`apri_sondaggio(text)`, `rispondi_sondaggio` a 3 parametri, `imposta_avvisi` a 3, …), in una PR a parte.

## Orologio, PR 4: regole dei formati per gli orologi (29/11/2026)

`packages/shared/generati/formati-orologio.json` si genera da `segnapunti.ts` (`npm run formati:orologio`; il
controllo è in `npm run check`) con `packages/shared/src/formati-orologio.ts`, senza regole nuove. Garmin e Wear OS
lo leggono come risorsa: non va scritto a mano (è escluso da Prettier). Etichette corte per schermi da 176 px:
nell'outdoor "Round" e "Doppio round", poi `distanze` dà il nome con la distanza scelta ("Doppio 60 m"). Le prove
senza `distanza` usano quella scelta (outdoor) o non ne hanno (campagna e 3D); niente `null` nel file.

## Orologio, PR 1: server (29/11/2026)

- Il database tiene solo l'impronta del segreto (sha256 del testo UTF-8, esadecimale minuscolo); `orologi` e
  `frecce_orologio` si usano solo con le funzioni. `orologio_di` controlla il segreto (riusarla).
- `padrone = 'orologio'` solo finché non è conclusa (vincolo): poi passa al telefono, così una correzione che la fa
  tornare "non conclusa" non la blocca.
- `conclusa` ed `eliminata` si possono solo accendere; formato e giorno solo alla nascita. `conclusa` va mandata con
  le ultime frecce: dopo non si accetta niente di nuovo, ma rimandare le stesse cose è "accettata".
- Un valore non ammesso o un indice doppio fa fallire tutta la richiesta: l'orologio manda **una simulazione per
  richiesta** e non ripete all'infinito quella che fallisce sempre.

## Orologio, PR 2: collegare l'orologio dalla web app (29/11/2026)

- Pagina propria `/impostazioni/orologio` (riga in Impostazioni, già lunga): codice di 6 caratteri, elenco, "Scollega"
  con conferma.
- Solo online, niente copia Dexie: tre metodi in `ServizioAccesso` sopra `conferma_orologio`, `miei_orologi`,
  `scollega_orologio`. Senza rete l'elenco già arrivato resta, i pulsanti si disattivano.
- Il codice si ripulisce sul telefono (`pulisciCodiceOrologio`). Link allo store: "in arrivo" fino alla PR 8.

## Orologio, PR 3: simulazione "In corso sull'orologio" (29/11/2026)

- Sola lettura per tutti finché `padrone = 'orologio'`: niente tastierino, correzioni, note, timer e nemmeno
  "Elimina" (il server ignorerebbe la modifica e la riga tornerebbe).
- Il giro ogni 30 secondi vale anche per l'allenatore che guarda; "Continua sul telefono" è solo dell'atleta.
- Dopo `prendi_simulazione` il telefono tiene subito la riga restituita (padrone e frecce insieme), poi sincronizza:
  non si sblocca mai con frecce vecchie, che sovrascriverebbero quelle arrivate dall'orologio.

## Orologio, PR 9: sessioni del contafrecce (29/11/2026)

- `sessioni_frecce` a parte da `frecce_libere`: orologio e telefono non si sovrascrivono mai. La scrive solo
  `orologio_invia_sessioni` (funzione nuova: `orologio_invia` resta com'è), il telefono la legge soltanto.
- Per `id` vince tutta la riga con `modificato_il` più recente, `eliminata` compresa; date future e id di un altro
  atleta sono rifiutati, valori non ammessi fanno fallire la richiesta (come nella PR 1).
- La tabella è in fondo a `cambiamenti_dati` (la funzione con l'elenco): le app vecchie la ignorano.
- In app: "40 + 120 dall'orologio" nel giorno e nel riepilogo; totali e giorni allenati le contano.

## Orologio, PR 5: app Garmin, base e collegamento (29/11/2026)

- Per tutti gli orologi da polso con Connect IQ 3.4 o più (deciso con Mattia, non solo l'Instinct 2X): comandi con
  `BehaviorDelegate` (tasti e touch), schermate che si adattano a forma, misura e colori (bianco su nero).
- Una sola schermata che cambia con la fase (`Collegamento`: preparo, codice, collegato, errore); logica separata
  dalla rete e dalla memoria, così i test usano un server e un archivio finti.
- Segreto = 32 byte casuali in esadecimale; da collegato si entra subito anche senza rete e intanto si chiede
  `orologio_stato`: se l'atleta l'ha scollegato dall'app, l'orologio riparte da solo con un segreto nuovo.
- `orologio_nuovo` risponde con una stringa JSON da sola, che Connect IQ rifiuta: si legge come testo.
- Niente build in CI: SDK e dispositivi richiedono l'account Garmin e la chiave sviluppatore.

## Orologio, PR 6: segnapunti sull'orologio (29/11/2026)

- BACK cancella l'ultima freccia (con domanda) perché è l'unico tasto libero; si esce tenendo premuto UP.
- Il valore parte da quello della freccia prima; la volée finita resta in vista fino alla freccia dopo.
- La copia in `Application.Storage` è la sola: app e servizio in background non si sovrascrivono.
- Una richiesta con errore del database mette da parte la simulazione (niente tentativi a vuoto); "presa dal
  telefono" o "conclusa" la tolgono dall'orologio. Scollegando, le frecce non inviate si perdono (con avviso).
- In background l'app andava in "Out Of Memory": frecce salvate come numeri, 6 per richiesta, stato dell'invio
  in una chiave piccola. Non si manda `conclusa`: "Fine" e riepilogo sono la PR 7.

## Orologio, PR 7: riepiloghi, vibrazioni e "Fine" (30/11/2026)

- "Fine" (menu del segnapunti, o conferma a gara completa) vale anche con frecce mancanti, con domanda che lo dice.
  `conclusa: true` parte con le ultime frecce o dopo; la simulazione resta sull'orologio finché il server non l'ha.
- "Nuova simulazione" con una aperta chiede "Fine e nuova" o "Lascia aperta" (scelta nostra: lasciata aperta
  sull'orologio non si riprende più). La chiusura avviene solo quando la nuova nasce, non tornando indietro.
- "Continua la simulazione?" sta nella schermata principale, non in una finestra di sistema: conferma = sì.
- "Da inviare" sul segnapunti conta solo le volée finite; il riepilogo di fine volée dura 2,5 s e non segna frecce.
- I conteggi si leggono dal JSON dei formati solo al momento di "Fine"; i test usano gli esempi della web app.
- In background cancellare una simulazione tenendone la copia dava "Out Of Memory": prima si lascia la copia.

## Orologio, PR 8: pronto per il Connect IQ Store (30/11/2026)

- Claude prepara testi, icone, pacchetto e guida (`apps/garmin/store/`); accessi, caricamenti e pubblicazione: Mattia.
- La beta per Garmin è un'altra app: `garmin.ps1 pacchetto -Beta` usa un secondo identificativo, con copie
  temporanee di manifest e progetto (il compilatore non lascia cambiare il manifest da un secondo file).
- Un'icona PNG per taglia, disegnata da `icone.mjs` senza dipendenze (un SVG veniva ridimensionato come il PNG).
- La nota sui dati (richiesta dalle regole Garmin) sta nella descrizione dello store: niente pagina a parte.
- Nella web app l'indirizzo dello store è `LINK_STORE_GARMIN`: finché è `null` resta "in arrivo".

## Orologio, PR 10: contafrecce e riquadro rapido (30/11/2026)

- Contafrecce: la sessione si riprende nello stesso giorno (il giorno dopo si chiude); parte ogni 10 tocchi,
  uscendo e chiudendo. Su un touch il tocco apre la pausa (come "conferma"), si conta scorrendo.
- "Oggi N frecce" viene da un conto a parte sull'orologio (le frecce già mandate escono dalla memoria).
- Riquadro: glance dell'app dove c'è. Sull'Instinct 2X (API 3.4) servirebbe un'altra app che non potrebbe leggere
  i dati di questa: niente riquadro, il numero sta nella schermata principale.
- La prima versione dava "Out Of Memory" in background: sessione salvata già come riga del server, coda = lista di id.

## Orologio, PR 10b: correggere dall'app le sessioni del contafrecce (30/11/2026)

- Si correggono le sessioni chiuse sull'orologio (`chiusa`) o di un giorno passato; le aperte di oggi no. Il giorno
  è quello italiano (`oggi_italia`), come sul telefono.
- La prima correzione mette `padrone = 'telefono'`: gli invii dell'orologio sono accettati ma ignorati.
- `correggi_sessione_frecce` non dà errore se la sessione non si può correggere: restituisce la riga che vale, così
  il telefono non resta con un invio che fallisce per sempre. Solo l'atleta: l'allenatore le vede soltanto.
- Le sessioni restano separate, in una pagina del giorno (`/allenamento/:giorno/orologio`).

## Orologio, PR 10c: il codice sull'orologio vero (01/12/2026)

- Sull'Instinct 2X vero il codice non arrivava: `orologio_nuovo` risponde con una stringa sola, letta come testo;
  il simulatore l'accettava, Garmin Connect no. Funzione nuova `orologio_nuovo_codice` (`{"codice": …}`) che
  chiama la vecchia (stessi controlli); la vecchia resta.
- Con "Internet non raggiungibile" ed "Errore del server" si vede il numero dell'errore.
- Per farlo stare sull'Instinct: sotto la finestrella il testo usa più larghezza, il messaggio di rete è più corto
  e, con un avviso, la schermata del codice non ha il titolo.

## Calendario provvisorio dell'anno prossimo salvato da dicembre (7/12/2026)

Mattia: il calendario dell'anno dopo si scarica dal 1° dicembre **anche se provvisorio**, e ogni settimana di
dicembre si controlla se è diventato definitivo, aggiungendo i cambiamenti (sostituisce la regola del 10/11/2026
"non si salva finché è provvisorio"). Il 7/12 il calendario 2027 era già definitivo (51 gare): salvato subito,
una volta sola, togliendo dal diario la lettura del 2/12 e mettendolo in testa alla coda.
- `calendario()` in `letture.ts`: per l'anno prossimo si salvano anche i codici temporanei (`CODICE_TEMPORANEO`,
  `tmp` + cifre); a calendario intero, le gare temporanee salvate che non ci sono più si tolgono
  (`archivio.eliminaGare`: inviti, classifiche e sondaggi se ne vanno con `on delete cascade`, i telefoni lo sanno
  dal registro `eliminazioni`). Nell'anno in corso i codici temporanei restano esclusi.
- Migrazione `20261207120000`: il vincolo `gare_codice_check` accetta anche `^tmp[0-9]+$`.
- App: `nomeCalendario` (shared) → "Calendario 2027 (provvisorio)" sul pulsante del tab Gare e sul titolo della
  pagina, finché l'anno ha gare temporanee.

## Tacche del mirino (scheda F del piano di dicembre, 7/12/2026)

Mattia: per ogni atleta, per arco e disciplina, il valore della tacca (due decimali) a ogni distanza e la posizione
del mirino (0-12), da avere sotto mano in gara e in allenamento.
- Due tabelle private come l'allenamento: `tacche_mirino` (chiave atleta, arco, disciplina, distanza; `eliminata`
  al posto della cancellazione) e `posizioni_mirino` (posizione nulla = non impostata). Le leggono l'atleta e il suo
  allenatore (`allenamento_accessibile`); le scrive solo l'atleta (`allenamento_proprio`) con `salva_tacca_mirino`
  e `salva_posizione_mirino`: vince la `modificato_il` più recente. Entrano in `cambiamenti_dati` e in `SCRIVIBILI`.
- Distanze mostrate: indoor 18 e 25; outdoor la distanza ufficiale di arco e classe (`distanzaOutdoor`), o tutte se
  non nota; campagna 5-60 m, e le tacche in mezzo a due scritte si calcolano in linea retta ("stimata"), mai oltre
  la più lontana scritta (`packages/shared/src/tacche.ts`).
- Gli archi della pagina sono quelli dello storico delle ultime tre stagioni più "Aggiungi arco". La simulazione
  non conosce l'arco: indoor usa `compound` per scegliere, altrimenti mostra la tacca di ogni arco che ce l'ha.
- Dexie versione 10. Non fatto (non chiesto): vista delle tacche per l'allenatore.

### "Calcola mirini" in campagna (Mattia, 7/12/2026)

Mattia vuole i mirini di campagna calcolati da almeno tre mirini veri (10, 30 e 60 m), senza mai sovrascrivere quelli
scritti a mano.
- **Formula** (`tacche.ts`, `calcolaMirini`): `tacca(d) = A + B/d + C·d` (B/d: l'occhio sopra la freccia; C·d: la
  caduta), minimi quadrati su **tutte** le tacche scritte a mano (con tre è esatta), equazioni normali 3×3 con
  eliminazione di Gauss, due decimali. Valori negativi o sopra 999,99 non si propongono (il database li rifiuterebbe).
- **Quando**: almeno 3 tacche scritte a mano (non tolte, non calcolate), tra cui 10 e 60 m; quelle in mezzo a scelta
  (Mattia: 10, 25, 40, 60 va bene quanto 10, 30, 60; più tacche vere = curva più precisa e controllo "fuori
  curva"). Altrimenti il pulsante è spento e lo dice. 10 e 60 obbligatori: la curva si stima dentro i mirini veri.
- **Come si vede** (seconda richiesta di Mattia): il valore calcolato non entra nel campo, che resta vuoto per la tacca
  vera; accanto, in sola lettura e piccolo (`--text-secondary`), "4,30 calcolata" (`Field`, prop `accanto`: in
  campagna sempre una stringa, così il campo non perde il fuoco quando il testo sparisce).
- **Verifica**: con più di tre tacche scritte, ognuna dista dalla curva al massimo `max(0,05; 3% dell'escursione)`
  (`SCARTO_MINIMO_FUORI_CURVA`, `QUOTA_ESCURSIONE_FUORI_CURVA`), altrimenti accanto alla riga compare "Fuori curva:
  attesa circa 4,30. Controllala"; non cambia niente. L'avviso è sempre visibile (non solo dopo il pulsante).
- **Salvataggio** (`salvaMiriniCalcolati`): per ogni distanza 5…60 ogni 5 m senza tacca scritta si salva il valore come
  tacca **calcolata** (`calcolata = true`, da inviare); ricalcolando si aggiornano solo le calcolate e solo se il
  valore cambia. Scrivere a mano una calcolata (`salvaTacca`) la rende scritta a mano. La "stima" lineare di prima
  resta per i buchi tra le sole tacche scritte.
- **Database** (migrazione `20261207150000`): colonna `tacche_mirino.calcolata`; `salva_tacca_mirino` a 9 parametri
  (`p_calcolata`), la versione a 8 resta e salva `false`. Il server non lascia mai che una calcolata prenda il posto di
  una scritta a mano non tolta (due telefoni non ancora sincronizzati). Nessuna versione Dexie nuova: la chiave e gli
  indici sono gli stessi; le righe vecchie sul telefono non hanno il campo e valgono "scritta a mano".

## Analisi della rosata (scheda D del piano di dicembre, 7/12/2026)

- Logica pura in `packages/shared/src/rosata.ts`: centro (media delle posizioni) e larghezza (distanza media dal
  centro) in cm, solo con almeno 6 frecce con la posizione, per prova. Nessuna migrazione: usa `simulazioni.posizioni`.
- Faccia vera in cm (`facciaCm`, regole World Archery): a 18 m singolo 40, a 25 m 60; trispot 20 e 30
  (5 anelli interni), 122 cm, 80 cm ridotto 48 (6 anelli). "Al centro" = entro mezzo anello.
- Riepilogo: rombo del centro sul bersaglio (forma diversa dai punti) e righe "Centro" e "Larghezza".
- Nel tempo: pagina `/allenamento/rosata` (link nel tab Allenamento), una sezione per bersaglio e distanza (la
  larghezza non si confronta tra prove diverse), filtro periodo (ultimi 30 giorni, anno, tutto), grafico della
  larghezza come `GraficoAndamento` (ora con `unita` e `formato`) e tabella. Solo dati del telefono.

## Avvisi del server all'amministratore (7/12/2026, scheda B di dicembre)

Mattia vuole una notifica sul telefono quando il server ha un problema, invece di guardare il diario `letture`.
- Tre avvisi, messi in coda dal giro (`giro.ts`, funzione `avvisa`: se la coda non risponde la lettura va avanti lo
  stesso): **blocco** di Fitarco ("Fitarco ha bloccato le letture alle 12:30: riprendono alle 18:30."), **anomalia**
  della sentinella ("Dati strani nella lettura <tipo> <chiave>: <messaggio breve>. Non salvati."), **errore ripetuto**
  (3 tentativi falliti di fila della stessa lettura, `TENTATIVI_PER_AVVISO`). Il blocco è uno per blocco (nella
  pausa non si legge, quindi non ce ne sono altri); gli altri due sono uno per lettura ogni 7 giorni.
  Non sono avvisati i blocchi del pulsante "Aggiorna" (chi lo preme vede già l'errore).
- Migrazione `20261207130000`: tabella `avvisi_sistema` (solo server, `unique (tipo, chiave)`), funzione
  `accoda_avviso_sistema` (solo `service_role`: dopo 7 giorni dall'avviso mandato lo stesso problema può avvisare
  di nuovo), colonna `iscrizioni_push.sistema` (di base vera: il server manda solo agli amministratori attivi, come
  "risposte"), `imposta_avvisi` a 6 parametri (le versioni a 3 e 5 restano), `avvisi_pronti()` conta anche la nuova
  coda (senza, il Worker non chiamerebbe la funzione).
- `inviaAvvisiSistema` (`avvisi-sistema.ts`): come gli altri avvisi (senza telefoni si chiude, consegna fallita
  riprova per 2 giorni, telefoni scaduti tolti); **di notte non parte niente** (7:00–22:59 ora italiana, la fascia del
  Worker): l'avviso resta in coda fino alla mattina. Al tocco si apre `/impostazioni`.
- App: Impostazioni → Notifiche → "Avvisi del server", solo per l'amministratore (`useNotifiche`, terzo parametro).

## Handicap e formati come dati, parte 1 (scheda E di dicembre, 7/12/2026)

- **Formati come dati** (`formati.ts`): `FORMATI_GARA` (formato → tipo, bersagli, prove con distanza/volée/frecce,
  conteggi) e `BERSAGLI` (valori del tastierino, faccia per l'handicap). `segnapunti.ts` deriva tutto da lì con le
  stesse funzioni di prima; `formati-orologio.json` è rimasto identico.
- **Handicap Archery GB 2023** (`handicap.ts`): formule portate dalla libreria Python `archeryutils` (licenza MIT,
  © 2022 Jack Atkinson, https://github.com/jatkinson1000/archeryutils). Punteggio atteso arrotondato per eccesso;
  handicap intero = il più alto che arriva al punteggio (come le tabelle). Verifica: `handicap.tabelle.ts` copia una
  volta le tabelle AGB di `archeryutils` (handicap -10…150) per i round WA 18/25 m (anche trispot e compound) e
  WA 720 a 70/60/50/40/30 m e 6-zone; i test confrontano ogni valore (e i decimali dell'outdoor).
- **Campagna no**: `archeryutils` usa distanze medie per le piazzole sconosciute, ha dati diversi tra 12 e 24
  piazzole (picchetto rosso, 40 cm: 20 m o 25 m) e serve il colore del picchetto, che non salviamo. **3D no.**

## Handicap, parte 2: dove si vede (scheda E di dicembre, 7/12/2026)

- **Gare vere** (`handicap.prove.ts`): le prove non dicono che faccia si è usata, quindi si **assume**: indoor sul
  bersaglio singolo (60 frecce; compound = 10 interno), outdoor 72 frecce, compound sull'80 cm ridotto e gli altri
  archi sul 122 cm. Nessun handicap per campagna, 3D, outdoor sotto i 30 m, indoor a distanze diverse da 18 e 25 m.
- **Scheda atleta**: gruppo "Handicap" (miglior valore della stagione e della carriera, con prova e gara;
  "più basso = meglio") e "Andamento dell'handicap": **una serie** con tutte le prove insieme e tutti gli archi, un
  solo asse. Nella pagina di una prova l'handicap è accanto al punteggio (record e storico).
- **Confronto simulazione/gare** (`confronto.ts`, campo `handicap`): dalla media per freccia portata a tutta la prova,
  sempre sul round della simulazione (stessa faccia: confronto ad armi pari). Per "questa simulazione" solo a prova
  finita. La riga non cambia per campagna e 3D.
- Classifica interna: no (da chiedere a Mattia in futuro). Licenza di `archeryutils`: `THIRD_PARTY_NOTICES.md`.

## Pagina d'errore, dati al sicuro e versione automatica (scheda A di dicembre, 7/12/2026)

- **Contenitore d'errore** (`ContenitoreErrore`) attorno alle rotte: una schermata rotta mostra "Riprova" e "Torna
  all'inizio" invece della pagina bianca; cambiando pagina l'errore sparisce. Niente invio a servizi esterni.
- Dopo l'accesso l'app chiede `navigator.storage.persist()`: il browser non cancella la copia Dexie. Lo stato si
  legge in Impostazioni → Dati.
- **Versione** = data e ora UTC della build (`AAAA.MM.GG.HHMM`, `versioneBuild.ts`), non il numero dei commit:
  Cloudflare Pages clona la storia solo in parte. `versione_minima` alzata dalla regia a `2026.12.07.1126` il 7/12.

## Backup settimanale cifrato (scheda C di dicembre, 7/12/2026)

- Il piano gratuito di Supabase non ha backup scaricabili: ogni domenica `.github/workflows/backup.yml` fa
  `pg_dump` (schema `public` + `auth.users`/`auth.identities`), cifra con gpg AES256 e carica sul bucket R2
  **privato** `arcieri-eugubini-backup` (Europa occidentale); restano le ultime 8 copie (`backup.ts`).
- Repo pubblica: il file non è mai un artifact e nei log non ci sono dati. Passphrase solo nei segreti di GitHub e
  nel gestore di password di Mattia. R2 gratuito fino a 10 GB: le copie pesano ~0,5 MB.
- `aws-cli` con `AWS_REQUEST_CHECKSUM_CALCULATION=when_required` (consigliato per R2); il ripristino di `auth.dump`
  senza `--disable-triggers` (su Supabase `postgres` non è proprietario delle tabelle `auth`).

## Apertura senza rete con l'accesso scaduto (24/12/2026)

- **Il problema**: l'accesso si rinnova ogni ora con la rete. Riaprendo l'app offline dopo più di un'ora,
  `getSession()` provava a rinnovarlo per circa 26 secondi (schermo bianco) e poi rispondeva "nessun accesso": si
  vedeva Accedi, anche se accesso e dati erano ancora sul telefono.
- **Ora** (`accesso/sessioneTelefono.ts`) all'avvio si legge l'accesso salvato, anche scaduto, e l'app si apre
  subito. Il rinnovo lo fa la libreria quando c'è la rete; se il server lo rifiuta (accesso revocato) si torna ad
  Accedi e la copia dei dati si svuota. Finché resta offline, chi è stato revocato vede i dati già scaricati.
- **Esci senza rete** toglie l'accesso dal telefono senza passare da `signOut`, che con l'accesso scaduto lo
  lasciava salvato. La risposta dell'avvio arrivata dopo un'uscita non conta più (`avvioSuperato`).
- Nei test nel browser il Supabase finto rifiuta chi non ha l'accesso, come quello vero; con
  `server.raggiungibile = false` non risponde (Playwright altrimenti risponde anche a pagina offline).
- **Quando torna la rete** (`quandoRinnova`): dopo un rinnovo fallito la libreria aspetta un minuto prima di
  riprovare, quindi il primo giro partiva senza un accesso valido, falliva e si riprovava solo al giro dei 5 minuti.
  Ora un giro (o un invio) non riuscito si ripete appena l'accesso è rinnovato; se era riuscito, nessuna richiesta
  in più.

## Versione minima anche con un invio non riuscito (24/12/2026)

- `sincronizza` lanciava l'errore di un invio dopo aver scaricato le novità, e la versione minima andava persa:
  un'app vecchia con una modifica che il server rifiuta (per esempio una funzione del database tolta) non si
  aggiornava mai. Ora l'errore è nell'esito (`erroreInvio`): l'app lo segnala come prima, ma si aggiorna, e la
  modifica resta sul telefono da inviare.
- Vale per le app da questa versione in poi. **Prima di togliere le versioni vecchie delle funzioni** (A2 del piano
  di dicembre) alzare `versione_minima` a questa versione o a una più recente, e lasciare il tempo di aggiornarsi.

## Allenatore: storico e dati privati di chi si segue (24/12/2026)

- **Due errori**: iniziando a seguire un atleta, gli allenamenti già scritti non arrivavano a chi aveva già dati
  propri (sono più vecchi del segnalibro della tabella); smettendo, le righe private restavano sul telefono, perché
  sul server non sono eliminate.
- **Ora** (`allineaSeguiti` in `sync/motore.ts`, solo nell'app) a ogni giro si tolgono le righe private di chi non è
  né l'atleta collegato né un atleta che segue, e per chi si segue da poco si riscaricano una volta le tabelle
  private (`storico:<atleta>` nei segnalibri). I telefoni già in uso si sistemano da soli al primo giro.
- Un programma non ancora inviato per un atleta che non si segue più si toglie: il server lo rifiuterebbe sempre.

## Rosata a 25 m: la faccia da 60 cm (24/12/2026)

- **Errore**: la rosata usava la faccia da 40 cm (18 m) anche a 25 m, dove è da 60: centro e larghezza in cm uscivano
  un terzo più piccoli del vero, nella pagina della rosata e nel riepilogo della simulazione.
- **Ora** la misura è una sola, `diametroFaccia` in `formati.ts`, per l'handicap (che era già giusto) e per la rosata.
- Le posizioni salvate sono in proporzione alla faccia: non cambiano, e i numeri delle simulazioni passate si
  correggono da soli. 18 m e outdoor restano uguali.
