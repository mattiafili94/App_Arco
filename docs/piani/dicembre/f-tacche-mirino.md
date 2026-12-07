# Scheda F — tacche del mirino

Modello: Sonnet 5.5, sforzo alto. Migrazione + sincronizzazione nei due sensi + app. Una PR.

## Cosa vuole Mattia (7/12/2026)

Per ogni atleta, **per arco** (divisione: olimpico, compound, nudo…), le tacche del mirino per disciplina e
distanza, da avere sotto mano in gara e in allenamento.
- **Valore della tacca**: numero con **due decimali** (es. 4,25).
- **Posizione del mirino** (estensione della barra): un intero **da 0 a 12**, uno per arco e **per disciplina**
  (indoor, outdoor, campagna).
- **Distanze**: tutte, ma l'atleta vede **solo quelle del suo arco e della sua classe** (es. Senior olimpico →
  outdoor solo 70 m):
  - indoor: 18 m e 25 m;
  - outdoor: la distanza ufficiale di arco e classe con `distanzaOutdoor(divisione, classe)`
    (`packages/shared/src/atleti.ts`: olimpico S/J 70, M/A 60, R 40, G 25; compound 50…); se non è nota,
    tutte (30, 40, 50, 60, 70);
  - campagna: **da 5 a 60 m**, metro per metro. L'atleta scrive le tacche che conosce (es. ogni 5 m) e l'app
    **calcola quelle in mezzo** (interpolazione lineare), segnate come "stimata"; mai oltre la tacca più lontana
    scritta.
- Arco e classe: la classe da `atleti.classe`; gli archi sono quelli dello storico delle ultime stagioni, più
  "Aggiungi arco".

## Come

- Tabella `tacche_mirino` (atleta, divisione, disciplina, distanza in metri, valore numeric(5,2), nota facoltativa,
  `modificato_il`, `aggiornato_il`) e tabella o colonna per la **posizione del mirino** (atleta, divisione,
  disciplina, posizione 0–12). **Private come l'allenamento**: `allenamento_accessibile` (l'atleta e il suo
  allenatore leggono; scrive l'atleta), salvataggio con una funzione del database che fa vincere la modifica più
  recente (modello: `salva_allenamento_giorno`), traccia delle eliminazioni.
- Sincronizzazione: le tabelle in `apps/web/src/sync/tabelle.ts`, in `SCRIVIBILI` (`sync/motore.ts`), **nella
  funzione `cambiamenti_dati`** (una tabella nuova va anche lì: regola di `CLAUDE.md`), nuova versione Dexie (oggi
  9) in `sync/db.ts` con il tipo in `sync/righe.ts`; dopo la migrazione `npm run tipi:db` e il controllo in
  `controllo-database.ts`.
- App: tab Allenamento → riga **"Tacche del mirino"** → pagina con la scelta dell'arco, poi per disciplina la
  posizione del mirino (0–12) e l'elenco delle distanze con il valore (modifica sul posto, salvataggio subito sul
  telefono e invio dopo, come il giorno di allenamento). In una **simulazione**, sotto il titolo, la tacca della sua
  distanza e del suo arco, se c'è.
- Logica pura (distanze da mostrare per arco e classe, interpolazione) in `packages/shared/src/tacche.ts`.

## Test

`tacche.ts`: distanze per arco e classe (Senior olimpico outdoor → solo 70), interpolazione (5→3,00 e 10→4,00 dà
7→3,40; nessuna stima oltre l'ultima). pgTAP: un atleta non legge le tacche di un altro; l'allenatore che lo segue
sì ma non scrive; vince la modifica più recente. Sincronizzazione: invio e scarico (`sync/motore.test.ts`).
Playwright + axe: pagina delle tacche, offline.
