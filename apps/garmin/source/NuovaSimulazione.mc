import Toybox.Lang;
import Toybox.Time;
import Toybox.WatchUi;

//! "Nuova simulazione": formato, poi la distanza (outdoor) e il bersaglio, quando c'è da scegliere. In ogni menu
//! la scelta dell'ultima volta è in cima. Ogni menu prende il posto del precedente.
module NuovaSimulazione {
    //! La voce "Nuova simulazione". Se ce n'è una aperta con delle frecce, prima si chiede se chiuderla: lasciata
    //! aperta, sull'orologio non si riprende più (si finisce dal telefono).
    function avvia(orologio as Orologio) as Void {
        orologio.chiudiPrima = false;
        var aperta = Chiusura.aperta(orologio.archivio);
        if (aperta == null) {
            menuFormati(orologio);
            return;
        }
        var menu = new WatchUi.Menu2({ :title => Rez.Strings.Aperta });
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.FineENuova, VistaPrincipale.descrizione(aperta), :chiudi, null));
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.LasciaAperta, Rez.Strings.FinisciTelefono, :lascia, null));
        WatchUi.switchToView(menu, new SceltaAperta(orologio), WatchUi.SLIDE_LEFT);
    }

    function menuFormati(orologio as Orologio) as Void {
        var ultima = orologio.archivio.ultimaScelta();
        var formati = Formati.elenco(Formati.carica(), ultima == null ? null : ultima[0] as String);
        var menu = new WatchUi.Menu2({ :title => Rez.Strings.Formato });
        for (var i = 0; i < formati.size(); i++) {
            menu.addItem(new WatchUi.MenuItem(formati[i]["etichetta"] as String, null,
                formati[i]["codice"] as String, null));
        }
        WatchUi.switchToView(menu, new SceltaFormato(orologio), WatchUi.SLIDE_LEFT);
    }

    //! Dopo il formato: la distanza, se ce n'è da scegliere.
    function distanza(orologio as Orologio, formato as String) as Void {
        var distanze = Formati.formato(Formati.carica(), formato)["distanze"] as Array<Dictionary>;
        if (distanze.size() == 0) {
            bersaglio(orologio, formato, null);
            return;
        }
        var ultima = orologio.archivio.ultimaScelta();
        var menu = new WatchUi.Menu2({ :title => Rez.Strings.Distanza });
        var prima = ultima == null ? null : ultima[1] as Number or Null;
        for (var giro = 0; giro < 2; giro++) {
            for (var i = 0; i < distanze.size(); i++) {
                var metri = distanze[i]["distanza"] as Number;
                if ((giro == 0) == (prima != null && prima == metri)) {
                    menu.addItem(new WatchUi.MenuItem(distanze[i]["etichetta"] as String, null, metri, null));
                }
            }
        }
        WatchUi.switchToView(menu, new SceltaDistanza(orologio, formato), WatchUi.SLIDE_LEFT);
    }

    //! Dopo la distanza: il bersaglio, se più di uno.
    function bersaglio(orologio as Orologio, formato as String, metri as Number or Null) as Void {
        var dati = Formati.carica();
        var bersagli = Formati.formato(dati, formato)["bersagli"] as Array<String>;
        if (bersagli.size() == 1) {
            inizia(orologio, formato, metri, bersagli[0]);
            return;
        }
        var ultima = orologio.archivio.ultimaScelta();
        var menu = new WatchUi.Menu2({ :title => Rez.Strings.Bersaglio });
        var prima = ultima == null ? null : ultima[2] as String;
        for (var giro = 0; giro < 2; giro++) {
            for (var i = 0; i < bersagli.size(); i++) {
                if ((giro == 0) == bersagli[i].equals(prima)) {
                    menu.addItem(new WatchUi.MenuItem(Formati.etichettaBersaglio(dati, bersagli[i]), null,
                        bersagli[i], null));
                }
            }
        }
        WatchUi.switchToView(menu, new SceltaBersaglio(orologio, formato, metri), WatchUi.SLIDE_LEFT);
    }

    function inizia(orologio as Orologio, formato as String, metri as Number or Null, bersaglio as String)
            as Void {
        var s = Formati.nuova(Formati.carica(), formato, metri, bersaglio, Time.now().value());
        orologio.archivio.salvaScelta(formato, metri, bersaglio);
        passaA(orologio, s, Time.now().value());
        apri(orologio);
    }

    //! La nuova prende il posto di quella di prima, chiudendola se si è scelto "Fine e nuova".
    function passaA(orologio as Orologio, s as Simulazione, adesso as Number) as Void {
        var prima = Chiusura.aperta(orologio.archivio);
        if (orologio.chiudiPrima && prima != null) {
            Chiusura.concludi(orologio.archivio, prima, adesso);
        }
        // L'invio ne legge un'altra copia: questa non serve più.
        prima = null;
        orologio.chiudiPrima = false;
        orologio.archivio.nuovaCorrente(s);
        // Quella di prima, se aveva frecce a metà volée o "Fine", parte adesso.
        orologio.invio.spedisci(false);
    }

    //! Il segnapunti della simulazione in corso, al posto del menu.
    function apri(orologio as Orologio) as Void {
        var segnapunti = new Segnapunti(orologio.archivio, orologio.invio);
        WatchUi.switchToView(new VistaSegnapunti(segnapunti, orologio.archivio),
            new ComandiSegnapunti(segnapunti), WatchUi.SLIDE_LEFT);
    }

    //! Il segnapunti sopra la schermata principale ("Continua la simulazione?").
    function continua(orologio as Orologio) as Void {
        var segnapunti = new Segnapunti(orologio.archivio, orologio.invio);
        WatchUi.pushView(new VistaSegnapunti(segnapunti, orologio.archivio),
            new ComandiSegnapunti(segnapunti), WatchUi.SLIDE_LEFT);
    }
}

