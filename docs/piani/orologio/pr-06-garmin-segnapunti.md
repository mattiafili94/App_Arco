# PR 6 — Garmin: nuova simulazione, segnare le frecce, invio anche dopo

**Obiettivo**: dall'orologio si fa una simulazione intera con i tasti e le frecce arrivano sul server, anche se la
rete torna solo dopo. Modello: Sonnet 5.5 alto. Dipende dalla PR 5.

## Da leggere

`apps/garmin/CLAUDE.md` (tasti, comandi, limiti); `docs/piani/orologio/README.md`; firma di `orologio_invia`
(PR 1); il JSON dei formati (PR 4). Non serve leggere la web app.

## Cosa fare

- **Nuova simulazione**: ultimo formato usato in cima, poi gli altri (tutti quelli del JSON); per l'outdoor
  distanza e bersaglio, per l'indoor singolo o trispot. Ogni simulazione ha un `id` creato sull'orologio.
- **Segnare**: su/giù scelgono il valore (solo quelli del bersaglio), il tasto di invio conferma. Il valore parte da
  quello della freccia prima (di solito è vicino: spesso basta un tasto). Sopra: "Volée 4/20" o "Piazzola 7/24",
  le frecce della volée, il totale. "Annulla ultima freccia" con un tasto dedicato (scegliere in base a
  `apps/garmin/CLAUDE.md`), con conferma.
- Ogni freccia ha un `id` unico, `indice`, `valore`, `modificato_il` (ora dell'orologio).
- **Coda**: frecce e simulazioni si salvano subito in memoria (`Application.Storage`) e partono a fine volée e
  quando torna la rete (anche con l'app chiusa, se Connect IQ lo permette: servizio in background); tolte dalla coda
  solo quando il server ha risposto. Risposta `presa_dal_telefono` → la simulazione si chiude sull'orologio con il
  messaggio "Continuata sul telefono".
- Batteria: niente richieste a ogni freccia, solo a fine volée.

## Test

Test unitari Monkey C: valori ammessi per ogni bersaglio, avanzamento volée/piazzole/prove (25+18, doppio 70),
annulla, coda (doppio invio = nessun doppione, svuotata solo dopo risposta). Prova vera di Mattia: una simulazione
18 m completa con il telefono a tratti senza rete, poi controllare nell'app che ci siano tutte le frecce.

## Finito quando

Simulazione completa dall'orologio visibile nell'app con tutte le frecce. Unione con l'ok di Mattia.
