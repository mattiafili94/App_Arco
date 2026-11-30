import Toybox.Lang;
import Toybox.Test;

// Totali e conteggi finali, "Fine", il riepilogo di fine volée e le simulazioni rimaste aperte.

(:test)
class VibrazioneFinta extends Vibrazione {
    var volte as Number = 0;

    function initialize() {
        Vibrazione.initialize();
    }

    function vibra() as Void {
        volte++;
    }
}

(:test)
module Riassunto {
    //! Segna gruppi di frecce uguali: [["10", 30], ["9", 30]].
    function frecce(s as Simulazione, gruppi as Array) as Simulazione {
        for (var i = 0; i < gruppi.size(); i++) {
            var gruppo = gruppi[i] as Array;
            Finti.segna(s, gruppo[1] as Number, gruppo[0] as String);
        }
        return s;
    }

    //! "totale [etichetta:quante etichetta:quante]" per il totale e per ogni prova, separati da "|".
    function testo(s as Simulazione) as String {
        var parti = Conti.riepilogo(s, Formati.conteggi(Formati.carica(), s.formato));
        var testo = "";
        for (var i = 0; i < parti.size(); i++) {
            testo += (i > 0 ? " | " : "") + parti[i].totale;
            for (var j = 0; j < parti[i].conteggi.size(); j++) {
                testo += Lang.format(" $1$:$2$", [parti[i].conteggi[j][0], parti[i].conteggi[j][1]]);
            }
        }
        return testo;
    }

    //! La riga della simulazione nell'ultima richiesta.
    function mandata(server as ServerFinto) as Dictionary<String, Object> {
        return server.simulazioni[0];
    }
}

// Gli stessi esempi di packages/shared/src/segnapunti.test.ts ("riepilogo di una simulazione").
(:test)
function totaliEConteggiComeNellaWebApp(logger as Logger) as Boolean {
    var vuota = Finti.simulazione("18m", null, "singolo");
    Verifica.uguali(Riassunto.testo(vuota), "0 10:0 9:0");
    Verifica.uguali(
        Riassunto.testo(Riassunto.frecce(Finti.simulazione("18m", null, "singolo"), [["10", 30], ["9", 30]])),
        "570 10:30 9:30");
    // A metà: conteggi parziali.
    Verifica.uguali(
        Riassunto.testo(Riassunto.frecce(Finti.simulazione("18m", null, "trispot"),
            [["10", 1], ["9", 1], ["M", 1], ["8", 2], ["10", 1]])),
        "45 10:2 9:1");
    // Outdoor: la X vale 10 e si conta sia tra i 10+X sia tra le X.
    Verifica.uguali(
        Riassunto.testo(Riassunto.frecce(Finti.simulazione("70m", 70, "122"),
            [["X", 2], ["10", 1], ["9", 2], ["M", 1], ["8", 30], ["7", 36]])),
        "540 10+X:3 X:2");
    // 25+18: totale e poi le due prove.
    Verifica.uguali(
        Riassunto.testo(Riassunto.frecce(Finti.simulazione("25+18m", null, "singolo"), [["10", 60], ["9", 60]])),
        "1140 10:60 9:60 | 600 10:60 9:0 | 540 10:0 9:60");
    Verifica.uguali(
        Riassunto.testo(Riassunto.frecce(Finti.simulazione("doppio70m", 60, "122"), [["X", 72], ["10", 72]])),
        "1440 10+X:144 X:72 | 720 10+X:72 X:72 | 720 10+X:72 X:0");
    return true;
}

(:test)
function conteggiDiOgniAltroFormato(logger as Logger) as Boolean {
    Verifica.uguali(
        Riassunto.testo(Riassunto.frecce(Finti.simulazione("25m", null, "singolo"), [["10", 2], ["9", 1]])),
        "29 10:2 9:1");
    var campagna = ["12+12", "24+24"];
    for (var i = 0; i < campagna.size(); i++) {
        Verifica.uguali(
            Riassunto.testo(Riassunto.frecce(Finti.simulazione(campagna[i], null, "campagna"),
                [["6", 3], ["5", 2], ["4", 1]])),
            "32 6:3 5:2");
    }
    Verifica.uguali(
        Riassunto.testo(Riassunto.frecce(Finti.simulazione("3d", null, "3d"),
            [["11", 2], ["10", 1], ["8", 1], ["M", 1]])),
        "40 11:2 10:1");
    // Doppio interrotto nella prima prova: la seconda è a zero.
    var parti = Conti.riepilogo(Riassunto.frecce(Finti.simulazione("doppio70m", 50, "80"), [["9", 10]]),
        Formati.conteggi(Formati.carica(), "doppio70m"));
    Verifica.uguali([parti[0].frecce, parti[0].frecceInTutto, parti[1].frecce, parti[2].frecce,
        parti[2].totale].toString(), [10, 144, 10, 0, 0].toString());
    return true;
}

