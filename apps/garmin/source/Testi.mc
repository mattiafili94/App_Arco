import Toybox.Lang;
import Toybox.WatchUi;

//! I testi delle schermate (resources/testi/testi.xml).
module Testi {
    function di(id as ResourceId) as String {
        return WatchUi.loadResource(id) as String;
    }

    function errore(errore as Risposte.Errore or Null) as String {
        if (errore == Risposte.ERRORE_TELEFONO) {
            return di(Rez.Strings.ErroreTelefono);
        }
        if (errore == Risposte.ERRORE_RETE) {
            return di(Rez.Strings.ErroreRete);
        }
        if (errore == Risposte.ERRORE_OCCUPATO) {
            return di(Rez.Strings.ErroreOccupato);
        }
        return di(Rez.Strings.ErroreServer);
    }

    //! Perché una simulazione è stata messa da parte.
    function problema(problema as String) as String {
        return di(problema.equals("data") ? Rez.Strings.ControllaOra : Rez.Strings.NonInviata);
    }
}
