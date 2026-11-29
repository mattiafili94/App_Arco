import Toybox.Lang;
import Toybox.Test;

// La simulazione: regole dei formati, avanzamento, annulla e cosa parte nelle richieste.

(:test)
function valoriDiOgniBersaglio(logger as Logger) as Boolean {
    var attesi = [
        ["18m", null, "singolo", "10,9,8,7,6,5,4,3,2,1,M"],
        ["18m", null, "trispot", "10,9,8,7,6,M"],
        ["70m", 70, "122", "X,10,9,8,7,6,5,4,3,2,1,M"],
        ["70m", 70, "80", "X,10,9,8,7,6,5,M"],
        ["12+12", null, "campagna", "6,5,4,3,2,1,M"],
        ["3d", null, "3d", "11,10,8,5,M"],
    ];
    for (var i = 0; i < attesi.size(); i++) {
        var riga = attesi[i] as Array;
        var s = Finti.simulazione(riga[0] as String, riga[1] as Number or Null, riga[2] as String);
        var testo = "";
        for (var j = 0; j < s.valori.size(); j++) {
            testo += (j > 0 ? "," : "") + s.valori[j];
        }
        Verifica.uguali(testo, riga[3] as String);
        // Un valore che non è del bersaglio non si segna.
        Test.assert(!s.aggiungi("Z", Finti.ADESSO));
    }
    var trispot = Finti.simulazione("18m", null, "trispot");
    Test.assert(!trispot.aggiungi("5", Finti.ADESSO));
    Verifica.uguali(trispot.frecce.size(), 0);
    return true;
}

(:test)
function tutteLeScelteDelJsonSiCreano(logger as Logger) as Boolean {
    var dati = Formati.carica();
    var formati = Formati.elenco(dati, null);
    Verifica.uguali(formati.size(), 8);
    for (var i = 0; i < formati.size(); i++) {
        var codice = formati[i]["codice"] as String;
        var distanze = formati[i]["distanze"] as Array<Dictionary>;
        var bersagli = formati[i]["bersagli"] as Array<String>;
        var metri = distanze.size() > 0 ? distanze[0]["distanza"] as Number : null;
        var s = Formati.nuova(dati, codice, metri, bersagli[0], Finti.ADESSO);
        Verifica.uguali(s.frecceTotali(), formati[i]["frecceTotali"] as Number);
        Test.assert(s.valori.size() > 0 && s.valori.size() == s.punti.size());
    }
    // L'ultimo usato va in cima, gli altri restano nell'ordine di prima.
    var ordinati = Formati.elenco(dati, "3d");
    Verifica.uguali(ordinati[0]["codice"] as String, "3d");
    Verifica.uguali(ordinati[1]["codice"] as String, "18m");
    Verifica.uguali(ordinati.size(), 8);
    return true;
}

(:test)
function nuovaSimulazionePerIlServer(logger as Logger) as Boolean {
    var s = Finti.simulazione("doppio70m", 60, "122");
    Verifica.uguali(s.nome, "Doppio 60 m");
    Verifica.uguali(s.unita, "Volée");
    Verifica.uguali(s.id.length(), 36);
    Verifica.uguali(s.id.substring(14, 15), "4");
    Test.assert("89ab".find(s.id.substring(19, 20) as String) != null);
    Test.assert(!s.id.equals(Finti.simulazione("18m", null, "singolo").id));
    var testata = s.testata();
    Verifica.uguali(testata["formato"], "doppio70m");
    Verifica.uguali(testata["distanza"], 60);
    Verifica.uguali(testata["bersaglio"], "122");
    Verifica.uguali(testata["creata_il"], "2026-11-18T11:06:40Z");
    Verifica.uguali((testata["giorno"] as String).length(), 10);
    // In questa versione non si conclude e non si elimina.
    Test.assert(!testata.hasKey("conclusa"));
    Test.assert(!testata.hasKey("eliminata"));
    Test.assert(!Finti.simulazione("18m", null, "singolo").testata().hasKey("distanza"));

    Finti.segna(s, 1, "X");
    var freccia = s.pacco(true, 24).frecce[0];
    Verifica.uguali((freccia["id"] as String).length(), 36);
    Verifica.uguali(freccia["simulazione_id"], s.id);
    Verifica.uguali(freccia["indice"], 0);
    Verifica.uguali(freccia["valore"], "X");
    Verifica.uguali(freccia["eliminata"], false);
    Verifica.uguali(freccia["modificato_il"], "2026-11-18T11:06:40Z");
    return true;
}

