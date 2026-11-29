import Toybox.Lang;

//! Indirizzo e chiave del server. Sono pubblici, come nella web app: la chiave "publishable" dà solo
//! le funzioni del database aperte agli orologi. La chiave sviluppatore Garmin invece non va mai nella repo.
(:background)
module Configurazione {
    const INDIRIZZO = "https://flsdchsfdqurwjzpfmtr.supabase.co/rest/v1/rpc/";
    const CHIAVE_PUBBLICA = "sb_publishable_pZX6cN6uuUrqAGqUbCn3IQ_mVAPKooR";

    //! Come l'orologio si presenta nell'app (Impostazioni → Orologio).
    const NOME_OROLOGIO = "Garmin";
    const PIATTAFORMA = "garmin";

    //! Ogni quanto si chiede al server se l'atleta ha scritto il codice.
    const OGNI_MS = 5000;
    //! Il server tiene il codice 10 minuti: poco prima se ne chiede uno nuovo.
    const CODICE_VALE_MS = 570000;

    //! Frecce al massimo in una richiesta: con l'app aperta e in background (32 KB in tutto).
    const FRECCE_PER_RICHIESTA = 24;
    const FRECCE_PER_RICHIESTA_SFONDO = 6;
    //! Dopo un invio non arrivato si riprova ogni tanto (e subito quando torna il telefono).
    const RIPROVA_MS = 30000;
    //! Ad app chiusa: ogni 5 minuti, il minimo che Connect IQ permette.
    const SFONDO_OGNI_S = 300;
}
