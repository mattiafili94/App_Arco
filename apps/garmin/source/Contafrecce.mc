import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Time;
import Toybox.WatchUi;

//! Le schermate del contafrecce: la scelta dell'arco, il numero grande e la pausa.
module Contafrecce {
    //! La voce "Contafrecce": riprende la sessione di oggi, altrimenti chiede l'arco. Prende il posto del menu.
    function avvia(orologio as Orologio) as Void {
        if (Contatore.aperta(orologio.archivio, Time.now().value())) {
            apri(orologio);
            return;
        }
        var menu = new WatchUi.Menu2({ :title => Rez.Strings.Arco });
        var archi = Contatore.archi(orologio.archivio);
        for (var i = 0; i < archi.size(); i++) {
            menu.addItem(new WatchUi.MenuItem(nomeArco(archi[i]), archi[i], archi[i], null));
        }
        WatchUi.switchToView(menu, new SceltaArco(orologio), WatchUi.SLIDE_LEFT);
    }

    function nomeArco(codice as String) as ResourceId {
        if (codice.equals("CO")) {
            return Rez.Strings.ArcoCO;
        }
        if (codice.equals("AN")) {
            return Rez.Strings.ArcoAN;
        }
        if (codice.equals("AI")) {
            return Rez.Strings.ArcoAI;
        }
        if (codice.equals("LB")) {
            return Rez.Strings.ArcoLB;
        }
        return Rez.Strings.ArcoOL;
    }

    function apri(orologio as Orologio) as Void {
        var contatore = new Contatore(orologio.archivio, orologio.invio);
        WatchUi.switchToView(new VistaContafrecce(orologio.archivio), new ComandiContafrecce(orologio.archivio,
            contatore), WatchUi.SLIDE_LEFT);
    }

    //! Il numero grande, le frecce di oggi e l'arco (nella finestrella dell'Instinct).
    function pezzi(dc as Graphics.Dc, frecce as Number, oggi as Number, arco as String,
            tonda as Array<Number> or Null) as Array<Tabellone.Pezzo> {
        var pezzi = [] as Array<Tabellone.Pezzo>;
        var colonna = [] as Array<Tabellone.Pezzo>;
        var sopra = dc.getHeight() * 6 / 100;
        if (tonda != null) {
            sopra = Tabellone.intestazione(dc, Testi.di(Rez.Strings.Oggi), oggi.toString(), tonda, pezzi, colonna);
            pezzi.add(Tabellone.inFinestrella(dc, arco, Graphics.FONT_SMALL, tonda));
        }
        var titolo = Testi.di(Rez.Strings.Contafrecce);
        colonna.add(new Tabellone.Pezzo(dc, tonda == null ? titolo + " " + arco : titolo, Graphics.FONT_XTINY));
        var font = dc.getFontHeight(Graphics.FONT_NUMBER_HOT) <= dc.getHeight() * 35 / 100
            ? Graphics.FONT_NUMBER_HOT : Graphics.FONT_NUMBER_MEDIUM;
        colonna.add(new Tabellone.Pezzo(dc, frecce.toString(), font));
        if (tonda == null) {
            colonna.add(new Tabellone.Pezzo(dc, Testi.di(Rez.Strings.Oggi) + " " + oggi, Graphics.FONT_XTINY));
        }
        var aiuto = frecce == 0 ? Rez.Strings.SuGiuConta
            : (Disegno.touch() ? Rez.Strings.ToccaPausa : Rez.Strings.PremiPausa);
        colonna.add(new Tabellone.Pezzo(dc, Testi.di(aiuto), Graphics.FONT_XTINY));
        Tabellone.incolonna(dc, colonna, sopra, pezzi);
        return pezzi;
    }
}

class VistaContafrecce extends WatchUi.View {
    hidden var _archivio as Archivio;

    function initialize(archivio as Archivio) {
        View.initialize();
        _archivio = archivio;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var riga = Contatore.corrente(_archivio);
        // Chiusa dal menu di pausa o con "Scollega": la schermata sta per andarsene.
        if (riga == null) {
            Disegno.righe(dc, [] as Array<Disegno.Riga>);
            return;
        }
        var oggi = Giornata.frecce(_archivio, Tempo.giorno(Time.now().value()));
        Tabellone.disegnaPezzi(dc, Contafrecce.pezzi(dc, riga["frecce"] as Number, oggi, riga["arco"] as String,
            Tabellone.finestrella()));
    }
}

//! Su = +1, giù = −1: tasti UP/DOWN e scorrimento nello stesso verso. Per questo si usano `onKey` e `onSwipe` e non
//! "pagina prima/dopo", che sui touch ha il verso opposto. Conferma (o tocco) e menu = pausa; indietro = esce, e la
//! sessione resta aperta.
class ComandiContafrecce extends WatchUi.BehaviorDelegate {
    hidden var _archivio as Archivio;
    hidden var _contatore as Contatore;

    function initialize(archivio as Archivio, contatore as Contatore) {
        BehaviorDelegate.initialize();
        _archivio = archivio;
        _contatore = contatore;
    }

    function onKey(evento as WatchUi.KeyEvent) as Boolean {
        var tasto = evento.getKey();
        if (tasto == WatchUi.KEY_UP) {
            return conta(1);
        }
        if (tasto == WatchUi.KEY_DOWN) {
            return conta(-1);
        }
        return false;
    }

    function onSwipe(evento as WatchUi.SwipeEvent) as Boolean {
        var verso = evento.getDirection();
        if (verso == WatchUi.SWIPE_UP) {
            return conta(1);
        }
        if (verso == WatchUi.SWIPE_DOWN) {
            return conta(-1);
        }
        return false;
    }

    function onSelect() as Boolean {
        return pausa();
    }

    function onMenu() as Boolean {
        return pausa();
    }

    function onBack() as Boolean {
        _contatore.invia();
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        return true;
    }

    hidden function conta(passo as Number) as Boolean {
        _contatore.conta(passo, Time.now().value());
        WatchUi.requestUpdate();
        return true;
    }

    hidden function pausa() as Boolean {
        var riga = Contatore.corrente(_archivio);
        if (riga == null) {
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
            return true;
        }
        var menu = new WatchUi.Menu2({ :title => Rez.Strings.Pausa });
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.Continua, null, :continua, null));
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.ChiudiSessione,
            Testi.di(Rez.Strings.Frecce) + " " + (riga["frecce"] as Number), :chiudi, null));
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.Esci, Rez.Strings.SiRiprende, :esci, null));
        WatchUi.pushView(menu, new ComandiPausa(_contatore), WatchUi.SLIDE_UP);
        return true;
    }
}

class ComandiPausa extends WatchUi.Menu2InputDelegate {
    hidden var _contatore as Contatore;

    function initialize(contatore as Contatore) {
        Menu2InputDelegate.initialize();
        _contatore = contatore;
    }

    function onSelect(voce as WatchUi.MenuItem) as Void {
        // Via il menu.
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        var id = voce.getId();
        if (id == :chiudi) {
            _contatore.chiudi(Time.now().value());
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
        } else if (id == :esci) {
            _contatore.invia();
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
        }
    }
}

class SceltaArco extends WatchUi.Menu2InputDelegate {
    hidden var _orologio as Orologio;

    function initialize(orologio as Orologio) {
        Menu2InputDelegate.initialize();
        _orologio = orologio;
    }

    function onSelect(voce as WatchUi.MenuItem) as Void {
        Contatore.nuova(_orologio.archivio, voce.getId() as String, Time.now().value());
        Contafrecce.apri(_orologio);
    }
}
