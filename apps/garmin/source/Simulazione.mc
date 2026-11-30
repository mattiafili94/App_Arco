import Toybox.Lang;

//! Quello che va in una richiesta: le frecce e quali sono, per segnarle come arrivate quando il server risponde.
(:background)
class Pacco {
    var frecce as Array<Dictionary<String, Object> > = [] as Array<Dictionary<String, Object> >;
    //! I numeri delle frecce buone e di quelle cancellate che ci sono dentro.
    var buone as Array<Number> = [] as Array<Number>;
    var cancellate as Array<Number> = [] as Array<Number>;
    //! Vero se non ci stava tutto (il resto parte con la richiesta dopo).
    var troncato as Boolean = false;

    function initialize() {}
}

//! Una simulazione segnata sull'orologio, con la coda delle frecce da mandare. Solo logica.
//!
//! Le frecce buone stanno nell'ordine di tiro: la posizione è l'`indice` del server. Si aggiunge e si cancella
//! solo in fondo, quindi quelle arrivate sul server sono sempre le prime `confermate`.
//! Ogni freccia ha un numero che non si riusa mai: con `prefisso` fa il suo id unico.
(:background)
class Simulazione {
    var id as String = "";
    var prefisso as String = "";
    var formato as String = "";
    var distanza as Number or Null;
    var bersaglio as String = "";
    var giorno as String = "";
    var creata as Number = 0;
    var modificata as Number = 0;

    //! Le regole del formato scelto, copiate dal JSON: così non serve ricaricarlo.
    var nome as String = "";
    var unita as String = "";
    //! Per ogni prova: [frecce in tutto, frecce a volée].
    var prove as Array<Array<Number> > = [] as Array<Array<Number> >;
    //! I valori del bersaglio dal più alto, e quanti punti vale ognuno.
    var valori as Array<String> = [] as Array<String>;
    var punti as Array<Number> = [] as Array<Number>;

    //! Per ogni freccia la posizione del suo valore in `valori`: un numero occupa molto meno di un testo (in
    //! background c'è pochissima memoria).
    var frecce as Array<Number> = [] as Array<Number>;
    var numeri as Array<Number> = [] as Array<Number>;
    var orari as Array<Number> = [] as Array<Number>;
    var confermate as Number = 0;
    //! Cancellate ancora da dire al server: [numero, indice, valore (come in `frecce`), orario].
    var cancellate as Array<Array<Number> > = [] as Array<Array<Number> >;
    var prossimo as Number = 0;
    //! "Fine": non si segna più. Resta sull'orologio finché il server non l'ha saputo.
    var conclusa as Boolean = false;
    //! Perché è stata messa da parte ("errore" o "data"); null = si manda normalmente.
    var problema as String or Null;

    function initialize() {}

    static function leggi(d as Dictionary) as Simulazione {
        var s = new Simulazione();
        s.id = d["id"] as String;
        s.prefisso = d["p"] as String;
        s.formato = d["f"] as String;
        s.distanza = d["d"] as Number or Null;
        s.bersaglio = d["b"] as String;
        s.giorno = d["g"] as String;
        s.creata = d["c"] as Number;
        s.modificata = d["m"] as Number;
        s.nome = d["nome"] as String;
        s.unita = d["u"] as String;
        s.prove = d["pr"] as Array<Array<Number> >;
        s.valori = d["val"] as Array<String>;
        s.punti = d["pt"] as Array<Number>;
        // Niente copie: la memoria dell'orologio ne dà una nuova a ogni lettura.
        s.frecce = d["v"] as Array<Number>;
        s.numeri = d["n"] as Array<Number>;
        s.orari = d["t"] as Array<Number>;
        s.prossimo = d["s"] as Number;
        // Quelle non concluse (e quelle salvate prima di "Fine") non ce l'hanno.
        s.conclusa = d.hasKey("fine");
        return s;
    }

    function dizionario() as Dictionary<String, Object or Null> {
        var d = {
            "id" => id, "p" => prefisso, "f" => formato, "d" => distanza, "b" => bersaglio, "g" => giorno,
            "c" => creata, "m" => modificata, "nome" => nome, "u" => unita, "pr" => prove, "val" => valori,
            "pt" => punti, "v" => frecce, "n" => numeri, "t" => orari, "s" => prossimo,
        } as Dictionary<String, Object or Null>;
        if (conclusa) {
            d["fine"] = true;
        }
        return d;
    }

    //! Lo stato dell'invio si salva a parte, in piccolo: [confermate, cancellate, problema]. In background non c'è
    //! memoria per riscrivere tutta la simulazione.
    function coda() as Array {
        return [confermate, cancellate, problema];
    }

    function leggiCoda(coda as Array) as Void {
        confermate = coda[0] as Number;
        cancellate = coda[1] as Array<Array<Number> >;
        problema = coda[2] as String or Null;
    }

    function frecceTotali() as Number {
        var totale = 0;
        for (var i = 0; i < prove.size(); i++) {
            totale += prove[i][0];
        }
        return totale;
    }

    function completa() as Boolean {
        return frecce.size() >= frecceTotali();
    }

