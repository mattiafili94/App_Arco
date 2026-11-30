import Toybox.Application;
import Toybox.Background;
import Toybox.Lang;
import Toybox.System;
import Toybox.Time;
import Toybox.WatchUi;

//! La stessa classe parte con l'app aperta e per il servizio in background: quello che serve solo allo schermo
//! sta in `Orologio`, creato soltanto con l'app aperta. Serve anche al riquadro rapido (glance).
(:background, :glance)
class ArcoApp extends Application.AppBase {
    hidden var _orologio as Orologio or Null;

    function initialize() {
        AppBase.initialize();
    }

    (:typecheck([disableBackgroundCheck, disableGlanceCheck]))
    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        // Con l'app aperta spedisce lei: il servizio in background si ferma.
        Background.deleteTemporalEvent();
        var orologio = new Orologio();
        _orologio = orologio;
        orologio.avvia();
        return [new VistaPrincipale(orologio), new ComandiPrincipale(orologio)];
    }

    (:typecheck([disableBackgroundCheck, disableGlanceCheck]))
    function onStop(stato as Dictionary?) as Void {
        if (_orologio == null) {
            return;
        }
        (_orologio as Orologio).ferma();
        // Restano frecce da mandare: ci prova il servizio, anche ad app chiusa.
        var archivio = new Archivio();
        if (archivio.daSpedire() || Contatore.inAttesa(archivio)) {
            try {
                Background.registerForTemporalEvent(new Time.Duration(Configurazione.SFONDO_OGNI_S));
            } catch (e instanceof Background.InvalidBackgroundTimeException) {
                // Troppo presto dall'ultimo giro: le frecce partono alla prossima apertura.
            }
        } else {
            Background.deleteTemporalEvent();
        }
    }

    (:typecheck(disableGlanceCheck))
    function getServiceDelegate() as [System.ServiceDelegate] {
        return [new Servizio()];
    }

    //! Il riquadro nell'elenco dei riquadri: solo sugli orologi che lo permettono a un'app (gli altri non lo
    //! chiamano mai, per esempio l'Instinct 2X).
    (:glance, :typecheck(disableBackgroundCheck))
    function getGlanceView() {
        return [new Riquadro()];
    }
}
