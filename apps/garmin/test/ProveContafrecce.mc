import Toybox.Lang;
import Toybox.Test;

// Il contafrecce: +1 e −1, la sessione ripresa, la coda, la somma del giorno e la schermata.

(:test)
class VibrazioneContata extends Vibrazione {
    var volte as Number = 0;

    function initialize() {
        Vibrazione.initialize();
    }

    function vibra() as Void {
        volte++;
    }
}

//! Orologio collegato con una sessione nuova.
(:test)
class BancoConta {
    var server as ServerFinto = new ServerFinto();
    var archivio as ArchivioFinto = new ArchivioFinto("segreto", "Anna");
    var invio as Invio;
    var contatore as Contatore;
    var vibrazione as VibrazioneContata = new VibrazioneContata();

    function initialize() {
        invio = new Invio(server, archivio, null);
        Contatore.nuova(archivio, "OL", Finti.ADESSO);
        contatore = new Contatore(archivio, invio);
        contatore.vibrazione = vibrazione;
    }

    function conta(quante as Number, passo as Number) as Void {
        for (var i = 0; i < quante; i++) {
            contatore.conta(passo, Finti.ADESSO);
        }
    }

    function frecce() as Number {
        return (Contatore.corrente(archivio) as Dictionary)["frecce"] as Number;
    }

    //! Quante sessioni occupano memoria.
    function salvate() as Number {
        var chiavi = archivio.memoria.keys();
        var n = 0;
        for (var i = 0; i < chiavi.size(); i++) {
            if ((chiavi[i] as String).find("sf:") == 0) {
                n++;
            }
        }
        return n;
    }

    function oggi() as Number {
        return Giornata.frecce(archivio, Tempo.giorno(Finti.ADESSO));
    }
}

(:test)
function piuEMenoMaiSottoZero(logger as Logger) as Boolean {
    var b = new BancoConta();
    b.conta(1, -1);
    Verifica.uguali(b.frecce(), 0);
    Verifica.uguali(b.vibrazione.volte, 0);
    b.conta(3, 1);
    b.conta(1, -1);
    Verifica.uguali(b.frecce(), 2);
    Verifica.uguali(b.vibrazione.volte, 4);
    b.conta(5, -1);
    Verifica.uguali(b.frecce(), 0);
    // La modifica cresce sempre, anche nello stesso secondo.
    Verifica.uguali((Contatore.corrente(b.archivio) as Dictionary)["m"] as Number, Finti.ADESSO + 6);
    return true;
}

(:test)
function sessioneRipresaDopoLaChiusuraDellApp(logger as Logger) as Boolean {
    var b = new BancoConta();
    b.conta(7, 1);
    // App riaperta: stessa memoria.
    Test.assert(Contatore.aperta(b.archivio, Finti.ADESSO));
    new Contatore(b.archivio, b.invio).conta(1, Finti.ADESSO + 100);
    Verifica.uguali(b.frecce(), 8);
    // Il giorno dopo non si riprende: si chiude (ma resta da mandare, segnata chiusa).
    var domani = Finti.ADESSO + 2 * 86400;
    Test.assert(!Contatore.aperta(b.archivio, domani));
    Verifica.uguali(Contatore.corrente(b.archivio), null);
    Verifica.uguali(b.salvate(), 1);
    Test.assert(Contatore.inAttesa(b.archivio));
    b.invio.spedisci(true);
    var riga = b.server.simulazioni[0];
    Verifica.uguali(riga["chiusa"], true);
    Verifica.uguali(riga["frecce"], 8);
    Verifica.uguali(riga["modificato_il"], Tempo.iso(domani));
    return true;
}