    //! Falso se la simulazione è già completa o il valore non esiste su questo bersaglio.
    function aggiungi(valore as String, adesso as Number) as Boolean {
        var posto = valori.indexOf(valore);
        if (completa() || posto < 0) {
            return false;
        }
        frecce.add(posto);
        numeri.add(prossimo);
        orari.add(adesso);
        prossimo++;
        tocca(adesso);
        return true;
    }

    //! Il valore ("X", "10", …, "M") della freccia numero `i` nell'ordine di tiro.
    function valore(i as Number) as String {
        return valori[frecce[i]];
    }

    //! Cancella l'ultima freccia. Al server arriva come "eliminata", anche se non si sa se l'aveva già.
    function annulla(adesso as Number) as Boolean {
        var ultima = frecce.size() - 1;
        if (ultima < 0) {
            return false;
        }
        // Il server tiene la modifica più recente: la cancellazione deve venire dopo, anche nello stesso secondo.
        var quando = adesso > orari[ultima] ? adesso : orari[ultima] + 1;
        cancellate.add([numeri[ultima], ultima, frecce[ultima], quando] as Array<Number>);
        frecce = frecce.slice(0, ultima);
        numeri = numeri.slice(0, ultima);
        orari = orari.slice(0, ultima);
        if (confermate > ultima) {
            confermate = ultima;
        }
        tocca(quando);
        return true;
    }

    //! Quante frecce fanno parte di volée (o piazzole) finite.
    function confine() as Number {
        var resto = frecce.size();
        var prima = 0;
        for (var i = 0; i < prove.size(); i++) {
            var totale = prove[i][0];
            if (resto < totale) {
                return prima + resto / prove[i][1] * prove[i][1];
            }
            prima += totale;
            resto -= totale;
        }
        return prima;
    }

    function fineVolee() as Boolean {
        return frecce.size() > 0 && confine() == frecce.size();
    }

    //! Quante frecce (buone o cancellate) il server non ha ancora.
    function inAttesa() as Number {
        return frecce.size() - confermate + cancellate.size();
    }

    //! C'è qualcosa da mandare adesso? `tutto` = anche le frecce della volée non finita.
    function daInviare(tutto as Boolean) as Boolean {
        return conclusa || cancellate.size() > 0 || confermate < (tutto ? frecce.size() : confine());
    }

    //! Le prossime frecce da mandare, al massimo `massimo`. Prima le cancellate: liberano il posto alle nuove
    //! con lo stesso indice, che quindi non partono mai senza di loro.
    function pacco(tutto as Boolean, massimo as Number) as Pacco {
        var p = new Pacco();
        for (var i = 0; i < cancellate.size(); i++) {
            if (p.frecce.size() >= massimo) {
                p.troncato = true;
                return p;
            }
            var c = cancellate[i];
            p.frecce.add(riga(c[0], c[1], valori[c[2]], true, c[3]));
            p.cancellate.add(c[0]);
        }
        var fine = tutto ? frecce.size() : confine();
        for (var i = confermate; i < fine; i++) {
            if (p.frecce.size() >= massimo) {
                p.troncato = true;
                return p;
            }
            p.frecce.add(riga(numeri[i], i, valore(i), false, orari[i]));
            p.buone.add(numeri[i]);
        }
        return p;
    }

    //! Il server ha risposto: quelle mandate escono dalla coda. Quelle cambiate nel frattempo restano.
    function conferma(buone as Array<Number>, mandate as Array<Number>) as Void {
        while (confermate < frecce.size() && buone.indexOf(numeri[confermate]) >= 0) {
            confermate++;
        }
        var restano = [] as Array<Array<Number> >;
        for (var i = 0; i < cancellate.size(); i++) {
            if (mandate.indexOf(cancellate[i][0]) < 0) {
                restano.add(cancellate[i]);
            }
        }
        cancellate = restano;
    }

    //! La riga per `p_simulazioni`. "conclusa" la aggiunge `Invio`, quando partono anche le ultime frecce.
    function testata() as Dictionary<String, Object> {
        var riga = {
            "id" => id,
            "giorno" => giorno,
            "formato" => formato,
            "bersaglio" => bersaglio,
            "creata_il" => Tempo.iso(creata),
            "modificato_il" => Tempo.iso(modificata),
        } as Dictionary<String, Object>;
        if (distanza != null) {
            riga["distanza"] = distanza as Number;
        }
        return riga;
    }

    //! L'id (uuid) della freccia numero `numero`: sempre lo stesso, così mandarla due volte non la raddoppia.
    function idFreccia(numero as Number) as String {
        return prefisso + numero.format("%012x");
    }

    hidden function riga(numero as Number, indice as Number, valore as String, eliminata as Boolean,
            quando as Number) as Dictionary<String, Object> {
        return {
            "id" => idFreccia(numero),
            "simulazione_id" => id,
            "indice" => indice,
            "valore" => valore,
            "eliminata" => eliminata,
            "modificato_il" => Tempo.iso(quando),
        };
    }

    hidden function tocca(adesso as Number) as Void {
        if (adesso > modificata) {
            modificata = adesso;
        }
    }
}
