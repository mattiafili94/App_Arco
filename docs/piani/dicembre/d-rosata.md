# Scheda D — analisi della rosata

Modello: Sonnet 5.5, sforzo alto. Logica in `packages/shared` + app. Nessuna migrazione. Una PR.

## Cosa

Con le posizioni delle frecce che salviamo già quando si segna sul bersaglio (`simulazioni.posizioni`, una per
freccia, `null` col tastierino; geometria in `packages/shared/src/bersaglio.ts`: posizioni normalizzate, 1 = bordo
esterno della faccia; il trispot ha tutte le frecce sulla stessa faccia):
- **Centro della rosata** (media delle posizioni) in **cm** e la frase "In media 3 cm in alto e 2 a destra" (o "al
  centro" se è entro mezzo anello). Conversione in cm dalla grandezza vera della faccia: singolo 40 cm, trispot
  20 cm (5 anelli di una faccia da 40), 122 cm, 80 cm ridotto 48 cm (6 anelli): **verificare** con le regole World
  Archery prima di scriverle.
- **Larghezza della rosata**: distanza media delle frecce dal centro della rosata, in cm.
- Solo con **almeno 6 frecce** con la posizione; nel 25+18 e nel doppio, per prova.
- Logica pura nuova in `packages/shared/src/rosata.ts` (con test, copertura ≥ 90%).

## Dove si vede

1. **Riepilogo della simulazione** (`apps/web/src/allenamento/simulazione/RiepilogoSimulazione.tsx` e
   `DoveSonoArrivate.tsx`): nel bersaglio "Dove sono arrivate le frecce" il **centro della rosata** come segno
   diverso dalle frecce (non solo colore: forma diversa, etichetta per i lettori di schermo) e sotto le due righe
   "Centro" e "Larghezza".
2. **Per prova nel tempo**: nella pagina della prova dell'atleta o nel tab Allenamento (scegliere il posto più
   semplice, una schermata = un compito) la **mappa di tutte le frecce** delle simulazioni di un periodo (ultimi 30
   giorni / anno, filtro come gli anni dell'andamento) e come cambia la larghezza (una riga per simulazione, o un
   grafico con un solo asse come `GraficoAndamento`). Solo dati del telefono, anche offline.

## Test

`rosata.ts`: centro e larghezza su casi noti (frecce simmetriche → centro 0; tutte in alto a destra → frase giusta),
meno di 6 frecce → niente, prove separate. Componenti: riepilogo con e senza posizioni. Playwright + axe nei 3 temi
per la schermata nuova.
