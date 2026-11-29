# Futuro: smartwatch, foto della volée, app Android

Idee discusse con Mattia il 29/11/2026. L'app per l'orologio è **approvata** (sotto); il resto è piano futuro:
niente codice senza il suo via.

## App per l'orologio — approvata

Il piano approvato il 29/11/2026 (Garmin prima, Wear OS dopo, contafrecce, conteggio automatico nella 1.2) è in
**[orologio/README.md](orologio/README.md)**, con una scheda per ogni PR.

Cambiato o scartato durante la discussione:
- **Wear OS per primo** → no: l'orologio di Mattia è un Garmin Instinct 2X. Wear OS arriva nella 1.1, solo se un
  atleta ha un orologio Wear OS su cui provarla.
- **Codice mostrato dalla web app e scritto sull'orologio** → al contrario: lo mostra l'orologio e si scrive sul
  telefono (più comodo, e lo conferma solo chi è già entrato nell'app).
- **Web Bluetooth per scaricare le frecce senza rete** → tolto: Garmin non lo permette. Le frecce restano
  sull'orologio e partono quando torna la rete.
- **Supabase Realtime** → per ora no: mentre si guarda una simulazione dell'orologio il telefono si aggiorna ogni
  30 secondi.
- **Battito del cuore** durante la gara → per ora no (dati sulla salute, permessi in più).
- **Apple Watch**, un giorno: stesso schema via server; serve un Mac, Swift e l'account Apple Developer (99 €/anno).

## Foto della volée nel segnapunti

1. Prima **"segna sulla foto"**: si scelgono le foto con il selettore del sistema (nessun permesso sulla galleria:
   l'app riceve solo le foto scelte), l'app trova e raddrizza il bersaglio (o 4 tocchi sul bordo), poi si tocca la
   punta di ogni freccia con la lente; i valori si calcolano con la geometria che c'è già (`bersaglio.ts`, posizioni
   salvate in `simulazioni.posizioni`). Le foto restano sul telefono.
2. Poi, solo dopo prove su ~20 foto vere: **suggerimento automatico** dei punti, da confermare. Niente AI sul server.
3. Il trispot dopo il bersaglio singolo e il 122 cm.

## App Android (Capacitor), solo se un giorno serve

Stessa app impacchettata (4–6 PR): notifiche con Firebase (il server dovrebbe mandarle in tutti e due i modi), link
personale collegato all'app, "Aggiungi al calendario"/PDF/link esterni aperti in modo nativo, firma e build
automatica, Play Store in test chiuso. Oggi non dà niente in più agli atleti.
