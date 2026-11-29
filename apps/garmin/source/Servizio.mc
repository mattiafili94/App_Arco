import Toybox.Background;
import Toybox.Lang;
import Toybox.System;

//! Il servizio in background: ad app chiusa, ogni 5 minuti, finché ci sono frecce da mandare.
(:background)
class Servizio extends System.ServiceDelegate {
    hidden var _archivio as Archivio;
    hidden var _invio as Invio or Null;

    function initialize() {
        ServiceDelegate.initialize();
        _archivio = new Archivio();
    }

    function onTemporalEvent() as Void {
        var invio = new Invio(new Server(), _archivio, method(:dopo));
        invio.massimo = Configurazione.FRECCE_PER_RICHIESTA_SFONDO;
        invio.sempreTutto = true;
        _invio = invio;
        invio.spedisci(true);
        dopo();
    }

    //! Dopo ogni risposta: se non parte altro, si chiude.
    function dopo() as Void {
        var invio = _invio;
        if (invio == null || invio.inCorso()) {
            return;
        }
        // Non resta niente da riprovare: il servizio non serve più. (Niente riletture: non c'è memoria.)
        if (!invio.daRiprovare) {
            Background.deleteTemporalEvent();
        }
        _invio = null;
        Background.exit(null);
    }
}
