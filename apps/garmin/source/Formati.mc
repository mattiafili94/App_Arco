import Toybox.Cryptography;
import Toybox.Lang;
import Toybox.WatchUi;

//! Le regole dei formati, dal JSON generato dalla web app (`Rez.JsonData.Formati`). Il JSON pesa: si carica
//! quando serve un menu o una simulazione nuova e poi si lascia andare.
module Formati {
    function carica() as Dictionary {
        return WatchUi.loadResource(Rez.JsonData.Formati) as Dictionary;
    }

    //! Tutti i formati, con l'ultimo usato in cima.
    function elenco(dati as Dictionary, ultimo as String or Null) as Array<Dictionary> {
        var tutti = dati["formati"] as Array<Dictionary>;
        var ordinati = [] as Array<Dictionary>;
        for (var i = 0; i < tutti.size(); i++) {
            if (ultimo != null && ultimo.equals(tutti[i]["codice"] as String)) {
                ordinati.add(tutti[i]);
            }
        }
        for (var i = 0; i < tutti.size(); i++) {
            if (ultimo == null || !ultimo.equals(tutti[i]["codice"] as String)) {
                ordinati.add(tutti[i]);
            }
        }
        return ordinati;
    }

    function formato(dati as Dictionary, codice as String) as Dictionary {
        var tutti = dati["formati"] as Array<Dictionary>;
        for (var i = 0; i < tutti.size(); i++) {
            if (codice.equals(tutti[i]["codice"] as String)) {
                return tutti[i];
            }
        }
        throw new Lang.InvalidValueException("Formato sconosciuto: " + codice);
    }

    //! I due conteggi in fondo al punteggio: [{"etichetta", "valori"}].
    function conteggi(dati as Dictionary, codice as String) as Array<Dictionary> {
        return formato(dati, codice)["conteggi"] as Array<Dictionary>;
    }

    function etichettaBersaglio(dati as Dictionary, bersaglio as String) as String {
        return ((dati["bersagli"] as Dictionary)[bersaglio] as Dictionary)["etichetta"] as String;
    }

    //! Una simulazione nuova, senza frecce. `distanza` solo per l'outdoor.
    function nuova(dati as Dictionary, codice as String, distanza as Number or Null, bersaglio as String,
            adesso as Number) as Simulazione {
        var f = formato(dati, codice);
        var s = new Simulazione();
        s.id = uuid();
        s.prefisso = uuid().substring(0, 24) as String;
        s.formato = codice;
        s.distanza = distanza;
        s.bersaglio = bersaglio;
        s.giorno = Tempo.giorno(adesso);
        s.creata = adesso;
        s.modificata = adesso;
        s.unita = f["unita"] as String;
        s.nome = f["etichetta"] as String;
        var distanze = f["distanze"] as Array<Dictionary>;
        for (var i = 0; i < distanze.size(); i++) {
            if (distanza != null && distanza == distanze[i]["distanza"] as Number) {
                s.nome = distanze[i]["etichetta"] as String;
            }
        }
        var prove = f["prove"] as Array<Dictionary>;
        for (var i = 0; i < prove.size(); i++) {
            s.prove.add([prove[i]["frecce"] as Number, prove[i]["frecceVolee"] as Number] as Array<Number>);
        }
        var valori = ((dati["bersagli"] as Dictionary)[bersaglio] as Dictionary)["valori"] as Array<String>;
        var punti = dati["punti"] as Dictionary;
        for (var i = 0; i < valori.size(); i++) {
            s.valori.add(valori[i]);
            s.punti.add(punti[valori[i]] as Number);
        }
        return s;
    }

    //! Un uuid casuale (versione 4).
    function uuid() as String {
        var byte = Cryptography.randomBytes(16);
        byte[6] = (byte[6] & 0x0F) | 0x40;
        byte[8] = (byte[8] & 0x3F) | 0x80;
        var e = Segreto.esadecimale(byte);
        return Lang.format("$1$-$2$-$3$-$4$-$5$", [
            e.substring(0, 8), e.substring(8, 12), e.substring(12, 16), e.substring(16, 20), e.substring(20, 32),
        ]);
    }
}