(:test)
function avanzamentoVoleePiazzoleEProve(logger as Logger) as Boolean {
    var s = Finti.simulazione("25+18m", null, "singolo");
    var v = Conti.volee(s);
    Verifica.uguali([v.prova, v.volee, v.voleeInTutto, v.frecceVolee, v.frecce.size()].toString(),
        [1, 1, 20, 3, 0].toString());
    Finti.segna(s, 3, "9");
    // Appena finita si vede ancora la volée 1.
    v = Conti.volee(s);
    Verifica.uguali([v.volee, v.frecce.size()].toString(), [1, 3].toString());
    Test.assert(s.fineVolee());
    Finti.segna(s, 1, "10");
    v = Conti.volee(s);
    Verifica.uguali([v.volee, v.frecce.size()].toString(), [2, 1].toString());
    Test.assert(!s.fineVolee());
    Finti.segna(s, 56, "9");
    v = Conti.volee(s);
    Verifica.uguali([v.prova, v.volee].toString(), [1, 20].toString());
    Finti.segna(s, 1, "9");
    v = Conti.volee(s);
    Verifica.uguali([v.prova, v.volee, v.frecce.size()].toString(), [2, 1, 1].toString());
    Finti.segna(s, 59, "9");
    Test.assert(s.completa());
    Test.assert(s.fineVolee());
    Test.assert(!s.aggiungi("9", Finti.ADESSO));
    Verifica.uguali(s.frecce.size(), 120);

    // Doppio 70: 6 frecce a volée, 12 volée per prova.
    var d = Finti.simulazione("doppio70m", 70, "122");
    Finti.segna(d, 5, "X");
    Test.assert(!d.fineVolee());
    Finti.segna(d, 68, "X");
    v = Conti.volee(d);
    Verifica.uguali([v.prova, v.volee, v.voleeInTutto, v.frecceVolee].toString(), [2, 1, 12, 6].toString());

    // 24+24: una prova sola di 48 piazzole.
    var p = Finti.simulazione("24+24", null, "campagna");
    Finti.segna(p, 73, "6");
    v = Conti.volee(p);
    Verifica.uguali([v.prova, v.volee, v.voleeInTutto].toString(), [1, 25, 48].toString());
    Verifica.uguali(p.unita, "Piazzola");
    return true;
}

(:test)
function totaleConIPunti(logger as Logger) as Boolean {
    var s = Finti.simulazione("70m", 50, "80");
    Finti.segna(s, 1, "X");
    Finti.segna(s, 1, "10");
    Finti.segna(s, 1, "5");
    Finti.segna(s, 1, "M");
    Verifica.uguali(Conti.totale(s), 25);
    var d = Finti.simulazione("3d", null, "3d");
    Finti.segna(d, 2, "11");
    Verifica.uguali(Conti.totale(d), 22);
    return true;
}

(:test)
function annullaLUltima(logger as Logger) as Boolean {
    var s = Finti.simulazione("18m", null, "singolo");
    Test.assert(!s.annulla(Finti.ADESSO));
    Test.assert(s.aggiungi("10", Finti.ADESSO));
    Test.assert(s.aggiungi("9", Finti.ADESSO));
    var primoId = s.pacco(true, 24).frecce[1]["id"] as String;
    s.conferma(s.pacco(true, 24).buone, [] as Array<Number>);
    Verifica.uguali(s.confermate, 2);

    // Nello stesso secondo: la cancellazione deve risultare successiva, o il server la ignora.
    Test.assert(s.annulla(Finti.ADESSO));
    Verifica.uguali(s.frecce.size(), 1);
    Verifica.uguali(s.confermate, 1);
    var cancellata = s.pacco(false, 24).frecce[0];
    Verifica.uguali(cancellata["id"], primoId);
    Verifica.uguali(cancellata["eliminata"], true);
    Verifica.uguali(cancellata["indice"], 1);
    Verifica.uguali(cancellata["modificato_il"], "2026-11-18T11:06:41Z");

    // Quella nuova al suo posto ha un altro id e parte dopo la cancellata, nella stessa richiesta.
    Test.assert(s.aggiungi("8", Finti.ADESSO + 5));
    var pacco = s.pacco(true, 24);
    Verifica.uguali(pacco.frecce.size(), 2);
    Verifica.uguali(pacco.frecce[0]["eliminata"], true);
    Verifica.uguali(pacco.frecce[1]["indice"], 1);
    Test.assert(!primoId.equals(pacco.frecce[1]["id"]));
    return true;
}

