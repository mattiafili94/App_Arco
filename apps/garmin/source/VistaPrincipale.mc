import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! L'unica schermata della PR 5: cambia secondo la fase del collegamento.
class VistaPrincipale extends WatchUi.View {
    hidden var _collegamento as Collegamento;

    function initialize(collegamento as Collegamento) {
        View.initialize();
        _collegamento = collegamento;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var c = _collegamento;
        var righe;
        if (c.fase == FASE_CODICE) {
            righe = [
                new Disegno.Riga(testo(Rez.Strings.CodicePer), Graphics.FONT_XTINY, false),
                new Disegno.Riga(c.codice as String, Graphics.FONT_LARGE, true),
                new Disegno.Riga(
                    c.errore != null ? testoErrore(c.errore) : testo(Rez.Strings.DoveScriverlo),
                    Graphics.FONT_XTINY, false),
            ];
        } else if (c.fase == FASE_COLLEGATO) {
            righe = [
                new Disegno.Riga(testo(Rez.Strings.Ciao), Graphics.FONT_SMALL, false),
                new Disegno.Riga(c.nome, Graphics.FONT_LARGE, true),
                new Disegno.Riga(testo(Disegno.touch() ? Rez.Strings.ToccaMenu : Rez.Strings.PremiMenu),
                    Graphics.FONT_XTINY, false),
            ];
        } else if (c.fase == FASE_ERRORE) {
            righe = [
                new Disegno.Riga(testoErrore(c.errore), Graphics.FONT_SMALL, false),
                new Disegno.Riga(testo(Disegno.touch() ? Rez.Strings.ToccaRiprova : Rez.Strings.PremiRiprova),
                    Graphics.FONT_XTINY, false),
            ];
        } else {
            righe = [new Disegno.Riga(testo(Rez.Strings.Preparo), Graphics.FONT_SMALL, false)];
        }
        Disegno.righe(dc, righe as Array<Disegno.Riga>);
    }

    hidden function testo(id as ResourceId) as String {
        return WatchUi.loadResource(id) as String;
    }

    hidden function testoErrore(errore as Risposte.Errore or Null) as String {
        if (errore == Risposte.ERRORE_TELEFONO) {
            return testo(Rez.Strings.ErroreTelefono);
        }
        if (errore == Risposte.ERRORE_RETE) {
            return testo(Rez.Strings.ErroreRete);
        }
        if (errore == Risposte.ERRORE_OCCUPATO) {
            return testo(Rez.Strings.ErroreOccupato);
        }
        return testo(Rez.Strings.ErroreServer);
    }
}

//! I comandi: vanno sia con i tasti sia col touch (BehaviorDelegate).
//! Conferma (tasto o tocco) = menu o "riprova"; tasto menu = menu; indietro = esce dall'app.
class ComandiPrincipale extends WatchUi.BehaviorDelegate {
    hidden var _collegamento as Collegamento;

    function initialize(collegamento as Collegamento) {
        BehaviorDelegate.initialize();
        _collegamento = collegamento;
    }

    function onSelect() as Boolean {
        if (_collegamento.fase == FASE_COLLEGATO) {
            apriMenu();
        } else {
            _collegamento.riprova();
        }
        return true;
    }

    function onMenu() as Boolean {
        if (_collegamento.fase == FASE_COLLEGATO) {
            apriMenu();
            return true;
        }
        return false;
    }

    hidden function apriMenu() as Void {
        var menu = new WatchUi.Menu2({ :title => Rez.Strings.Menu });
        // La PR 6 aggiunge qui "Nuova simulazione", prima di "Scollega".
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.Scollega, null, :scollega, null));
        WatchUi.pushView(menu, new ComandiMenu(_collegamento), WatchUi.SLIDE_UP);
    }
}

class ComandiMenu extends WatchUi.Menu2InputDelegate {
    hidden var _collegamento as Collegamento;

    function initialize(collegamento as Collegamento) {
        Menu2InputDelegate.initialize();
        _collegamento = collegamento;
    }

    function onSelect(voce as WatchUi.MenuItem) as Void {
        if (voce.getId() == :scollega) {
            // Via il menu, poi la domanda: dopo la risposta si torna alla schermata principale.
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            WatchUi.pushView(
                new WatchUi.Confirmation(WatchUi.loadResource(Rez.Strings.ScollegaDomanda) as String),
                new ConfermaScollega(_collegamento),
                WatchUi.SLIDE_IMMEDIATE);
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
