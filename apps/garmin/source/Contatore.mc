import Toybox.Lang;

//! Il contafrecce: la sessione aperta, +1 e −1, chiusura. Solo logica; la manda `Invio`.
//! La sessione resta aperta (anche uscendo dall'app) finché non la si chiude o cambia il giorno.
//!
//! In memoria (`Archivio`; il servizio in background ha poco spazio, quindi è tutto già pronto):
//! - `sessione` = l'id di quella aperta;
//! - `sf:<id>` = la riga di `p_sessioni` così com'è, più `m` (`modificato_il` in secondi);
//! - `sfs` = gli id da mandare; `sfp` = {id => "errore" o "data"}, quelle messe da parte;
//! - `arco` = l'ultimo scelto.
class Contatore {
    //! Ogni quanti tocchi si manda la sessione mentre si conta.
    static const OGNI = 10;
    //! Il massimo che il server accetta in una sessione.
    static const MASSIMO = 2000;
    //! I codici di DIVISIONI (packages/shared/src/atleti.ts).
    static const ARCHI = ["OL", "CO", "AN", "AI", "LB"] as Array<String>;

    var vibrazione as Vibrazione = new Vibrazione();

    hidden var _archivio as Archivio;
    hidden var _invio as Invio;
    //! I tocchi dall'ultimo invio.
    hidden var _tocchi as Number = 0;

    function initialize(archivio as Archivio, invio as Invio) {
        _archivio = archivio;
        _invio = invio;
    }

    //! C'è una sessione di oggi da riprendere. Una rimasta aperta da un altro giorno si chiude qui.
    static function aperta(archivio as Archivio, adesso as Number) as Boolean {
        var riga = corrente(archivio);
        if (riga != null && !Tempo.giorno(adesso).equals(riga["giorno"])) {
            concludi(archivio, adesso);
            return false;
        }
        return riga != null;
    }

    //! La riga della sessione aperta, o null.
    static function corrente(archivio as Archivio) as Dictionary<String, Object> or Null {
        var id = archivio.leggi("sessione") as String or Null;
        return id == null ? null : archivio.leggi("sf:" + id) as Dictionary<String, Object> or Null;
    }

    //! Una sessione nuova a zero, salvata subito.
    static function nuova(archivio as Archivio, arco as String, adesso as Number) as Void {
        concludi(archivio, adesso);
        var id = Formati.uuid();
        archivio.scrivi("sf:" + id, {
            "id" => id,
            "giorno" => Tempo.giorno(adesso),
            "frecce" => 0,
            "arco" => arco,
            "iniziata_il" => Tempo.iso(adesso),
            "modificato_il" => Tempo.iso(adesso),
            "eliminata" => false,
            "m" => adesso,
        });
        archivio.scrivi("sessione", id);
        archivio.scrivi("arco", arco);
    }

    //! Gli archi da scegliere, con l'ultimo usato in cima.
    static function archi(archivio as Archivio) as Array<String> {
        var ultimo = archivio.leggi("arco") as String or Null;
        var ordinati = [] as Array<String>;
        if (ultimo != null) {
            ordinati.add(ultimo);
        }
        for (var i = 0; i < ARCHI.size(); i++) {
            if (!ARCHI[i].equals(ultimo)) {
                ordinati.add(ARCHI[i]);
            }
        }
        return ordinati;
    }

    //! La sessione aperta non si conta più: va al server con "chiusa" (da lì l'app la può correggere), poi lascia la
    //! memoria. Una mai toccata il server non la conosce: via subito.
    static function concludi(archivio as Archivio, adesso as Number) as Void {
        var id = archivio.leggi("sessione") as String or Null;
        if (id == null) {
            return;
        }
        archivio.togli("sessione");
        var riga = archivio.leggi("sf:" + id) as Dictionary<String, Object> or Null;
        if (riga == null || (riga["modificato_il"] as String).equals(riga["iniziata_il"])) {
            archivio.togli("sf:" + id);
            return;
        }
        riga["chiusa"] = true;
        salva(archivio, riga, adesso);
    }

    //! Scrive la sessione cambiata e la mette in coda (non se è tra quelle messe da parte).
    hidden static function salva(archivio as Archivio, riga as Dictionary<String, Object>, adesso as Number) as Void {
        var id = riga["id"] as String;
        // Il server tiene la modifica più recente: cresce sempre, anche nello stesso secondo.
        var quando = adesso > riga["m"] as Number ? adesso : riga["m"] as Number + 1;
        riga["m"] = quando;
        riga["modificato_il"] = Tempo.iso(quando);
        archivio.scrivi("sf:" + id, riga);
        var ids = coda(archivio);
        if (ids.indexOf(id) < 0 && !messeDaParte(archivio).hasKey(id)) {
            ids.add(id);
            archivio.scrivi("sfs", ids);
        }
    }

    //! Gli id delle sessioni da mandare.
    static function coda(archivio as Archivio) as Array<String> {
        var ids = archivio.leggi("sfs") as Array<String> or Null;
        return ids == null ? [] as Array<String> : ids;
    }

    static function messeDaParte(archivio as Archivio) as Dictionary {
        var messe = archivio.leggi("sfp") as Dictionary or Null;
        return messe == null ? {} : messe;
    }

    //! C'è una sessione che il server non ha ancora (non quelle messe da parte).
    static function inAttesa(archivio as Archivio) as Boolean {
        return coda(archivio).size() > 0;
    }

    //! Il primo problema tra simulazioni e sessioni messe da parte, o null.
    static function problemaDi(archivio as Archivio) as String or Null {
        var problema = archivio.problema();
        if (problema != null) {
            return problema;
        }
        var messe = messeDaParte(archivio).values();
        return messe.size() > 0 ? messe[0] as String : null;
    }

    //! "Riprova invio": le sessioni messe da parte tornano in coda.
    static function riprova(archivio as Archivio) as Void {
        var ids = coda(archivio);
        var messe = messeDaParte(archivio).keys();
        for (var i = 0; i < messe.size(); i++) {
            ids.add(messe[i] as String);
        }
        archivio.scrivi("sfs", ids);
        archivio.togli("sfp");
    }

    //! "Scollega": via sessioni (anche quelle non mandate), arco e conto del giorno.
    static function dimentica(archivio as Archivio) as Void {
        riprova(archivio);
        var ids = coda(archivio);
        var aperta = archivio.leggi("sessione") as String or Null;
        if (aperta != null) {
            ids.add(aperta);
        }
        for (var i = 0; i < ids.size(); i++) {
            archivio.togli("sf:" + ids[i]);
        }
        archivio.togli("sessione");
        archivio.togli("sfs");
        archivio.togli("arco");
        archivio.togli("oggi");
    }

    //! Su = +1, giù = −1 (mai sotto zero), con una vibrazione breve quando il numero cambia.
    function conta(passo as Number, adesso as Number) as Void {
        var riga = corrente(_archivio);
        if (riga == null) {
            return;
        }
        var id = riga["id"] as String;
        var frecce = riga["frecce"] as Number + passo;
        if (frecce < 0 || frecce > MASSIMO) {
            return;
        }
        riga["frecce"] = frecce;
        salva(_archivio, riga, adesso);
        Giornata.segna(_archivio, id, riga["giorno"] as String, frecce, Tempo.giorno(adesso));
        vibrazione.vibra();
        _tocchi++;
        if (_tocchi >= OGNI) {
            invia();
        }
    }

    function invia() as Void {
        _tocchi = 0;
        _invio.spedisci(true);
    }

    function chiudi(adesso as Number) as Void {
        concludi(_archivio, adesso);
        invia();
    }
}