(:test)
function fineVoleeVibraEMostraUnAttimo(logger as Logger) as Boolean {
    var b = new Banco();
    var vibrazione = new VibrazioneFinta();
    b.segnapunti.vibrazione = vibrazione;
    b.segna(2);
    Test.assert(b.segnapunti.pausa == null);
    Verifica.uguali(vibrazione.volte, 0);
    b.segnapunti.premi(Finti.ADESSO);
    Verifica.uguali(vibrazione.volte, 1);
    var pausa = b.segnapunti.pausa as Conti.Volee;
    Verifica.uguali([pausa.volee, pausa.frecce.size()].toString(), [1, 3].toString());
    // Un tasto la chiude soltanto: non segna e non cambia valore.
    Verifica.uguali(b.segnapunti.premi(Finti.ADESSO), AZIONE_NIENTE);
    Test.assert(b.segnapunti.pausa == null);
    Verifica.uguali(b.corrente().frecce.size(), 3);
    b.segna(3);
    var scelta = b.segnapunti.scelta;
    b.segnapunti.giu();
    Test.assert(b.segnapunti.pausa == null);
    Verifica.uguali(b.segnapunti.scelta, scelta);
    // Indietro durante la pausa: chiede subito di cancellare l'ultima.
    b.segna(3);
    Verifica.uguali(b.segnapunti.indietro(), AZIONE_CHIEDI_CANCELLA);
    Test.assert(b.segnapunti.pausa == null);
    Verifica.uguali(vibrazione.volte, 3);
    return true;
}

(:test)
function siAvvisaSoloDiQuelloCheNonEPartito(logger as Logger) as Boolean {
    var b = new Banco();
    var vista = new VistaSegnapunti(b.segnapunti, b.archivio);
    b.segna(2);
    // La volée a metà non è in ritardo.
    Test.assert(vista.dati(b.corrente(), 0).stato == null);
    b.segna(1);
    b.server.rispondi(-104, null);
    Verifica.uguali(vista.dati(b.corrente(), 0).stato, "Da inviare: 3");
    b.segna(4);
    Verifica.uguali(vista.dati(b.corrente(), 0).stato, "Da inviare: 6");
    while (b.corrente().daInviare(false)) {
        b.server.accetta();
    }
    Test.assert(vista.dati(b.corrente(), 0).stato == null);
    return true;
}

(:test)
function fineParteConLeUltimeFrecce(logger as Logger) as Boolean {
    var b = new Banco();
    var id = b.corrente().id;
    b.segna(3);
    b.server.accetta();
    b.segna(1);
    Test.assert(!Riassunto.mandata(b.server).hasKey("conclusa"));
    b.segnapunti.concludi(Finti.ADESSO + 100);
    Verifica.uguali(b.server.invii(), 2);
    Verifica.uguali(Riassunto.mandata(b.server)["conclusa"], true);
    Verifica.uguali(Riassunto.mandata(b.server)["id"], id);
    Verifica.uguali(b.server.frecce.size(), 1);
    // Chiusa subito: non si segna più.
    Test.assert(b.archivio.corrente() == null);
    b.segnapunti.conferma(Finti.ADESSO + 101);
    Verifica.uguali((b.archivio.simulazione(id) as Simulazione).frecce.size(), 4);
    Verifica.uguali(b.segnapunti.statoConclusa(), "Da inviare: 1");
    Verifica.uguali((b.segnapunti.riepilogo as Array<Conti.Parziale>)[0].totale, 40);
    b.server.accetta();
    Test.assert(b.archivio.simulazione(id) == null);
    Test.assert(b.segnapunti.statoConclusa() == null);
    Test.assert(!b.archivio.daSpedire());
    return true;
}

