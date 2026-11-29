# PR 5 — Garmin: base dell'app e collegamento al profilo

**Obiettivo**: la prima app Connect IQ in `apps/garmin/`, che parte sul simulatore e sull'Instinct 2X e si collega
al profilo con il codice. Modello: **Opus 5.5 alto** (linguaggio e strumenti nuovi nella repo: le scelte fatte qui
valgono per tutte le PR dopo). Dipende dal Passo 0 (strumenti di Mattia) e dalle PR 1 e 4.

## Da leggere

`CLAUDE.md`; `docs/piani/orologio/README.md`; la PR 1 (firme delle funzioni `orologio_*`); il JSON della PR 4.
Documentazione Garmin solo per quello che serve (developer.garmin.com/connect-iq: device reference dell'Instinct
2X, `Communications.makeWebRequest`, `Application.Storage`, `Cryptography`).

## Cosa fare

- Progetto `apps/garmin/` (manifest con Instinct 2X, `monkey.jungle`, sorgenti, risorse, test `(:test)`), lingua
  italiana. Il JSON dei formati entra come risorsa (dal percorso della PR 4, senza copiarlo a mano).
- **`apps/garmin/CLAUDE.md`** breve: come si compila, si prova nel simulatore e sull'orologio (cavo USB), si
  lanciano i test; tasti dell'Instinct 2X e cosa fa ognuno nell'app; limiti di memoria; API usate; trappole
  trovate. È il promemoria che le sessioni dopo leggono al posto della documentazione.
- Indirizzo del server e chiave pubblica in un file di configurazione (sono pubblici, come nella web app); la chiave
  sviluppatore Garmin **mai** nella repo.
- **Collegamento**: al primo avvio l'orologio crea un segreto casuale lungo, lo salva, manda l'impronta a
  `orologio_nuovo`, mostra il codice grande e chiede `orologio_stato` ogni 5 s; collegato → "Ciao <nome>" e menu
  principale (per ora vuoto: "Nuova simulazione" arriva nella PR 6). Senza Garmin Connect raggiungibile: messaggio
  chiaro. Voce di menu "Scollega" che dimentica il segreto.
- Build nella CI se si riesce senza dipendenze strane (decidere e scrivere il perché); altrimenti build e test sul
  PC di Mattia, scritto in `apps/garmin/CLAUDE.md`.

## Test

Test unitari Monkey C sulla logica (stato del collegamento, lettura delle risposte del server). Prova manuale nel
simulatore e poi sull'orologio con Mattia: collegamento con l'anteprima della PR 2.

## Finito quando

L'Instinct 2X di Mattia si collega al suo profilo e l'app lo mostra in Impostazioni → Orologio. Unione con l'ok di
Mattia.
