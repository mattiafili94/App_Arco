import Toybox.Lang;

//! Le frecce tirate oggi con l'orologio: contafrecce e simulazioni. Si tiene un conto a parte, perché quelle già
//! mandate escono dalla memoria. `oggi` = [giorno, {id della sessione o simulazione => frecce}].
//! Lo legge anche il riquadro rapido.
module Giornata {
    function frecce(archivio as Archivio, giorno as String) as Number {
        return somma(archivio.leggi("oggi") as Array or Null, giorno);
    }

    //! La somma di quello che c'è in `oggi`, se è di questo giorno.
    (:glance)
    function somma(oggi as Array or Null, giorno as String) as Number {
        if (oggi == null || !giorno.equals(oggi[0] as String)) {
            return 0;
        }
        var conti = (oggi[1] as Dictionary).values();
        var totale = 0;
        for (var i = 0; i < conti.size(); i++) {
            totale += conti[i] as Number;
        }
        return totale;
    }

    //! Quante frecce ha adesso `id`, che è del giorno `di`. Quelle di un altro giorno non si contano.
    function segna(archivio as Archivio, id as String, di as String, quante as Number, giorno as String) as Void {
        if (!di.equals(giorno)) {
            return;
        }
        var oggi = archivio.leggi("oggi") as Array or Null;
        var conti = oggi != null && giorno.equals(oggi[0] as String) ? oggi[1] as Dictionary : {};
        conti[id] = quante;
        archivio.scrivi("oggi", [giorno, conti]);
    }
}