(:test)
function fineConTuttoGiaArrivato(logger as Logger) as Boolean {
    var b = new Banco();
    var id = b.corrente().id;
    b.segna(3);
    b.server.accetta();
    b.segnapunti.concludi(Finti.ADESSO + 100);
    // Nessuna freccia, solo "Fine".
    Verifica.uguali(b.server.invii(), 2);
    Verifica.uguali(b.server.frecce.size(), 0);
    Verifica.uguali(Riassunto.mandata(b.server)["conclusa"], true);
    Verifica.uguali(Riassunto.mandata(b.server)["modificato_il"], "2026-11-18T11:08:20Z");
    // La risposta si perde: "Fine" resta da mandare, anche ad app chiusa.
    b.server.rispondi(-104, null);
    Verifica.uguali(b.segnapunti.statoConclusa(), "Fine da inviare");
    Test.assert(b.archivio.daSpedire());
    Test.assert(Chiusura.fineInAttesa(b.archivio));
    Verifica.uguali(b.archivio.inAttesa(), 0);
    b.invio.spedisci(true);
    Verifica.uguali(Riassunto.mandata(b.server)["conclusa"], true);
    b.server.accetta();
    Test.assert(b.archivio.simulazione(id) == null);
    Test.assert(!Chiusura.fineInAttesa(b.archivio));
    return true;
}

(:test)
function fineMentreUnaRichiestaEInViaggio(logger as Logger) as Boolean {
    var b = new Banco();
    var id = b.corrente().id;
    b.segna(3);
    b.segnapunti.concludi(Finti.ADESSO + 100);
    Verifica.uguali(b.server.invii(), 1);
    // La risposta è per le frecce di prima di "Fine": la simulazione non va buttata.
    b.server.accetta();
    Test.assert(b.archivio.simulazione(id) != null);
    Verifica.uguali(b.server.invii(), 2);
    Verifica.uguali(Riassunto.mandata(b.server)["conclusa"], true);
    b.server.accetta();
    Test.assert(b.archivio.simulazione(id) == null);
    return true;
}

(:test)
function fineSoloDopoTutteLeFrecce(logger as Logger) as Boolean {
    // Senza rete per tutta la gara, poi parte a pezzi (come in background).
    var server = new ServerFinto();
    var archivio = new ArchivioFinto("segreto", "Anna");
    var s = Finti.simulazione("18m", null, "singolo");
    Finti.segna(s, 14, "9");
    archivio.nuovaCorrente(s);
    Chiusura.concludi(archivio, s, Finti.ADESSO + 100);
    var invio = new Invio(server, archivio, null);
    invio.massimo = Configurazione.FRECCE_PER_RICHIESTA_SFONDO;
    invio.sempreTutto = true;
    invio.spedisci(true);
    for (var i = 0; i < 2; i++) {
        Verifica.uguali(server.frecce.size(), 6);
        Test.assert(!Riassunto.mandata(server).hasKey("conclusa"));
        server.accetta();
    }
    Verifica.uguali(server.frecce.size(), 2);
    Verifica.uguali(Riassunto.mandata(server)["conclusa"], true);
    server.accetta();
    Verifica.uguali(archivio.elenco().size(), 0);
    return true;
}

(:test)
function fineConProblemaOPresaDalTelefono(logger as Logger) as Boolean {
    var b = new Banco();
    b.segna(1);
    b.segnapunti.concludi(Finti.ADESSO + 100);
    b.server.rifiuta("data_futura");
    Verifica.uguali(b.segnapunti.statoConclusa(), "Controlla data e ora");
    // "Riprova invio" rimanda anche "Fine".
    b.archivio.riprovaTutte();
    b.invio.spedisci(true);
    Verifica.uguali(Riassunto.mandata(b.server)["conclusa"], true);
    b.server.rifiuta("presa_dal_telefono");
    Verifica.uguali(b.segnapunti.statoConclusa(), "Continuata sul telefono");
    Verifica.uguali(b.archivio.elenco().size(), 0);
    return true;
}

