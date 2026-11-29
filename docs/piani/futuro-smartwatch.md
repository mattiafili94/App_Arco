# Futuro: smartwatch, foto della volée, app Android

Idee discusse con Mattia il 29/11/2026. **Piano futuro**: niente codice senza il suo via.

## App per smartwatch (Wear OS)

- **Niente APK sul telefono**: resta la web app per tutti. L'orologio ha un'app sua (Kotlin), con un tastierino
  grande per segnare le frecce.
- Si collega una volta al profilo con un **codice breve** mostrato dalla web app e digitato sull'orologio.
- **Strada principale: orologio → server** (internet tramite il Bluetooth del telefono o il Wi-Fi). La web app riceve
  le frecce con la sincronizzazione (eventualmente in tempo reale con Supabase Realtime). Senza rete l'orologio
  tiene le frecce in memoria e le manda dopo.
- **Strada facoltativa: Web Bluetooth** (solo Chrome Android, pagina aperta e schermo acceso, un tocco per
  collegarsi): pulsante "Collega orologio" a fine simulazione per scaricare le frecce senza rete. Mai come
  collegamento in diretta durante il tiro.
- **Niente doppioni né versioni diverse**:
  1. ogni freccia ha un **codice unico** creato sull'orologio; le frecce si **uniscono**, non si sostituisce la riga
     intera (oggi in `simulazioni` vince la riga più recente: con due strade si perderebbero frecce);
  2. una simulazione in corso ha **un solo padrone**: iniziata sull'orologio la scrive solo lui, il telefono la mostra
     in sola lettura ("In corso sull'orologio"); finita, le correzioni si fanno dal telefono come oggi.
  Serve quindi un nuovo modo di salvare le simulazioni dell'orologio (frecce singole), senza rompere quelle di oggi.
- **Notifiche sull'orologio**: già gratis (Android copia sull'orologio le notifiche del telefono, anche della web app).
- **Installazione**: Play Store in **test chiuso** (Play Console, 25 $ una volta); un'app solo per orologio è
  permessa. Senza store su Wear OS serve la modalità sviluppatore: va bene per Mattia, non per gli atleti.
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
