import Toybox.Application;
import Toybox.Lang;

//! Quello che l'orologio ricorda tra un avvio e l'altro. È l'unica copia: l'app e il servizio in background
//! leggono e salvano ogni volta da qui, così non si sovrascrivono.
(:background)
class Archivio {
    function initialize() {}

    // La memoria vera (nei test se ne usa una finta ridefinendo queste tre).
    function leggi(chiave as String) as Object or Null {
        return Application.Storage.getValue(chiave) as Object or Null;
    }

    function scrivi(chiave as String, valore as Object) as Void {
        Application.Storage.setValue(chiave, valore as Application.Storage.ValueType);
    }

    function togli(chiave as String) as Void {
        Application.Storage.deleteValue(chiave);
    }

    function segreto() as String or Null {
        return leggi("segreto") as String or Null;
    }

    function salvaSegreto(segreto as String) as Void {
        scrivi("segreto", segreto);
    }

    //! Il nome dell'atleta: c'è solo quando l'orologio è collegato.
    function nome() as String or Null {
        return leggi("nome") as String or Null;
    }

    function salvaNome(nome as String) as Void {
        scrivi("nome", nome);
    }

    //! "Scollega": l'orologio dimentica il segreto e le simulazioni (anche le frecce non mandate: sono
    //! dell'atleta di prima). Nell'app l'orologio resta in elenco finché non lo si scollega anche lì.
    function dimentica() as Void {
        var ids = elenco();
        for (var i = 0; i < ids.size(); i++) {
            togli("sim:" + ids[i]);
            togli("coda:" + ids[i]);
        }
        togli("sims");
        togli("corrente");
        togli("presa");
        togli("segreto");
        togli("nome");
    }

    // Le simulazioni ----------------------------------------------------------------------------------------

    //! Gli id delle simulazioni sull'orologio, dalla più vecchia.
    function elenco() as Array<String> {
        var ids = leggi("sims") as Array<String> or Null;
        return ids == null ? [] as Array<String> : ids.slice(null, null);
    }

    function simulazione(id as String) as Simulazione or Null {
        var dati = leggi("sim:" + id) as Dictionary or Null;
        if (dati == null) {
            return null;
        }
        var s = Simulazione.leggi(dati);
        var coda = leggi("coda:" + id) as Array or Null;
        if (coda != null) {
            s.leggiCoda(coda);
        }
        return s;
    }

    //! Solo lo stato dell'invio (le frecce non sono cambiate).
    function salvaCoda(s as Simulazione) as Void {
        scrivi("coda:" + s.id, s.coda());
    }

    function salva(s as Simulazione) as Void {
        salvaCoda(s);
        scrivi("sim:" + s.id, s.dizionario());
        var ids = elenco();
        if (ids.indexOf(s.id) < 0) {
            ids.add(s.id);
            scrivi("sims", ids);
        }
    }

    function rimuovi(id as String) as Void {
        togli("sim:" + id);
        togli("coda:" + id);
        var ids = elenco();
        ids.remove(id);
        scrivi("sims", ids);
        if (id.equals(idCorrente())) {
            togli("corrente");
        }
    }

    function idCorrente() as String or Null {
        return leggi("corrente") as String or Null;
    }

    //! La simulazione che si sta segnando.
    function corrente() as Simulazione or Null {
        var id = idCorrente();
        return id == null ? null : simulazione(id);
    }

    //! La nuova diventa quella che si segna. Quella di prima resta solo se ha ancora frecce da mandare.
    function nuovaCorrente(s as Simulazione) as Void {
        var vecchia = corrente();
        salva(s);
        scrivi("corrente", s.id);
        togli("presa");
        if (vecchia != null && vecchia.inAttesa() == 0) {
            rimuovi(vecchia.id);
        }
    }

    //! Vero dopo che il server ha detto che una simulazione è passata al telefono (finché non lo si è visto).
    function presa() as Boolean {
        return leggi("presa") != null;
    }

    function segnaPresa() as Void {
        scrivi("presa", true);
    }

    function presaVista() as Void {
        togli("presa");
    }

    //! Il primo problema tra le simulazioni messe da parte ("errore" o "data"), o null.
    function problema() as String or Null {
        var ids = elenco();
        for (var i = 0; i < ids.size(); i++) {
            var s = simulazione(ids[i]);
            if (s != null && s.problema != null) {
                return s.problema;
            }
        }
        return null;
    }

    //! "Riprova invio": le simulazioni messe da parte tornano in coda.
    function riprovaTutte() as Void {
        var ids = elenco();
        for (var i = 0; i < ids.size(); i++) {
            var s = simulazione(ids[i]);
            if (s != null && s.problema != null) {
                s.problema = null;
                salvaCoda(s);
            }
        }
    }

    //! Quante frecce il server non ha ancora.
    function inAttesa() as Number {
        var ids = elenco();
        var totale = 0;
        for (var i = 0; i < ids.size(); i++) {
            var s = simulazione(ids[i]);
            if (s != null) {
                totale += s.inAttesa();
            }
        }
        return totale;
    }

    //! C'è qualcosa che un giro di invio potrebbe ancora mandare (quelle messe da parte no).
    function daSpedire() as Boolean {
        var ids = elenco();
        for (var i = 0; i < ids.size(); i++) {
            var s = simulazione(ids[i]);
            if (s != null && s.problema == null && (s.inAttesa() > 0 || s.conclusa)) {
                return true;
            }
        }
        return false;
    }

    //! L'ultima scelta fatta in "Nuova simulazione": [formato, distanza o null, bersaglio].
    function ultimaScelta() as Array or Null {
        return leggi("ultima") as Array or Null;
    }

    function salvaScelta(formato as String, distanza as Number or Null, bersaglio as String) as Void {
        scrivi("ultima", [formato, distanza, bersaglio]);
    }
}
