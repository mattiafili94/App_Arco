import Toybox.Application;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

class ArcoApp extends Application.AppBase {
    hidden var _collegamento as Collegamento;
    hidden var _timer as Timer.Timer or Null;

    function initialize() {
        AppBase.initialize();
        _collegamento = new Collegamento(new Server(), new Archivio(), method(:ridisegna));
    }

    function onStart(stato as Dictionary?) as Void {
        _collegamento.avvia();
        _timer = new Timer.Timer();
        (_timer as Timer.Timer).start(method(:ogniTanto), Configurazione.OGNI_MS, true);
    }

    function onStop(stato as Dictionary?) as Void {
        if (_timer != null) {
            (_timer as Timer.Timer).stop();
        }
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        return [new VistaPrincipale(_collegamento), new ComandiPrincipale(_collegamento)];
    }

    function ogniTanto() as Void {
        _collegamento.ogniTanto(System.getTimer());
    }

    function ridisegna() as Void {
        WatchUi.requestUpdate();
    }
}