(:test)
function fineChiedeConfermaEDiceCosaManca(logger as Logger) as Boolean {
    var b = new Banco();
    // Senza frecce non c'è niente da finire.
    b.segnapunti.concludi(Finti.ADESSO);
    Test.assert(b.segnapunti.riepilogo == null);
    Test.assert(b.archivio.corrente() != null);
    b.segna(59);
    Verifica.uguali(ComandiSegnapunti.domandaFine(b.corrente()), "Frecce mancanti: 1. Finire?");
    b.segna(1);
    b.segnapunti.chiudiPausa();
    Verifica.uguali(ComandiSegnapunti.domandaFine(b.corrente()), "Finire la simulazione?");
    // A simulazione completa il tasto di conferma propone "Fine".
    Verifica.uguali(b.segnapunti.premi(Finti.ADESSO), AZIONE_CHIEDI_FINE);
    b.segnapunti.concludi(Finti.ADESSO + 100);
    // Nel riepilogo conferma e indietro escono.
    Verifica.uguali(b.segnapunti.premi(Finti.ADESSO), AZIONE_ESCI);
    Verifica.uguali(b.segnapunti.indietro(), AZIONE_ESCI);
    return true;
}

(:test)
function nelRiepilogoSuEGiuCambianoProva(logger as Logger) as Boolean {
    var b = new Banco();
    var s = Finti.simulazione("25+18m", null, "singolo");
    b.archivio.nuovaCorrente(s);
    b.segna(2);
    b.segnapunti.concludi(Finti.ADESSO + 100);
    Verifica.uguali((b.segnapunti.riepilogo as Array<Conti.Parziale>).size(), 3);
    Verifica.uguali(b.segnapunti.pagina, 0);
    b.segnapunti.giu();
    b.segnapunti.giu();
    Verifica.uguali(b.segnapunti.pagina, 2);
    b.segnapunti.giu();
    Verifica.uguali(b.segnapunti.pagina, 0);
    b.segnapunti.su();
    Verifica.uguali(b.segnapunti.pagina, 2);
    var vista = new VistaSegnapunti(b.segnapunti, b.archivio);
    vista.onUpdate(Schermo.tela());
    return true;
}

(:test)
function simulazioneLasciataAMeta(logger as Logger) as Boolean {
    var b = new Banco();
    // Appena scelta, senza frecce: niente da continuare.
    Test.assert(Chiusura.aperta(b.archivio) == null);
    b.segna(2);
    Verifica.uguali((Chiusura.aperta(b.archivio) as Simulazione).frecce.size(), 2);
    Verifica.uguali(VistaPrincipale.descrizione(b.corrente()), "18 m · 2/60");
    // Dopo "Fine" non si propone più.
    b.segnapunti.concludi(Finti.ADESSO + 100);
    Test.assert(Chiusura.aperta(b.archivio) == null);
    return true;
}

(:test)
function nuovaChiudendoOLasciandoQuellaDiPrima(logger as Logger) as Boolean {
    var orologio = new Orologio();
    var server = new ServerFinto();
    orologio.archivio = new ArchivioFinto("segreto", "Anna");
    orologio.invio = new Invio(server, orologio.archivio, null);

    // "Fine e nuova": quella di prima parte con "conclusa".
    var prima = Finti.simulazione("18m", null, "singolo");
    Finti.segna(prima, 2, "9");
    orologio.archivio.nuovaCorrente(prima);
    orologio.chiudiPrima = true;
    var seconda = Finti.simulazione("3d", null, "3d");
    NuovaSimulazione.passaA(orologio, seconda, Finti.ADESSO + 100);
    Verifica.uguali(orologio.archivio.idCorrente(), seconda.id);
    Verifica.uguali(Riassunto.mandata(server)["id"], prima.id);
    Verifica.uguali(Riassunto.mandata(server)["conclusa"], true);
    Verifica.uguali(orologio.chiudiPrima, false);
    server.accetta();
    Test.assert(orologio.archivio.simulazione(prima.id) == null);

    // "Lascia aperta": le sue frecce partono, senza "conclusa".
    var s = orologio.archivio.corrente() as Simulazione;
    Finti.segna(s, 1, "11");
    orologio.archivio.salva(s);
    NuovaSimulazione.passaA(orologio, Finti.simulazione("18m", null, "trispot"), Finti.ADESSO + 200);
    Verifica.uguali(Riassunto.mandata(server)["id"], seconda.id);
    Test.assert(!Riassunto.mandata(server).hasKey("conclusa"));
    return true;
}
