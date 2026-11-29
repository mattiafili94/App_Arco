import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! La schermata di partenza: cambia secondo la fase del collegamento.
class VistaPrincipale extends WatchUi.View {
    hidden var _orologio as Orologio;

    function initialize(orologio as Orologio) {
        View.initialize();
        _orologio = orologio;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var c = _orologio.collegamento;
        var righe;
        if (c.fase == FASE_CODICE) {
            righe = [
                new Disegno.Riga(Testi.di(Rez.Strings.CodicePer), Graphics.FONT_XTINY, false),
                new Disegno.Riga(c.codice as String, Graphics.FONT_LARGE, true),
                new Disegno.Riga(
                    c.errore != null ? Testi.errore(c.errore) : Testi.di(Rez.Strings.DoveScriverlo),
                    Graphics.FONT_XTINY, false),
            ];
        } else if (c.fase == FASE_COLLEGATO) {
            var stato = statoInvio();
            righe = [
                new Disegno.Riga(stato != null ? stato : Testi.di(Rez.Strings.Ciao),
                    stato != null ? Graphics.FONT_XTINY : Graphics.FONT_SMALL, false),
                new Disegno.Riga(c.nome, Graphics.FONT_LARGE, true),
                new Disegno.Riga(Testi.di(Disegno.touch() ? Rez.Strings.ToccaMenu : Rez.Strings.PremiMenu),
                    Graphics.FONT_XTINY, false),
            ];
        } else if (c.fase == FASE_ERRORE) {
            righe = [
                new Disegno.Riga(Testi.errore(c.errore), Graphics.FONT_SMALL, false),
                new Disegno.Riga(Testi.di(Disegno.touch() ? Rez.Strings.ToccaRiprova : Rez.Strings.PremiRiprova),
                    Graphics.FONT_XTINY, false),
            ];
        } else {
            righe = [new Disegno.Riga(Testi.di(Rez.Strings.Preparo), Graphics.FONT_SMALL, false)];
        }
        Disegno.righe(dc, righe as Array<Disegno.Riga>);
    }

    //! La cosa da sapere sulle simulazioni, o null.
    hidden function statoInvio() as String or Null {
        var archivio = _orologio.archivio;
        var problema = archivio.problema();
        if (problema != null) {
            return Testi.problema(problema);
        }
        if (archivio.presa()) {
            return Testi.di(Rez.Strings.ContinuataTelefono);
        }
        var attesa = archivio.inAttesa();
        return attesa > 0 ? Testi.di(Rez.Strings.DaInviare) + " " + attesa : null;
    }
}

//! I comandi: vanno sia con i tasti sia col touch (BehaviorDelegate).
//! Conferma (tasto o tocco) = menu o "riprova"; tasto menu = menu; indietro = esce dall'app.
class ComandiPrincipale extends WatchUi.BehaviorDelegate {
    hidden var _orologio as Orologio;

    function initialize(orologio as Orologio) {
        BehaviorDelegate.initialize();
        _orologio = orologio;
    }

    function onSelect() as Boolean {
        if (_orologio.collegamento.fase == FASE_COLLEGATO) {
            apriMenu();
        } else {
            _orologio.collegamento.riprova();
        }
        return true;
    }

    function onMenu() as Boolean {
        if (_orologio.collegamento.fase == FASE_COLLEGATO) {
            apriMenu();
            return true;
        }
        return false;
    }

    hidden function apriMenu() as Void {
        var archivio = _orologio.archivio;
        var menu = new WatchUi.Menu2({ :title => Rez.Strings.Menu });
        var s = archivio.corrente();
        if (s != null) {
            menu.addItem(new WatchUi.MenuItem(Rez.Strings.Continua,
                s.nome + " · " + s.frecce.size() + "/" + s.frecceTotali(), :continua, null));
        }
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.NuovaSimulazione, null, :nuova, null));
        if (archivio.problema() != null) {
            menu.addItem(new WatchUi.MenuItem(Rez.Strings.RiprovaInvio, null, :riprova, null));
        }
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.Scollega, null, :scollega, null));
        // "Continuata sul telefono" si è visto.
        archivio.presaVista();
        WatchUi.pushView(menu, new ComandiMenu(_orologio), WatchUi.SLIDE_UP);
    }
}

class ComandiMenu extends WatchUi.Menu2InputDelegate {
    hidden var _orologio as Orologio;

    function initialize(orologio as Orologio) {
        Menu2InputDelegate.initialize();
        _orologio = orologio;
    }

    function onSelect(voce as WatchUi.MenuItem) as Void {
        var id = voce.getId();
        if (id == :nuova) {
            NuovaSimulazione.menuFormati(_orologio);
        } else if (id == :continua) {
            NuovaSimulazione.apri(_orologio);
        } else if (id == :riprova) {
            _orologio.archivio.riprovaTutte();
            _orologio.invio.spedisci(true);
            WatchUi.popView(WatchUi.SLIDE_DOWN);
        } else if (id == :scollega) {
            // Via il menu, poi la domanda: dopo la risposta si torna alla schermata principale.
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            var domanda = _orologio.archivio.inAttesa() > 0
                ? Rez.Strings.ScollegaConFrecce : Rez.Strings.ScollegaDomanda;
            WatchUi.pushView(new WatchUi.Confirmation(Testi.di(domanda)),
                new ConfermaScollega(_orologio.collegamento), WatchUi.SLIDE_IMMEDIATE);
        }
    }
}

class ConfermaScollega extends WatchUi.ConfirmationDelegate {
    hidden var _collegamento as Collegamento;

    function initialize(collegamento as Collegamento) {
        ConfirmationDelegate.initialize();
        _collegamento = collegamento;
    }

    function onResponse(risposta as WatchUi.Confirm) as Boolean {
        if (risposta == WatchUi.CONFIRM_YES) {
            _collegamento.scollega();
        }
        return true;
    }
}
