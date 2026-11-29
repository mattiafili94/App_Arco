import Toybox.Lang;
import Toybox.Time;

//! Il segnapunti della simulazione in corso: il valore scelto, conferma e cancella. Solo logica.
class Segnapunti {
    //! La posizione, tra i valori del bersaglio, di quello che si sta per segnare.
    var scelta as Number = 0;

    hidden var _archivio as Archivio;
    hidden var _invio as Invio;

    function initialize(archivio as Archivio, invio as Invio) {
        _archivio = archivio;
        _invio = invio;
        var s = simulazione();
        if (s != null) {
            riparti(s);
        }
    }

    //! Null se la simulazione si è chiusa (passata al telefono, orologio scollegato).
    function simulazione() as Simulazione or Null {
        return _archivio.corrente();
    }

    //! Su = punteggio più alto (i valori sono in ordine dal più alto; ai capi si ricomincia).
    function su() as Void {
        sposta(-1);
    }

    function giu() as Void {
        sposta(1);
    }

    //! Segna la freccia. A fine volée (o piazzola) parte l'invio: mai una richiesta a ogni freccia.
    function conferma(adesso as Number) as Void {
        var s = simulazione();
        if (s == null || scelta >= s.valori.size() || !s.aggiungi(s.valori[scelta], adesso)) {
            return;
        }
        _archivio.salva(s);
        if (s.fineVolee()) {
            _invio.spedisci(true);
        }
    }

    function annulla(adesso as Number) as Void {
        var s = simulazione();
        if (s != null && s.annulla(adesso)) {
            _archivio.salva(s);
            riparti(s);
        }
    }

    //! Uscendo parte anche la volée a metà.
    function esci() as Void {
        _invio.spedisci(true);
    }

    function adesso() as Number {
        return Time.now().value();
    }

    //! Il valore parte da quello della freccia prima.
    hidden function riparti(s as Simulazione) as Void {
        if (s.frecce.size() > 0) {
            scelta = s.frecce[s.frecce.size() - 1];
        }
    }

    hidden function sposta(passo as Number) as Void {
        var s = simulazione();
        if (s != null) {
            scelta = (scelta + passo + s.valori.size()) % s.valori.size();
        }
    }
}
