import Toybox.Lang;

//! Indirizzo e chiave del server. Sono pubblici, come nella web app: la chiave "publishable" dà solo
//! le funzioni del database aperte agli orologi. La chiave sviluppatore Garmin invece non va mai nella repo.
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
}
