import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Time;
import Toybox.WatchUi;

//! La schermata di partenza: cambia secondo la fase del collegamento.
class VistaPrincipale extends WatchUi.View {
    hidden var _orologio as Orologio;

    function initialize(orologio as Orologio) {
        View.initialize();
        _orologio = orologio;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var aperta = daContinuare(_orologio);
        if (aperta != null) {
            Tabellone.disegnaPezzi(dc, Riepiloghi.ripresa(dc, aperta, Tabellone.finestrella()));
        } else {
            Disegno.righe(dc, righe());
        }
    }

    //! "Continua la simulazione?" si chiede a orologio collegato, finché non si risponde.
    static function daContinuare(orologio as Orologio) as Simulazione or Null {
        return orologio.proponiRipresa && orologio.collegamento.fase == FASE_COLLEGATO
            ? Chiusura.aperta(orologio.archivio) : null;
    }

    //! Come si riconosce una simulazione: "18 m · 12/60".
    static function descrizione(s as Simulazione) as String {
        return s.nome + " · " + s.frecce.size() + "/" + s.frecceTotali();
    }

    //! Le schermate di quando non si è ancora collegati: preparo, codice, errore.
    static function righeCollegamento(c as Collegamento) as Array<Disegno.Riga> {
        if (c.fase == FASE_CODICE) {
            var righe = [
                new Disegno.Riga(c.codice as String, Graphics.FONT_LARGE, true),
                new Disegno.Riga(
                    c.errore != null ? Testi.errore(c.errore, c.numero) : Testi.di(Rez.Strings.DoveScriverlo),
                    Graphics.FONT_XTINY, false),
            ] as Array<Disegno.Riga>;
            // Con un avviso il titolo non ci sta (Instinct): restano il codice e l'avviso.
            if (c.errore == null) {
                righe = [new Disegno.Riga(Testi.di(Rez.Strings.CodicePer), Graphics.FONT_XTINY, false),
                    righe[0], righe[1]] as Array<Disegno.Riga>;
            }
            return righe;
        }
        if (c.fase == FASE_ERRORE) {
            // Piccolo: con il numero in fondo ci deve stare anche sull'Instinct.
            return [
                new Disegno.Riga(Testi.errore(c.errore, c.numero), Graphics.FONT_XTINY, false),
                new Disegno.Riga(Testi.di(Disegno.touch() ? Rez.Strings.ToccaRiprova : Rez.Strings.PremiRiprova),
                    Graphics.FONT_XTINY, false),
            ] as Array<Disegno.Riga>;
        }
        return [new Disegno.Riga(Testi.di(Rez.Strings.Preparo), Graphics.FONT_SMALL, false)] as Array<Disegno.Riga>;
    }

    hidden function righe() as Array<Disegno.Riga> {
        var c = _orologio.collegamento;
        if (c.fase == FASE_COLLEGATO) {
            var stato = statoInvio();
            var oggi = Giornata.frecce(_orologio.archivio, Tempo.giorno(Time.now().value()));
            var saluto = oggi > 0 ? Lang.format(Testi.di(Rez.Strings.OggiFrecce), [oggi]) : Testi.di(Rez.Strings.Ciao);
            return [
                new Disegno.Riga(stato != null ? stato : saluto,
                    stato != null ? Graphics.FONT_XTINY : Graphics.FONT_SMALL, false),
                new Disegno.Riga(c.nome, Graphics.FONT_LARGE, true),
                new Disegno.Riga(Testi.di(Disegno.touch() ? Rez.Strings.ToccaMenu : Rez.Strings.PremiMenu),
                    Graphics.FONT_XTINY, false),
            ] as Array<Disegno.Riga>;
        }
        return righeCollegamento(c);
    }

    //! La cosa da sapere su simulazioni e contafrecce, o null.
    hidden function statoInvio() as String or Null {
        var archivio = _orologio.archivio;
        var problema = Contatore.problemaDi(archivio);
        if (problema != null) {
            return Testi.problema(problema);
        }
        if (archivio.presa()) {
            return Testi.di(Rez.Strings.ContinuataTelefono);
        }
        var attesa = archivio.inAttesa();
        if (attesa > 0) {
            return Testi.di(Rez.Strings.DaInviare) + " " + attesa;
        }
        if (Chiusura.fineInAttesa(archivio)) {
            return Testi.di(Rez.Strings.FineDaInviare);
        }
        return Contatore.inAttesa(archivio) ? Testi.di(Rez.Strings.ContaDaInviare) : null;
    }
}

//! I comandi: vanno sia con i tasti sia col touch (BehaviorDelegate).
//! Conferma (tasto o tocco) = menu o "riprova"; tasto menu = menu; indietro = esce dall'app. Quando chiede se
//! continuare: conferma = sì, indietro = no.
class ComandiPrincipale extends WatchUi.BehaviorDelegate {
    hidden var _orologio as Orologio;

    function initialize(orologio as Orologio) {
        BehaviorDelegate.initialize();
        _orologio = orologio;
    }

    function onSelect() as Boolean {
        if (VistaPrincipale.daContinuare(_orologio) != null) {
            _orologio.proponiRipresa = false;
            NuovaSimulazione.continua(_orologio);
        } else if (_orologio.collegamento.fase == FASE_COLLEGATO) {
            apriMenu();
        } else {
            _orologio.collegamento.riprova();
        }
        return true;
    }

    function onBack() as Boolean {
        if (VistaPrincipale.daContinuare(_orologio) != null) {
            _orologio.proponiRipresa = false;
            WatchUi.requestUpdate();
            return true;
        }
        return false;
    }

    function onMenu() as Boolean {
        if (_orologio.collegamento.fase == FASE_COLLEGATO) {
            apriMenu();
            return true;
        }
        return false;
    }

    hidden function apriMenu() as Void {
        // Aperto il menu, la domanda è superata ("Continua" è la prima voce).
        _orologio.proponiRipresa = false;
        var archivio = _orologio.archivio;
        var menu = new WatchUi.Menu2({ :title => Rez.Strings.Menu });
        var s = archivio.corrente();
        if (s != null) {
            menu.addItem(new WatchUi.MenuItem(Rez.Strings.Continua, VistaPrincipale.descrizione(s), :continua, null));
        }
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.Contafrecce, null, :conta, null));
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.NuovaSimulazione, null, :nuova, null));
        if (Contatore.problemaDi(archivio) != null) {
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
            NuovaSimulazione.avvia(_orologio);
        } else if (id == :conta) {
            Contafrecce.avvia(_orologio);
        } else if (id == :continua) {
            NuovaSimulazione.apri(_orologio);
        } else if (id == :riprova) {
            _orologio.archivio.riprovaTutte();
            Contatore.riprova(_orologio.archivio);
            _orologio.invio.spedisci(true);
            WatchUi.popView(WatchUi.SLIDE_DOWN);
        } else if (id == :scollega) {
            // Via il menu, poi la domanda: dopo la risposta si torna alla schermata principale.
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            var daMandare = _orologio.archivio.inAttesa() > 0 || Chiusura.fineInAttesa(_orologio.archivio)
                || Contatore.inAttesa(_orologio.archivio);
            var domanda = daMandare ? Rez.Strings.ScollegaConFrecce : Rez.Strings.ScollegaDomanda;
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
