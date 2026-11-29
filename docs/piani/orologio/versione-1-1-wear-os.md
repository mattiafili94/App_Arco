# Versione 1.1 — App Wear OS (dopo la 1.0, solo se un atleta ha un orologio Wear OS)

Stesse funzioni dell'app Garmin, stesso server (nessuna modifica al database: le funzioni `orologio_*` valgono già
per `piattaforma = 'wearos'`), stesso file dei formati (PR 4). Le schede si scrivono quando si parte, sul modello
delle PR 5–8 e 10:

1. **W5** base in `apps/wear/` (Kotlin, Compose per Wear OS) con il suo `CLAUDE.md`, collegamento con codice —
   **Opus**. Serve Android Studio sul PC di Mattia; plugin consigliato: `kotlin-lsp` (ufficiale).
2. **W6** nuova simulazione, tastierino touch (pulsanti grandi, solo i valori del bersaglio), coda offline con
   invio in background — Sonnet alto.
3. **W7** riepiloghi, vibrazioni, riprendi simulazione — Sonnet alto.
4. **W8** Play Store in test chiuso (Play Console, 25 $ una volta, account di Mattia) — Sonnet medio.
5. **W10** contafrecce e tile — Sonnet alto.

Prima di partire: chi ha un Wear OS lo presta per le prove (l'emulatore non basta per vibrazione e batteria).
