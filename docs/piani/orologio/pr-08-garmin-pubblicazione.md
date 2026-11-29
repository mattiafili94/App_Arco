# PR 8 — Garmin: pubblicazione sul Connect IQ Store

**Obiettivo**: gli atleti installano l'app dallo store, senza cavi. Modello: Sonnet 5.5 medio (è soprattutto
guidare Mattia passo passo). Dipende dalla PR 7.

## Da leggere

`apps/garmin/CLAUDE.md`; le regole del Connect IQ Store per la pubblicazione (solo le pagine che servono).

## Cosa fare

- Icona, nome, descrizione in italiano (app privata della Compagnia: senza codice non fa niente), schermate dal
  simulatore. Nessun dato vero nelle schermate.
- Mattia crea la scheda sullo store e carica il pacchetto (`.iq`) firmato con la **sua** chiave sviluppatore;
  Claude prepara il pacchetto e il testo, **non pubblica niente** da solo.
- Prima in **beta** (visibile solo a Mattia) per provare l'installazione dallo store, poi pubblica.
- Web app: in Impostazioni → Orologio il link vero allo store e tre righe "Come installare" (Garmin Connect →
  Connect IQ Store → cerca l'app → installa → apri e scrivi il codice).
- In `apps/garmin/CLAUDE.md`: come si fa un aggiornamento (numero di versione, pacchetto, caricamento).

## Finito quando

Un secondo atleta installa l'app dallo store e si collega. Unione con l'ok di Mattia.