(:test)
function siMandaOgniDieciEAllaChiusura(logger as Logger) as Boolean {
    var b = new BancoConta();
    b.conta(9, 1);
    Verifica.uguali(b.server.chiamate.size(), 0);
    b.conta(1, 1);
    Verifica.uguali(b.server.chiamate.toString(), ["sessioni"].toString());
    var riga = b.server.simulazioni[0];
    Verifica.uguali(riga["frecce"], 10);
    Verifica.uguali(riga["arco"], "OL");
    Verifica.uguali(riga["eliminata"], false);
    // Aperta: niente "chiusa".
    Verifica.uguali(riga["chiusa"], null);
    Verifica.uguali((riga["id"] as String).length(), 36);
    Verifica.uguali(riga["giorno"], Tempo.giorno(Finti.ADESSO));
    // Un tocco mentre la richiesta è in viaggio: aspetta il prossimo giro.
    b.conta(1, 1);
    b.server.accetta();
    Verifica.uguali(b.server.chiamate.size(), 1);
    Test.assert(Contatore.inAttesa(b.archivio));
    b.contatore.chiudi(Finti.ADESSO);
    Verifica.uguali(b.server.simulazioni[0]["chiusa"], true);
    Verifica.uguali(b.server.simulazioni[0]["frecce"], 11);
    Verifica.uguali(b.server.simulazioni[0]["id"], riga["id"]);
    b.server.accetta();
    // Tutta arrivata e chiusa: via dalla memoria, ma resta nel conto del giorno.
    Verifica.uguali(b.salvate(), 0);
    Test.assert(!Contatore.inAttesa(b.archivio));
    Verifica.uguali(b.oggi(), 11);
    return true;
}

(:test)
function laSessioneApertaArrivataResta(logger as Logger) as Boolean {
    var b = new BancoConta();
    b.conta(2, 1);
    b.contatore.invia();
    b.server.accetta();
    Verifica.uguali(b.frecce(), 2);
    Test.assert(!Contatore.inAttesa(b.archivio));
    // Chiudendola si dice al server che è chiusa (con un "modificato_il" nuovo, anche nello stesso secondo);
    // arrivata, sparisce.
    var aperta = b.server.simulazioni[0]["modificato_il"] as String;
    b.contatore.chiudi(Finti.ADESSO);
    Verifica.uguali(b.server.chiamate.size(), 2);
    var chiusa = b.server.simulazioni[0];
    Verifica.uguali(chiusa["chiusa"], true);
    Verifica.uguali(chiusa["frecce"], 2);
    Test.assert(!aperta.equals(chiusa["modificato_il"] as String));
    b.server.accetta();
    Verifica.uguali(b.salvate(), 0);
    return true;
}

(:test)
function sessioneMaiToccataNonParte(logger as Logger) as Boolean {
    var b = new BancoConta();
    b.contatore.chiudi(Finti.ADESSO);
    Verifica.uguali(b.server.chiamate.size(), 0);
    Verifica.uguali(b.salvate(), 0);
    return true;
}

(:test)
function sessioneRiportataAZeroSiDiceAlServer(logger as Logger) as Boolean {
    var b = new BancoConta();
    b.conta(1, 1);
    b.contatore.invia();
    b.conta(1, -1);
    // Chiusa mentre la richiesta con 1 freccia è in viaggio.
    b.contatore.chiudi(Finti.ADESSO);
    b.server.accetta();
    Verifica.uguali(b.server.chiamate.size(), 2);
    Verifica.uguali(b.server.simulazioni[0]["frecce"], 0);
    b.server.accetta();
    Verifica.uguali(b.salvate(), 0);
    return true;
}

(:test)
function sessioneRifiutataMessaDaParte(logger as Logger) as Boolean {
    var b = new BancoConta();
    b.conta(3, 1);
    b.contatore.chiudi(Finti.ADESSO);
    b.server.rifiuta("data_futura");
    Verifica.uguali(Contatore.problemaDi(b.archivio), "data");
    Test.assert(!Contatore.inAttesa(b.archivio));
    b.invio.spedisci(true);
    Verifica.uguali(b.server.chiamate.size(), 1);
    Contatore.riprova(b.archivio);
    b.invio.spedisci(true);
    Verifica.uguali(b.server.chiamate.size(), 2);
    // Errore del database: di nuovo da parte.
    b.server.rispondi(400, null);
    Verifica.uguali(Contatore.problemaDi(b.archivio), "errore");
    return true;
}