class SceltaAperta extends WatchUi.Menu2InputDelegate {
    hidden var _orologio as Orologio;

    function initialize(orologio as Orologio) {
        Menu2InputDelegate.initialize();
        _orologio = orologio;
    }

    function onSelect(voce as WatchUi.MenuItem) as Void {
        _orologio.chiudiPrima = voce.getId() == :chiudi;
        NuovaSimulazione.menuFormati(_orologio);
    }
}

class SceltaFormato extends WatchUi.Menu2InputDelegate {
    hidden var _orologio as Orologio;

    function initialize(orologio as Orologio) {
        Menu2InputDelegate.initialize();
        _orologio = orologio;
    }

    function onSelect(voce as WatchUi.MenuItem) as Void {
        NuovaSimulazione.distanza(_orologio, voce.getId() as String);
    }
}

class SceltaDistanza extends WatchUi.Menu2InputDelegate {
    hidden var _orologio as Orologio;
    hidden var _formato as String;

    function initialize(orologio as Orologio, formato as String) {
        Menu2InputDelegate.initialize();
        _orologio = orologio;
        _formato = formato;
    }

    function onSelect(voce as WatchUi.MenuItem) as Void {
        NuovaSimulazione.bersaglio(_orologio, _formato, voce.getId() as Number);
    }
}

class SceltaBersaglio extends WatchUi.Menu2InputDelegate {
    hidden var _orologio as Orologio;
    hidden var _formato as String;
    hidden var _metri as Number or Null;

    function initialize(orologio as Orologio, formato as String, metri as Number or Null) {
        Menu2InputDelegate.initialize();
        _orologio = orologio;
        _formato = formato;
        _metri = metri;
    }

    function onSelect(voce as WatchUi.MenuItem) as Void {
        NuovaSimulazione.inizia(_orologio, _formato, _metri, voce.getId() as String);
    }
}
