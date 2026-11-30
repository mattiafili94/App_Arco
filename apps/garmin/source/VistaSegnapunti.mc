import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Timer;
import Toybox.WatchUi;

//! La schermata dove si segnano le frecce, con il riepilogo di fine volée e quello dopo "Fine".
class VistaSegnapunti extends WatchUi.View {
    hidden var _segnapunti as Segnapunti;
    hidden var _archivio as Archivio;

    function initialize(segnapunti as Segnapunti, archivio as Archivio) {
        View.initialize();
        _segnapunti = segnapunti;
        _archivio = archivio;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var riepilogo = _segnapunti.riepilogo;
        if (riepilogo != null) {
            Tabellone.disegnaPezzi(dc, Riepiloghi.fine(dc, riepilogo, _segnapunti.pagina,
                _segnapunti.statoConclusa(), Tabellone.finestrella()));
            return;
        }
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
        var pausa = _segnapunti.pausa;
        if (pausa != null) {
            Tabellone.disegnaPezzi(dc, Riepiloghi.volee(dc, s, pausa, Tabellone.finestrella()));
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
        // Le frecce delle volée finite che il server non ha ancora: se è partito tutto non si dice niente.
        var indietro = s.confine() - s.confermate;
        if (s.problema != null) {
            d.stato = Testi.problema(s.problema as String);
        } else if (s.completa()) {
            d.stato = Testi.di(Disegno.touch() ? Rez.Strings.ToccaFine : Rez.Strings.PremiFine);
        } else if (indietro > 0) {
            d.stato = Testi.di(Rez.Strings.DaInviare) + " " + indietro;
        }
        return d;
    }
}

//! Su/giù scelgono il valore, conferma lo segna, indietro cancella l'ultima (con domanda). A simulazione completa
//! conferma chiede "Fine". Si esce con indietro quando non ci sono frecce, o dal menu (tenere premuto), dove c'è
//! anche "Fine".
class ComandiSegnapunti extends WatchUi.BehaviorDelegate {
    hidden var _segnapunti as Segnapunti;
    //! Fa sparire il riepilogo di fine volée.
    hidden var _timer as Timer.Timer or Null;

    function initialize(segnapunti as Segnapunti) {
        BehaviorDelegate.initialize();
        _segnapunti = segnapunti;
    }

    function onSelect() as Boolean {
        var prima = _segnapunti.pausa;
        var azione = _segnapunti.premi(_segnapunti.adesso());
        if (azione == AZIONE_ESCI) {
            esci();
            return true;
        }
        if (azione == AZIONE_CHIEDI_FINE) {
            chiediFine(_segnapunti);
        } else if (prima == null && _segnapunti.pausa != null) {
            avviaTimer();
        }
        WatchUi.requestUpdate();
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
        var azione = _segnapunti.indietro();
        var s = _segnapunti.simulazione();
        if (azione == AZIONE_ESCI) {
            esci();
        } else if (s != null) {
            chiediCancella(_segnapunti, s);
        }
        return true;
    }

    function onMenu() as Boolean {
        var s = _segnapunti.simulazione();
        if (s == null || _segnapunti.riepilogo != null) {
            return false;
        }
        _segnapunti.chiudiPausa();
        var menu = new WatchUi.Menu2({ :title => Rez.Strings.Menu });
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.Esci, null, :esci, null));
        if (s.frecce.size() > 0) {
            menu.addItem(new WatchUi.MenuItem(Rez.Strings.Fine, null, :fine, null));
            menu.addItem(new WatchUi.MenuItem(Rez.Strings.CancellaFreccia, null, :cancella, null));
        }
        WatchUi.pushView(menu, new ComandiMenuSegnapunti(_segnapunti), WatchUi.SLIDE_UP);
        return true;
    }

    function finePausa() as Void {
        _segnapunti.chiudiPausa();
        WatchUi.requestUpdate();
    }

    hidden function avviaTimer() as Void {
        if (_timer != null) {
            (_timer as Timer.Timer).stop();
        }
        var timer = new Timer.Timer();
        timer.start(method(:finePausa), Segnapunti.PAUSA_MS, false);
        _timer = timer;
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

    //! La domanda di "Fine": se mancano frecce lo dice.
    static function domandaFine(s as Simulazione) as String {
        var mancano = s.frecceTotali() - s.frecce.size();
        return mancano > 0
            ? Lang.format(Testi.di(Rez.Strings.FineMancano), [mancano])
            : Testi.di(Rez.Strings.FineDomanda);
    }

    static function chiediFine(segnapunti as Segnapunti) as Void {
        var s = segnapunti.simulazione();
        if (s != null) {
            WatchUi.pushView(new WatchUi.Confirmation(domandaFine(s)), new ConfermaFine(segnapunti),
                WatchUi.SLIDE_IMMEDIATE);
        }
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
        } else if (voce.getId() == :fine) {
            ComandiSegnapunti.chiediFine(_segnapunti);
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

//! Dopo il sì la stessa schermata del segnapunti mostra il riepilogo.
class ConfermaFine extends WatchUi.ConfirmationDelegate {
    hidden var _segnapunti as Segnapunti;

    function initialize(segnapunti as Segnapunti) {
        ConfirmationDelegate.initialize();
        _segnapunti = segnapunti;
    }

    function onResponse(risposta as WatchUi.Confirm) as Boolean {
        if (risposta == WatchUi.CONFIRM_YES) {
            _segnapunti.concludi(_segnapunti.adesso());
        }
        return true;
    }
}
