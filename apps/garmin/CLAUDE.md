# App Garmin — promemoria per Claude

App Connect IQ (linguaggio Monkey C) per gli orologi Garmin. Piano: `docs/piani/orologio/`. Testi in italiano.

## Comandi (PowerShell, dalla cartella `apps/garmin`)

- `.\garmin.ps1 prova instinct2x`: compila e apre l'app nel simulatore (lo avvia se serve).
- `.\garmin.ps1 test instinct2x`: compila con i test `(:test)` e li lancia nel simulatore (`PASSED (…)`).
- `.\garmin.ps1 compila instinct2x`: solo `bin\arco-instinct2x.prg`. `.\garmin.ps1 tutti`: i dispositivi di prova.
- `.\garmin.ps1 pacchetto` (`-Beta` per la beta): `bin\arco-<versione>.iq` firmato, tutti i prodotti.
- Lo script prende l'SDK più nuovo in `%APPDATA%\Garmin\ConnectIQ\Sdks` e la chiave da `GARMIN_CHIAVE` o
  `%USERPROFILE%\garmin\developer_key`. **La chiave non entra mai nella repo** (senza, non si aggiorna più l'app).
  Compila con `-l 3` (un avviso di tipo è un errore). `bin/` è ignorata; `monkeyc` a mano: con `cmd /c`.
- **Sull'orologio** (cavo USB): copiare il `.prg` in `GARMIN\APPS`, staccare; la rete passa da Garmin Connect del telefono.
- **Niente CI** (SDK con account Garmin, chiave): si compila e si prova sul PC di Mattia.
- **Store** (carica e pubblica solo Mattia, `store/guida.md`): alzare `version` in `manifest.xml`, test, `pacchetto`, `.iq` sull'app pubblicata (stessa chiave, `id` invariato).

## Prodotti

- `minApiLevel` 3.4.0. Nel manifest: **tutti gli orologi da polso** della cartella
  `%APPDATA%\Garmin\ConnectIQ\Devices` con `deviceGroup` "API level 3.4" o più (`compiler.json`); esclusi
  ciclocomputer Edge e GPS portatili (gpsmap, etrex, montana, oregon, rino). Se se ne aggiungono: `node icone.mjs
  --taglie` (rifà `icone/` e il fondo di `monkey.jungle`). Di prova: `instinct2x` (tasti, 2 colori, finestrella),
  `fr255`, `venu3` (touch), `fenix7`, `venusq2`, `fr55`.

## Comandi dell'app (BehaviorDelegate: tasti e touch insieme)

| Comando | Tasti (Instinct 2X) | Touch | Collegamento e menu | Segnapunti |
|---|---|---|---|---|
| conferma (`onSelect`) | GPS | tocco | menu; errore: riprova | segna la freccia; a gara completa "Fine" |
| menu (`onMenu`) | tenere premuto UP | tenere premuto un tasto | menu | "Esci", "Fine", "Cancella ultima freccia" |
| su/giù (`onPreviousPage`/`onNextPage`) | UP / DOWN | scorrere | nei menu (Menu2) | valore più alto / più basso |
| indietro (`onBack`) | BACK | scorrere a destra | esce / chiude il menu | cancella l'ultima (con domanda); senza frecce esce |

Schermate (bianco su nero): `Disegno.righe` (testi), `Tabellone` (segnapunti), `Riepiloghi` (fine volée, "Fine",
"Continua la simulazione?": lì conferma = sì, indietro = no). Mai solo il colore o un'icona per dire una cosa.
"Premi"/"Tocca" secondo `isTouchScreen`. Una schermata nuova ha il test che ci stia (finestrella e bordi tondi).

## Simulazioni e invio

- `Application.Storage` è l'unica copia (`Archivio`): app e background leggono e salvano ogni volta da lì.
  `sim:<id>` = la simulazione, `coda:<id>` = [arrivate, cancellate, problema] (la sola cosa che scrive l'invio).
- Regole del formato copiate nella simulazione; frecce = numeri (posizione nei `valori`); id freccia = prefisso
  della simulazione + numero che non si riusa.
- "Fine" (`Chiusura`): la simulazione esce da `corrente` e resta finché il server riceve `conclusa: true`, mandata
  solo con le ultime frecce o dopo. Totali e conteggi = quelli di `riepilogoSimulazione` della web app.
- `Invio`: una simulazione per richiesta (24 frecce, 6 in background), a fine volée, uscendo, riaprendo, al ritorno
  della rete. Errore del database (400, 409) = messa da parte, solo "Riprova invio" la rimanda.
- Contafrecce (`Contatore`): su = +1, giù = −1 con `onKey`/`onSwipe` ("pagina prima/dopo" sui touch è al contrario);
  conferma = pausa; alla chiusura la riga va con `chiusa: true`. `sf:<id>` è già la riga del server, `sfs` = da mandare, `sfp` = da parte, `oggi` = conto del giorno.
- Riquadro: glance solo dove un'app la può avere (non Instinct 2X, API 3.4: il compilatore avvisa, va bene).

## Memoria (Instinct 2X, il più stretto)

- Watch-app 96 KB (il minimo tra tutti i prodotti): ~59 KB all'avvio, ~82 al massimo ("Fine" su una 24+24 mai
  inviata).
- Background 32 KB (28,5 veri, ~20 solo di codice, 25 al massimo): tutto quello che usa è `(:background)`; mai due
  copie di una simulazione, né riscriverla o cancellarla con la copia in mano (`s = null` prima): Out Of Memory.
- `Rez.JsonData.Formati` (regole dei formati, da `packages/shared/generati/formati-orologio.json` via
  `resources/dati/dati.xml`) costa ~12 KB quando si carica: caricarlo solo quando serve.

## API usate

- `Communications.makeWebRequest` POST JSON su `…/rest/v1/rpc/<funzione>` con l'header `apikey` (chiave
  publishable, in `source/Configurazione.mc`: pubblica come nella web app). Permesso `Communications` nel manifest.
- `Cryptography`: segreto = 32 byte a caso in esadecimale; impronta = SHA-256 dei byte UTF-8, esadecimale minuscolo.
- `Timer.Timer` (al massimo 3), `WatchUi.Menu2`, `Confirmation` (si chiude da sola), `Attention.vibrate`.
- `Background.registerForTemporalEvent` (ogni 5 minuti, ad app chiusa e con frecce da mandare; permesso
  `Background`). `onStart`/`onStop` girano anche nel background: lo schermo si crea solo in `getInitialView`.

## Trappole trovate

- Una risposta JSON che è **solo una stringa** (`"A7KM2P"`, da `orologio_nuovo`) Connect IQ la rifiuta (-400):
  chiederla come `HTTP_RESPONSE_CONTENT_TYPE_TEXT_PLAIN` e togliere le virgolette (`Risposte.codice`).
  PostgREST non dà `text/plain` per queste funzioni (406). Le funzioni nuove per l'orologio restituiscano `jsonb`.
- Simulatore: la memoria dell'app resta tra un avvio e l'altro (File → Reset app data); dopo un errore può
  bloccarsi: chiudere i processi `shell.exe` dell'SDK.
- `Test.assertEqual` non accetta null: usare `Verifica.uguali` (in `test/`). Un `(:test)` su una funzione la rende
  un test: le funzioni di aiuto vanno in un `(:test) module`. I finti estendono le classi vere (per i tipi).
