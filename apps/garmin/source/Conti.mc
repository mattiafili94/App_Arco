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
        var totale = 0;
        for (var i = 0; i < s.frecce.size(); i++) {
            totale += s.punti[s.frecce[i]];
        }
        return totale;
    }
}