(:test)
function laCodaSiSvuotaSoloConLaRisposta(logger as Logger) as Boolean {
    var s = Finti.simulazione("18m", null, "singolo");
    Finti.segna(s, 4, "9");
    // A metà della seconda volée partono solo le volée finite, salvo chiederle tutte.
    Verifica.uguali(s.pacco(false, 24).frecce.size(), 3);
    Verifica.uguali(s.pacco(true, 24).frecce.size(), 4);
    var primo = s.pacco(false, 24);
    // Finché non c'è la risposta, rimandare dà le stesse frecce con gli stessi id: niente doppioni.
    Verifica.uguali(s.pacco(false, 24).frecce[0]["id"], primo.frecce[0]["id"]);
    Verifica.uguali(s.inAttesa(), 4);
    s.conferma(primo.buone, primo.cancellate);
    Verifica.uguali(s.inAttesa(), 1);
    Test.assert(!s.daInviare(false));
    Test.assert(s.daInviare(true));
    return true;
}

(:test)
function richiesteNonTroppoGrandi(logger as Logger) as Boolean {
    var s = Finti.simulazione("24+24", null, "campagna");
    Finti.segna(s, 30, "6");
    var pacco = s.pacco(true, 24);
    Verifica.uguali(pacco.frecce.size(), 24);
    Test.assert(pacco.troncato);
    s.conferma(pacco.buone, pacco.cancellate);
    pacco = s.pacco(true, 24);
    Verifica.uguali(pacco.frecce.size(), 6);
    Verifica.uguali(pacco.frecce[0]["indice"], 24);
    Test.assert(!pacco.troncato);

    // Con tante cancellate partono prima loro, e nessuna nuova finché non ci stanno tutte.
    for (var i = 0; i < 4; i++) {
        s.annulla(Finti.ADESSO + 100);
    }
    Finti.segna(s, 4, "5");
    pacco = s.pacco(true, 3);
    Verifica.uguali(pacco.cancellate.size(), 3);
    Verifica.uguali(pacco.buone.size(), 0);
    Test.assert(pacco.troncato);
    return true;
}

(:test)
function salvataERiletta(logger as Logger) as Boolean {
    var archivio = new ArchivioFinto("s", "Anna");
    var s = Finti.simulazione("70m", 70, "122");
    Finti.segna(s, 7, "X");
    s.annulla(Finti.ADESSO + 50);
    s.problema = "errore";
    archivio.salva(s);
    var r = archivio.simulazione(s.id) as Simulazione;
    Verifica.uguali(r.dizionario().toString().length(), s.dizionario().toString().length());
    Verifica.uguali(r.coda().toString(), s.coda().toString());
    Verifica.uguali(r.frecce.size(), 6);
    Verifica.uguali(r.cancellate.size(), 1);
    Verifica.uguali(r.distanza, 70);
    Verifica.uguali(r.problema, "errore");
    // Cambiare quella letta non cambia quella in memoria finché non si salva.
    r.annulla(Finti.ADESSO + 60);
    Verifica.uguali((archivio.simulazione(s.id) as Simulazione).frecce.size(), 6);
    return true;
}

(:test)
function laMemoriaVeraTieneLaSimulazionePiuGrande(logger as Logger) as Boolean {
    // Application.Storage ha un limite per valore: il 24+24 pieno, con le cancellate, ci deve stare.
    var archivio = new Archivio();
    var s = Finti.simulazione("24+24", null, "campagna");
    Finti.segna(s, 144, "6");
    for (var i = 0; i < 30; i++) {
        s.annulla(Finti.ADESSO + 200 + i);
    }
    archivio.salva(s);
    var r = archivio.simulazione(s.id) as Simulazione;
    archivio.rimuovi(s.id);
    Verifica.uguali(r.frecce.size(), 114);
    Verifica.uguali(r.cancellate.size(), 30);
    Test.assert(r.distanza == null && r.problema == null);
    return true;
}
