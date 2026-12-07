# Scheda A — pagina d'errore, dati offline al sicuro, versione dell'app

Modello: Sonnet 5.5, sforzo medio. Solo app, nessuna migrazione. Una PR.

## 1. Niente pagina bianca

- Un "contenitore d'errore" attorno alle pagine (`ErrorBoundary` di React, o `errorElement` di react-router: vedi
  come sono dichiarate le pagine in `apps/web/src/App.tsx`). Se una schermata va in errore: titolo "Qualcosa è
  andato storto", testo breve, pulsanti **"Riprova"** (rimonta la pagina) e **"Torna all'inizio"**. Componenti
  esistenti (`EmptyState`, `Button` in `apps/web/src/componenti/`), token del design system, accessibile.
- Anche gli errori non presi (`window` `error` / `unhandledrejection`) non devono lasciare la pagina bianca: basta
  che il contenitore li mostri se arrivano durante il disegno; niente invio a servizi esterni.

## 2. Dati offline al sicuro

- All'avvio, dopo l'accesso, chiamare una volta `navigator.storage.persist()` (se esiste; se il browser dice no,
  niente messaggi). In Impostazioni → "Dati" una riga "Copia sul telefono: protetta / può essere cancellata dal
  browser" (`navigator.storage.persisted()`), con una frase su iPhone: "aggiungi l'app alla schermata Home".

## 3. Versione che cresce da sola (prima parte della 1e)

- Oggi `__VERSIONE_APP__` (`apps/web/vite.config.ts`) è la `version` di `apps/web/package.json`, ferma a 0.1.0:
  la versione minima (`apps/web/src/sync/versione.ts`, `configurazione.versione_minima`) non può funzionare.
- Rendere la versione automatica a ogni build, confrontabile da `eObsoleta`: per esempio `AAAA.MM.GG.N` (data
  della build + numero dei commit di `git rev-list --count HEAD`), o un altro schema semplice; Cloudflare Pages
  costruisce da git, quindi il numero è disponibile. Adattare `eObsoleta` e i suoi test; `0.0.0` (valore di oggi in
  `configurazione`) deve restare "nessun obbligo".
- In Impostazioni la versione si legge come oggi.
- **Non** alzare `versione_minima` qui: lo fa la regia dopo l'unione (`update public.configurazione …`), quando la
  versione nuova è in produzione. La scheda A2 (togliere le funzioni vecchie) parte **2 settimane** dopo.

## Test

Componente del contenitore d'errore (pagina che lancia un errore → messaggio e "Riprova"), `persist` chiamato una
volta (finto in jsdom), schema della versione e `eObsoleta` con versioni vecchie e nuove. Playwright: i percorsi
esistenti verdi.
