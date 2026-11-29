# PR 10 — Garmin: contafrecce manuale e riquadro rapido

**Obiettivo**: in allenamento libero si contano le frecce con i tasti, senza guardare; dal quadrante si vede quante
frecce hai tirato oggi. Modello: Sonnet 5.5 alto. Dipende dalle PR 6 (coda) e 9 (server).

## Da leggere

`apps/garmin/CLAUDE.md`; la coda della PR 6 (riusarla); firma di `orologio_invia_sessioni` (PR 9).

## Cosa fare

- Menu principale: **Contafrecce**. All'inizio si sceglie il tipo d'arco (ricordando l'ultimo): serve anche per la
  versione 1.2.
- Schermata: numero grande; **su = +1, giù = −1** (mai sotto zero), vibrazione breve a ogni tocco; il tasto di
  invio mette in pausa o chiude la sessione. La sessione (con `id` unico) si salva subito e parte nella coda ogni
  tanto e alla chiusura.
- **Riquadro rapido** (glance o widget, quello che l'Instinct 2X permette: scriverlo in `apps/garmin/CLAUDE.md`):
  "Oggi 84 frecce" (contafrecce + simulazioni fatte sull'orologio) e accesso diretto a Contafrecce e Nuova
  simulazione.

## Test

Test unitari: +/−, mai sotto zero, sessione ripresa dopo la chiusura, somma del giorno. Prova vera di Mattia: una
sessione libera, poi controllare "+ N dall'orologio" nell'app.

## Finito quando

La sessione contata sull'orologio compare nel giorno di allenamento dell'app. Unione con l'ok di Mattia. Con
questa PR la **versione 1.0** è finita (aggiornare lo stato in `CLAUDE.md`).
