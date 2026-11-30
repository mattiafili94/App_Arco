import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

//! I pezzi dell'app aperta: memoria, collegamento, invio e il timer che li tiene in moto.
class Orologio {
    var archivio as Archivio;
    var collegamento as Collegamento;
    var invio as Invio;
    //! All'apertura, con una simulazione rimasta a metà: la schermata principale chiede se continuarla.
    var proponiRipresa as Boolean = false;
    //! Scelto "Fine e nuova": quella aperta si chiude quando nasce la nuova (non se si torna indietro).
    var chiudiPrima as Boolean = false;
    hidden var _timer as Timer.Timer or Null;

    function initialize() {
        var server = new Server();
        archivio = new Archivio();
        collegamento = new Collegamento(server, archivio, method(:ridisegna));
        invio = new Invio(server, archivio, method(:ridisegna));
        invio.verifica = collegamento.method(:verifica);
    }

    function avvia() as Void {
        collegamento.avvia();
        proponiRipresa = Chiusura.aperta(archivio) != null;
        // Quello rimasto dall'ultima volta.
        invio.spedisci(true);
        var timer = new Timer.Timer();
        timer.start(method(:ogniTanto), Configurazione.OGNI_MS, true);
        _timer = timer;
    }

    function ferma() as Void {
        if (_timer != null) {
            (_timer as Timer.Timer).stop();
        }
    }

    function ogniTanto() as Void {
        var adesso = System.getTimer();
        collegamento.ogniTanto(adesso);
        invio.ogniTanto(adesso, System.getDeviceSettings().phoneConnected);
    }

    function ridisegna() as Void {
        WatchUi.requestUpdate();
    }
}