(:test)
function senzaReteLaSessioneRestaEPartePoi(logger as Logger) as Boolean {
    var b = new BancoConta();
    b.conta(4, 1);
    b.contatore.chiudi(Finti.ADESSO);
    b.server.rispondi(-104, null);
    Test.assert(b.invio.daRiprovare);
    Test.assert(Contatore.inAttesa(b.archivio));
    b.invio.ogniTanto(0, false);
    b.invio.ogniTanto(1000, true);
    Verifica.uguali(b.server.chiamate.size(), 2);
    b.server.accetta();
    Test.assert(!b.invio.daRiprovare && !Contatore.inAttesa(b.archivio));
    return true;
}

(:test)
function inBackgroundPartePureQuellaAperta(logger as Logger) as Boolean {
    var b = new BancoConta();
    b.conta(2, 1);
    b.invio.sempreTutto = true;
    b.invio.spedisci(true);
    b.server.accetta();
    Verifica.uguali(b.server.chiamate.toString(), ["sessioni"].toString());
    return true;
}

(:test)
function ilGiornoSommaContafrecceESimulazioni(logger as Logger) as Boolean {
    var b = new BancoConta();
    b.archivio.nuovaCorrente(Finti.simulazione("18m", null, "singolo"));
    var segnapunti = new Segnapunti(b.archivio, b.invio);
    for (var i = 0; i < 3; i++) {
        segnapunti.conferma(Finti.ADESSO);
    }
    segnapunti.annulla(Finti.ADESSO);
    b.conta(5, 1);
    Contatore.nuova(b.archivio, "CO", Finti.ADESSO);
    b.conta(4, 1);
    // 2 della simulazione, 5 e 4 del contafrecce.
    Verifica.uguali(b.oggi(), 11);
    // Domani si riparte da zero.
    Verifica.uguali(Giornata.frecce(b.archivio, "2099-01-01"), 0);
    // Una freccia segnata oggi su una simulazione di un altro giorno non si conta.
    Giornata.segna(b.archivio, "vecchia", "2000-01-01", 30, Tempo.giorno(Finti.ADESSO));
    Verifica.uguali(b.oggi(), 11);
    return true;
}

(:test)
function ricordaLArcoEScollegaDimentica(logger as Logger) as Boolean {
    var b = new BancoConta();
    Verifica.uguali(Contatore.archi(b.archivio).toString(), ["OL", "CO", "AN", "AI", "LB"].toString());
    Contatore.nuova(b.archivio, "AI", Finti.ADESSO);
    Verifica.uguali(Contatore.archi(b.archivio).toString(), ["AI", "OL", "CO", "AN", "LB"].toString());
    b.conta(1, 1);
    // Come "Scollega".
    Contatore.dimentica(b.archivio);
    b.archivio.dimentica();
    Verifica.uguali(b.salvate(), 0);
    Verifica.uguali(Contatore.corrente(b.archivio), null);
    Verifica.uguali(b.oggi(), 0);
    Verifica.uguali(b.archivio.memoria.size(), 0);
    return true;
}

(:test)
function contafrecceCiSta(logger as Logger) as Boolean {
    var dc = Schermo.tela();
    var casi = [[0, 0], [84, 120], [2000, 4000]] as Array<Array<Number> >;
    for (var i = 0; i < casi.size(); i++) {
        var pezzi = Contafrecce.pezzi(dc, casi[i][0], casi[i][1], "OL", Tabellone.finestrella());
        Schermo.controllaPezzi(logger, dc, pezzi);
        var testi = Schermo.testi(pezzi);
        Test.assert(testi.find("Contafrecce") != null && testi.find("OL") != null);
        Test.assert(testi.find(casi[i][0].toString()) != null && testi.find("Oggi") != null);
        Tabellone.disegnaPezzi(dc, pezzi);
    }
    var archivio = new ArchivioFinto("s", "Anna");
    Contatore.nuova(archivio, "CO", Finti.ADESSO);
    new VistaContafrecce(archivio).onUpdate(dc);
    Contatore.concludi(archivio, Finti.ADESSO);
    new VistaContafrecce(archivio).onUpdate(dc);
    return true;
}

(:test)
function riquadroSiDisegna(logger as Logger) as Boolean {
    new Riquadro().onUpdate(Schermo.tela());
    return true;
}
