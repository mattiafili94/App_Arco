# PR 3 — Web app: simulazione "In corso sull'orologio"

**Obiettivo**: una simulazione iniziata sull'orologio si vede sul telefono in sola lettura mentre è in corso, si
aggiorna da sola e si può prendere dal telefono se l'orologio si scarica. Modello: Sonnet 5.5 alto. Dipende dalla
PR 1 (colonna `padrone`, `prendi_simulazione`).

## Da leggere

`CLAUDE.md`; `apps/web/src/pagine/SimulazionePagina.tsx` e `simulazioni.test.tsx`; `apps/web/src/sync/motore.ts`
(come si fa partire un giro: `modificato()` e le funzioni vicine).

## Cosa fare

- Se `padrone = 'orologio'` e non è conclusa: scritta **"In corso sull'orologio"**, niente tastierino né tocco sul
  bersaglio né note; si vedono volée, frecce e totale come oggi. Nell'elenco delle simulazioni la stessa scritta.
- Mentre questa pagina è aperta e c'è rete: un giro di sincronizzazione **ogni 30 secondi** (solo qui, si ferma
  uscendo dalla pagina o con l'app in secondo piano).
- Pulsante **"Continua sul telefono"** con conferma ("Le frecce non ancora arrivate dall'orologio andranno
  perse") → `prendi_simulazione`, poi giro di sincronizzazione; da lì la simulazione si usa come oggi. Senza rete il
  pulsante è disattivato con il motivo.
- Simulazione dell'orologio conclusa: nessuna differenza da quelle del telefono (si corregge come oggi).

## Test

Componente: in corso sull'orologio (sola lettura), conclusa (normale), "Continua sul telefono" con conferma,
offline; aggiornamento ogni 30 s con timer finti (parte e si ferma). Playwright: percorso con Supabase finto.

## Finito quando

CI verde. Unione con l'ok di Mattia.
