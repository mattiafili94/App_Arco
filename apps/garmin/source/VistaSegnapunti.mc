import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! La schermata dove si segnano le frecce.
class VistaSegnapunti extends WatchUi.View {
    hidden var _segnapunti as Segnapunti;
    hidden var _archivio as Archivio;

    function initialize(segnapunti as Segnapunti, archivio as Archivio) {
        View.initialize();
        _segnapunti = segnapunti;
        _archivio = archivio;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var s = _segnapunti.simulazione();
        if (s == null) {
            Disegno.righe(dc, [
                new Disegno.Riga(
                    Testi.di(_archivio.presa() ? Rez.Strings.ContinuataTelefono : Rez.Strings.SimulazioneChiusa),
                    Graphics.FONT_SMALL, false),
                new Disegno.Riga(Testi.di(Disegno.touch() ? Rez.Strings.ToccaUscire : Rez.Strings.PremiUscire),
                    Graphics.FONT_XTINY, false),
            ] as Array<Disegno.Riga>);
            return;
        }
        Tabellone.disegna(dc, dati(s, _segnapunti.scelta));
    }

    function dati(s as Simulazione, scelta as Number) as Tabellone.Dati {
        var v = Conti.volee(s);
        var d = new Tabellone.Dati();
        d.unita = s.unita;
        d.posizione = v.volee.toString() + "/" + v.voleeInTutto.toString();
        if (s.prove.size() > 1) {
            d.prova = Testi.di(Rez.Strings.Prova) + " " + v.prova + "/" + s.prove.size();
        }
        for (var i = 0; i < v.frecceVolee; i++) {
            d.frecce.add(i < v.frecce.size() ? v.frecce[i] : "-");
        }
        d.scelta = s.completa() ? null : s.valori[scelta];
        d.totale = Testi.di(Rez.Strings.Tot) + " " + Conti.totale(s);
        if (s.problema != null) {
            d.stato = Testi.problema(s.problema as String);
        } else if (s.completa()) {
            d.stato = Testi.di(Rez.Strings.Completa);
        }
        return d;
    }
}

//! Su/giù scelgono il valore, conferma lo segna, indietro cancella l'ultima (con domanda). Si esce con
//! indietro quando non ci sono frecce, o dal menu (tenere premuto).
class ComandiSegnapunti extends WatchUi.BehaviorDelegate {
    hidden var _segnapunti as Segnapunti;

    function initialize(segnapunti as Segnapunti) {
        BehaviorDelegate.initialize();
        _segnapunti = segnapunti;
    }

    function onSelect() as Boolean {
        if (_segnapunti.simulazione() == null) {
            esci();
        } else {
            _segnapunti.conferma(_segnapunti.adesso());
            WatchUi.requestUpdate();
        }
        return true;
    }

    function onPreviousPage() as Boolean {
        _segnapunti.su();
        WatchUi.requestUpdate();
        return true;
    }

    function onNextPage() as Boolean {
        _segnapunti.giu();
        WatchUi.requestUpdate();
        return true;
    }

    function onBack() as Boolean {
        var s = _segnapunti.simulazione();
        if (s == null || s.frecce.size() == 0) {
            esci();
        } else {
            chiediCancella(_segnapunti, s);
        }
        return true;
    }

    function onMenu() as Boolean {
        var s = _segnapunti.simulazione();
        if (s == null) {
            return false;
        }
        var menu = new WatchUi.Menu2({ :title => Rez.Strings.Menu });
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.Esci, null, :esci, null));
        if (s.frecce.size() > 0) {
            menu.addItem(new WatchUi.MenuItem(Rez.Strings.CancellaFreccia, null, :cancella, null));
        }
        WatchUi.pushView(menu, new ComandiMenuSegnapunti(_segnapunti), WatchUi.SLIDE_UP);
        return true;
    }

    hidden function esci() as Void {
        _segnapunti.esci();
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
    }

    static function chiediCancella(segnapunti as Segnapunti, s as Simulazione) as Void {
        var domanda = Testi.di(Rez.Strings.CancellaDomanda) + " (" + s.valore(s.frecce.size() - 1) + ")";
        WatchUi.pushView(new WatchUi.Confirmation(domanda), new ConfermaCancella(segnapunti),
            WatchUi.SLIDE_IMMEDIATE);
    }
}

class ComandiMenuSegnapunti extends WatchUi.Menu2InputDelegate {
    hidden var _segnapunti as Segnapunti;

    function initialize(segnapunti as Segnapunti) {
        Menu2InputDelegate.initialize();
        _segnapunti = segnapunti;
    }

    function onSelect(voce as WatchUi.MenuItem) as Void {
        // Via il menu.
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        var s = _segnapunti.simulazione();
        if (voce.getId() == :esci) {
            _segnapunti.esci();
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
        } else if (s != null) {
            ComandiSegnapunti.chiediCancella(_segnapunti, s);
        }
    }
}

class ConfermaCancella extends WatchUi.ConfirmationDelegate {
    hidden var _segnapunti as Segnapunti;

    function initialize(segnapunti as Segnapunti) {
        ConfirmationDelegate.initialize();
        _segnapunti = segnapunti;
    }

    function onResponse(risposta as WatchUi.Confirm) as Boolean {
        if (risposta == WatchUi.CONFIRM_YES) {
            _segnapunti.annulla(_segnapunti.adesso());
        }
        return true;
    }
}
