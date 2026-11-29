# App Garmin — promemoria per Claude

App Connect IQ (linguaggio Monkey C) per gli orologi Garmin. Piano: `docs/piani/orologio/`. Testi in italiano.

## Comandi (PowerShell, dalla cartella `apps/garmin`)

- `.\garmin.ps1 prova instinct2x`: compila e apre l'app nel simulatore (lo avvia se serve).
- `.\garmin.ps1 test instinct2x`: compila con i test `(:test)` e li lancia nel simulatore (`PASSED (…)`).
- `.\garmin.ps1 compila instinct2x`: solo `bin\arco-instinct2x.prg`. `.\garmin.ps1 tutti`: i dispositivi di prova.
- Pacchetto per lo store (tutti i prodotti, meno di un minuto): `monkeyc -e -r -f monkey.jungle -o bin\arco.iq -y <chiave>`.
- Lo script prende l'SDK più nuovo in `%APPDATA%\Garmin\ConnectIQ\Sdks` e la chiave da `GARMIN_CHIAVE` o
  `%USERPROFILE%\garmin\developer_key`. **La chiave non entra mai nella repo** (senza, non si aggiorna più l'app).
- Compila sempre con `-l 3` (controllo dei tipi severo): un avviso di tipo è un errore da sistemare.
- `bin/` è ignorata da git. Dentro PowerShell l'uscita di `monkeyc` a volte non si vede: lanciarlo con `cmd /c`.
- **Sull'orologio** (cavo USB): copiare `bin\arco-instinct2x.prg` in `GARMIN\APPS` dell'orologio, staccare il
  cavo; l'app è nell'elenco delle app. La rete passa dall'app Garmin Connect del telefono.
- **Niente CI**: SDK e dispositivi si scaricano solo con l'account Garmin (SDK Manager) e la build vuole la chiave
  sviluppatore. Si compila e si prova sul PC di Mattia; `npm run check` non tocca questa cartella.

## Prodotti

- `minApiLevel` 3.4.0. Nel manifest: **tutti gli orologi da polso** della cartella
  `%APPDATA%\Garmin\ConnectIQ\Devices` con `deviceGroup` "API level 3.4" o più (`compiler.json`); esclusi
  ciclocomputer Edge e GPS portatili (gpsmap, etrex, montana, oregon, rino). Un dispositivo nuovo nell'SDK con
  queste regole va aggiunto.
- Dispositivi di prova: `instinct2x` (tasti, 176×176, 2 colori, finestrella in alto a destra), `fr255` (colori,
  tasti), `venu3` (touch e 2 tasti), `fenix7` (tasti e touch), `venusq2` (rettangolare), `fr55` (16 colori).

## Comandi dell'app (BehaviorDelegate: tasti e touch insieme)

| Comando | Tasti (Instinct 2X) | Touch | Nell'app |
|---|---|---|---|
| conferma (`onSelect`) | GPS | tocco | collegato: menu; errore: riprova |
| menu (`onMenu`) | tenere premuto UP | — | collegato: menu |
| su/giù (`onPreviousPage`/`onNextPage`) | UP / DOWN | scorrere | nei menu (Menu2) |
| indietro (`onBack`) | BACK | scorrere a destra | esce dall'app / chiude il menu |

Schermate: `Disegno.righe` (testo bianco su nero, va a capo da solo, si tiene lontano da bordi rotondi e dalla
finestrella dell'Instinct, `WatchUi.getSubscreen`). Mai solo il colore per dire una cosa. "Premi"/"Tocca" secondo
`isTouchScreen`.

## Memoria (Instinct 2X, il più stretto)

- Watch-app 96 KB (in uso ~16 KB con il collegamento), background 32 KB, widget 64 KB.
- `Rez.JsonData.Formati` (regole dei formati, da `packages/shared/generati/formati-orologio.json` via
  `resources/dati/dati.xml`) costa ~12 KB quando si carica: caricarlo solo quando serve, tenere solo il formato scelto.
- Con API 3.4 un'app **non ha la "glance"**: il riquadro rapido della PR 10 sarà un **widget** a parte.

## API usate

- `Communications.makeWebRequest` POST JSON su `…/rest/v1/rpc/<funzione>` con l'header `apikey` (chiave
  publishable, in `source/Configurazione.mc`: pubblica come nella web app). Permesso `Communications` nel manifest.
- `Cryptography.randomBytes` (segreto: 32 byte in esadecimale), `Cryptography.Hash` SHA-256 + `StringUtil`
  (impronta: sha256 dei byte UTF-8, esadecimale minuscolo, come il server).
- `Application.Storage` (`segreto`, `nome`), `Timer.Timer` (ogni 5 s mentre si mostra il codice), `WatchUi.Menu2`,
  `WatchUi.Confirmation`.

## Trappole trovate

- Una risposta JSON che è **solo una stringa** (`"A7KM2P"`, da `orologio_nuovo`) Connect IQ la rifiuta (-400):
  chiederla come `HTTP_RESPONSE_CONTENT_TYPE_TEXT_PLAIN` e togliere le virgolette (`Risposte.codice`).
  PostgREST non dà `text/plain` per queste funzioni (406). Le funzioni nuove per l'orologio restituiscano `jsonb`.
- Nel simulatore la memoria dell'app resta tra un avvio e l'altro (File → Reset app data per ripartire da zero).
- `Test.assertEqual` non accetta null: usare `Verifica.uguali` (in `test/`). Un `(:test)` su una funzione la rende
  un test: le funzioni di aiuto vanno in un `(:test) module`.
- I finti dei test estendono le classi vere (`ServerFinto extends Server`): così il controllo dei tipi passa.
- L'icona è 62×62 (Instinct): sugli altri il compilatore la ridimensiona (avviso). Icone per taglia: PR 8.
