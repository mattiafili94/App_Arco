import Toybox.Communications;
import Toybox.Lang;
import Toybox.Test;

// I pezzi finti dei test: niente rete e niente memoria dell'orologio.

(:test)
class ServerFinto extends Server {
    var chiamate as Array<String> = [] as Array<String>;
    var ultimo as String = "";
    //! L'ultimo invio e chi aspetta la risposta.
    var simulazioni as Array<Dictionary<String, Object> > = [] as Array<Dictionary<String, Object> >;
    var frecce as Array<Dictionary<String, Object> > = [] as Array<Dictionary<String, Object> >;
    var risposta as Risposta or Null;

    function initialize() {
        Server.initialize();
    }

    function nuovo(impronta as String, r as Risposta) as Void {
        chiamate.add("nuovo");
        ultimo = impronta;
    }

    function stato(segreto as String, r as Risposta) as Void {
        chiamate.add("stato");
        ultimo = segreto;
    }

    function invia(segreto as String, s as Array<Dictionary<String, Object> >,
            f as Array<Dictionary<String, Object> >, r as Risposta) as Void {
        chiamate.add("invia");
        ultimo = segreto;
        simulazioni = s;
        frecce = f;
        risposta = r;
    }

    function inviaSessioni(segreto as String, s as Array<Dictionary<String, Object> >, r as Risposta) as Void {
        chiamate.add("sessioni");
        ultimo = segreto;
        simulazioni = s;
        risposta = r;
    }

    function rispondi(stato as Number, dati as Dictionary or String or Null) as Void {
        (risposta as Risposta).invoke(stato, dati);
    }

    function accetta() as Void {
        rispondi(200, { "accettate" => [simulazioni[0]["id"]], "rifiutate" => [] });
    }

    function rifiuta(motivo as String) as Void {
        rispondi(200, { "accettate" => [], "rifiutate" => [{ "id" => simulazioni[0]["id"], "motivo" => motivo }] });
    }

    function invii() as Number {
        var n = 0;
        for (var i = 0; i < chiamate.size(); i++) {
            if (chiamate[i].equals("invia")) {
                n++;
            }
        }
        return n;
    }
}

//! Il server vero, ma invece di chiamare la rete annota cosa avrebbe chiesto.
(:test)
class ServerSpia extends Server {
    var funzioni as Array<String> = [] as Array<String>;
    var tipi as Array<Communications.HttpResponseContentType> = [] as Array<Communications.HttpResponseContentType>;

    function initialize() {
        Server.initialize();
    }

    hidden function chiama(funzione as String, parametri as Dictionary<Object, Object>,
            tipo as Communications.HttpResponseContentType, risposta as Risposta) as Void {
        funzioni.add(funzione);
        tipi.add(tipo);
    }
}

(:test)
class ArchivioFinto extends Archivio {
    var memoria as Dictionary<String, Object> = {} as Dictionary<String, Object>;

    function initialize(segreto as String or Null, nome as String or Null) {
        Archivio.initialize();
        if (segreto != null) {
            memoria["segreto"] = segreto;
        }
        if (nome != null) {
            memoria["nome"] = nome;
        }
    }

    //! Come quella vera, a ogni lettura dà una copia: cambiarla non cambia la memoria.
    function leggi(chiave as String) as Object or Null {
        return copia(memoria[chiave]);
    }

    hidden function copia(valore as Object or Null) as Object or Null {
        if (valore instanceof Array) {
            var a = new [valore.size()];
            for (var i = 0; i < a.size(); i++) {
                a[i] = copia(valore[i] as Object or Null);
            }
            return a;
        }
        if (valore instanceof Dictionary) {
            var d = {} as Dictionary<Object, Object or Null>;
            var chiavi = valore.keys();
            for (var i = 0; i < chiavi.size(); i++) {
                d[chiavi[i] as Object] = copia(valore[chiavi[i]] as Object or Null);
            }
            return d;
        }
        return valore;
    }

    function scrivi(chiave as String, valore as Object) as Void {
        memoria[chiave] = valore;
    }

    function togli(chiave as String) as Void {
        memoria.remove(chiave);
    }
}

(:test)
module Finti {
    const ADESSO = 1795000000;

    //! Una simulazione nuova con le regole vere del JSON.
    function simulazione(formato as String, distanza as Number or Null, bersaglio as String) as Simulazione {
        return Formati.nuova(Formati.carica(), formato, distanza, bersaglio, ADESSO);
    }

    function segna(s as Simulazione, quante as Number, valore as String) as Void {
        for (var i = 0; i < quante; i++) {
            Test.assert(s.aggiungi(valore, ADESSO + i));
        }
    }
}

//! Come Test.assertEqual, ma accetta anche null.
(:test)
module Verifica {
    function uguali(trovato as Object or Null, atteso as Object or Null) as Void {
        var ok = trovato == null ? atteso == null : (trovato as Object).equals(atteso);
        Test.assertMessage(ok, "atteso " + atteso + ", trovato " + trovato);
    }
}
