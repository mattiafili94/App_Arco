import Toybox.Lang;

//! Cosa far vedere di una simulazione: prova, volée, le sue frecce e il totale.
module Conti {
    //! La volée a cui si è arrivati. Appena finita resta lei (si ricontrolla) fino alla freccia dopo.
    class Volee {
        //! Da 1.
        var prova as Number = 1;
        var volee as Number = 1;
        var voleeInTutto as Number = 0;
        var frecceVolee as Number = 0;
        var frecce as Array<String> = [] as Array<String>;

        function initialize() {}
    }

    function volee(s as Simulazione) as Volee {
        var ultima = s.frecce.size() - 1;
        var posto = ultima < 0 ? 0 : ultima;
        var v = new Volee();
        var prima = 0;
        for (var i = 0; i < s.prove.size(); i++) {
            var totale = s.prove[i][0];
            var perVolee = s.prove[i][1];
            if (posto < prima + totale) {
                var nellaProva = posto - prima;
                v.prova = i + 1;
                v.volee = nellaProva / perVolee + 1;
                v.voleeInTutto = totale / perVolee;
                v.frecceVolee = perVolee;
                var inizio = prima + nellaProva / perVolee * perVolee;
                for (var j = inizio; j <= ultima && j < inizio + perVolee; j++) {
                    v.frecce.add(s.valore(j));
                }
                break;
            }
            prima += totale;
        }
        return v;
    }

    function totale(s as Simulazione) as Number {
        return somma(s, 0, s.frecce.size());
    }

    //! I punti delle frecce da `da` (compresa) ad `a` (esclusa).
    function somma(s as Simulazione, da as Number, a as Number) as Number {
        var totale = 0;
        for (var i = da; i < a; i++) {
            totale += s.punti[s.frecce[i]];
        }
        return totale;
    }

    //! Tutta la simulazione o una sua prova: totale e i due conteggi del formato.
    class Parziale {
        var totale as Number = 0;
        //! Frecce segnate e frecce previste.
        var frecce as Number = 0;
        var frecceInTutto as Number = 0;
        //! Per ogni conteggio: [etichetta, quante], per esempio ["10+X", 12].
        var conteggi as Array<Array> = [] as Array<Array>;

        function initialize() {}
    }

    //! Il primo è il totale; con più prove seguono quelle, una per una. `conteggi` viene dal JSON dei formati
    //! (stessi numeri di `riepilogoSimulazione` nella web app).
    function riepilogo(s as Simulazione, conteggi as Array<Dictionary>) as Array<Parziale> {
        var tutti = [parziale(s, conteggi, 0, s.frecceTotali())] as Array<Parziale>;
        if (s.prove.size() > 1) {
            var da = 0;
            for (var i = 0; i < s.prove.size(); i++) {
                tutti.add(parziale(s, conteggi, da, s.prove[i][0]));
                da += s.prove[i][0];
            }
        }
        return tutti;
    }

    function parziale(s as Simulazione, conteggi as Array<Dictionary>, da as Number, quante as Number)
            as Parziale {
        var a = da + quante;
        if (a > s.frecce.size()) {
            a = s.frecce.size();
        }
        var p = new Parziale();
        p.frecceInTutto = quante;
        p.frecce = a > da ? a - da : 0;
        p.totale = somma(s, da, a);
        for (var j = 0; j < conteggi.size(); j++) {
            var valori = conteggi[j]["valori"] as Array<String>;
            var n = 0;
            for (var i = da; i < a; i++) {
                if (valori.indexOf(s.valore(i)) >= 0) {
                    n++;
                }
            }
            p.conteggi.add([conteggi[j]["etichetta"] as String, n]);
        }
        return p;
    }
}
