# PR 2 — Web app: collegare e scollegare l'orologio

**Obiettivo**: in Impostazioni una sezione "Orologio" per collegare un orologio con il codice e vedere/scollegare
quelli collegati. Modello: Sonnet 5.5 alto. Dipende dalla PR 1 (funzioni del database).

## Da leggere

`CLAUDE.md` (design system); `apps/web/src/pagine/Impostazioni.tsx` e il suo test; come la web app chiama una
funzione del database (cercare `.rpc(` in `apps/web/src`); `apps/web/e2e/supabase-finto.ts`.

## Cosa fare

- Sezione **Orologio** in Impostazioni (o pagina propria se Impostazioni è già lunga: una schermata = un
  compito):
  - campo "Codice mostrato sull'orologio" (6 caratteri, maiuscole automatiche, spazi tolti) + "Collega" →
    `conferma_orologio`. Messaggi chiari: collegato / codice sbagliato o scaduto ("Sull'orologio chiedi un codice
    nuovo").
  - elenco da `miei_orologi()`: nome, "collegato il…", "usato l'ultima volta…", pulsante **Scollega** con
    conferma.
  - due righe di aiuto: serve l'app Garmin Connect sul telefono; dove scaricare l'app (link allo store: per ora un
    testo "in arrivo", il link vero arriva con la PR 8).
- Serve la rete: senza rete la sezione lo dice e i pulsanti sono disattivati (nessuna copia offline: sono dati che
  si usano solo online).
- Token del design system, target 48 px, tre temi, testo 200%.

## Test

Componente: stato vuoto, elenco, codice giusto, codice sbagliato, scollega con conferma, offline. Playwright + axe
sul percorso "collega orologio" con Supabase finto (320 px, tre temi).

## Finito quando

CI verde; anteprima della PR provata da Mattia con un codice finto. Unione con l'ok di Mattia.
