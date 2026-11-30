import Toybox.Lang;

//! "Fine" e le simulazioni rimaste aperte. Serve solo con l'app aperta: sta fuori da `Archivio`, che pesa anche
//! in background.
module Chiusura {
    //! La simulazione è finita: non si segna più, e resta in memoria finché il server non l'ha saputo.
    function concludi(archivio as Archivio, s as Simulazione, adesso as Number) as Void {
        s.conclusa = true;
        if (adesso > s.modificata) {
            s.modificata = adesso;
        }
        archivio.salva(s);
        if (s.id.equals(archivio.idCorrente())) {
            archivio.togli("corrente");
        }
    }

    //! La simulazione con delle frecce rimasta aperta: quella da proporre di continuare (o di chiudere).
    function aperta(archivio as Archivio) as Simulazione or Null {
        var s = archivio.corrente();
        return s != null && s.frecce.size() > 0 ? s : null;
    }

    //! C'è un "Fine" che il server non ha ancora (anche senza frecce da mandare).
    function fineInAttesa(archivio as Archivio) as Boolean {
        var ids = archivio.elenco();
        for (var i = 0; i < ids.size(); i++) {
            var s = archivio.simulazione(ids[i]);
            if (s != null && s.conclusa) {
                return true;
            }
        }
        return false;
    }
}
