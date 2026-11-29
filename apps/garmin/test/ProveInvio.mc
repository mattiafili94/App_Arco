import Toybox.Lang;
import Toybox.Test;

// La coda: quando parte, quando si svuota e cosa succede quando il server dice di no.

//! Orologio collegato con una simulazione in corso, e il suo segnapunti.
(:test)
class Banco {
    var server as ServerFinto;
    var archivio as ArchivioFinto;
    var invio as Invio;
    var segnapunti as Segnapunti;
    var verifiche as Number = 0;

    function initialize() {
        server = new ServerFinto();
        archivio = new ArchivioFinto("segreto", "Anna");
        invio = new Invio(server, archivio, null);
        archivio.nuovaCorrente(Finti.simulazione("18m", null, "singolo"));
        segnapunti = new Segnapunti(archivio, invio);
        invio.verifica = method(:contaVerifica);
    }

    function contaVerifica() as Void {
        verifiche++;
    }

    function segna(quante as Number) as Void {
        for (var i = 0; i < quante; i++) {
            segnapunti.conferma(Finti.ADESSO + i);
        }
    }

    function corrente() as Simulazione {
        return archivio.corrente() as Simulazione;
    }
}

(:test)
function siSpedisceAFineVoleeNonAOgniFreccia(logger as Logger) as Boolean {
    var b = new Banco();
    b.segna(2);
    Verifica.uguali(b.server.invii(), 0);
    b.segna(1);
    Verifica.uguali(b.server.invii(), 1);
    Verifica.uguali(b.server.frecce.size(), 3);
    Verifica.uguali(b.server.simulazioni.size(), 1);
    Verifica.uguali(b.server.ultimo, "segreto");
    // Una richiesta alla volta: la seconda volée aspetta la risposta alla prima.
    b.segna(3);
    Verifica.uguali(b.server.invii(), 1);
    Verifica.uguali(b.corrente().inAttesa(), 6);
    b.server.accetta();
    Verifica.uguali(b.server.invii(), 2);
    Verifica.uguali(b.server.frecce.size(), 3);
    Verifica.uguali(b.server.frecce[0]["indice"], 3);
    b.server.accetta();
    Verifica.uguali(b.corrente().inAttesa(), 0);
    Verifica.uguali(b.server.invii(), 2);
    Test.assert(!b.archivio.daSpedire());
    return true;
}

(:test)
function unaFrecciaNuovaDuranteLInvioAspetta(logger as Logger) as Boolean {
    var b = new Banco();
    b.segna(4);
    b.server.accetta();
    // La quarta è di una volée non finita: non parte da sola.
    Verifica.uguali(b.server.invii(), 1);
    Verifica.uguali(b.corrente().inAttesa(), 1);
    // Uscendo dal segnapunti sì.
    b.segnapunti.esci();
    Verifica.uguali(b.server.invii(), 2);
    Verifica.uguali(b.server.frecce.size(), 1);
    return true;
}

(:test)
function annullataMentreEraInViaggio(logger as Logger) as Boolean {
    var b = new Banco();
    b.segna(3);
    var inViaggio = b.server.frecce[2]["id"];
    b.segnapunti.annulla(Finti.ADESSO + 10);
    b.server.accetta();
    // Il server l'ha ricevuta: bisogna dirgli che è cancellata.
    Verifica.uguali(b.corrente().confermate, 2);
    Verifica.uguali(b.server.invii(), 2);
    Verifica.uguali(b.server.frecce.size(), 1);
    Verifica.uguali(b.server.frecce[0]["id"], inViaggio);
    Verifica.uguali(b.server.frecce[0]["eliminata"], true);
    b.server.accetta();
    Verifica.uguali(b.corrente().inAttesa(), 0);
    return true;
}

(:test)
function senzaReteSiRiprovaPiuTardi(logger as Logger) as Boolean {
    var b = new Banco();
    b.segna(3);
    b.server.rispondi(-104, null);
    Test.assert(b.invio.daRiprovare);
    Verifica.uguali(b.corrente().inAttesa(), 3);
    // Telefono assente: non si riprova.
    b.invio.ogniTanto(1000, false);
    b.invio.ogniTanto(100000, false);
    Verifica.uguali(b.server.invii(), 1);
    // Torna il telefono: subito, con le stesse frecce.
    var primoId = b.server.frecce[0]["id"];
    b.invio.ogniTanto(105000, true);
    Verifica.uguali(b.server.invii(), 2);
    Verifica.uguali(b.server.frecce[0]["id"], primoId);
    // Telefono c'è ma internet no: si riprova dopo un po', non a ogni giro.
    b.server.rispondi(-300, null);
    b.invio.ogniTanto(110000, true);
    b.invio.ogniTanto(115000, true);
    Verifica.uguali(b.server.invii(), 2);
    b.invio.ogniTanto(110000 + Configurazione.RIPROVA_MS, true);
    Verifica.uguali(b.server.invii(), 3);
    b.server.accetta();
    Verifica.uguali(b.corrente().inAttesa(), 0);
    Test.assert(!b.invio.daRiprovare);
    return true;
}

(:test)
function rispostaStranaNonSvuotaLaCoda(logger as Logger) as Boolean {
    var b = new Banco();
    b.segna(3);
    b.server.rispondi(200, { "accettate" => [], "rifiutate" => [] });
    Verifica.uguali(b.corrente().inAttesa(), 3);
    Test.assert(b.invio.daRiprovare);
    b.invio.spedisci(true);
    b.server.rispondi(503, null);
    Verifica.uguali(b.corrente().inAttesa(), 3);
    Test.assert(b.corrente().problema == null);
    return true;
}

(:test)
function erroreDelDatabaseNonSiRipete(logger as Logger) as Boolean {
    var b = new Banco();
    b.segna(3);
    b.server.rispondi(400, { "code" => "23514" });
    Verifica.uguali(b.corrente().problema, "errore");
    Verifica.uguali(b.archivio.problema(), "errore");
    Verifica.uguali(b.corrente().inAttesa(), 3);
    // Non riparte da sola, né a fine volée né col tempo.
    b.segna(3);
    b.invio.ogniTanto(0, true);
    b.invio.ogniTanto(1000000, true);
    b.invio.spedisci(true);
    Verifica.uguali(b.server.invii(), 1);
    Test.assert(!b.archivio.daSpedire());
    // Solo se lo chiede l'atleta ("Riprova invio").
    b.archivio.riprovaTutte();
    b.invio.spedisci(true);
    Verifica.uguali(b.server.invii(), 2);
    Verifica.uguali(b.server.frecce.size(), 6);
    return true;
}

(:test)
function unaMessaDaParteNonFermaLeAltre(logger as Logger) as Boolean {
    var b = new Banco();
    b.segna(2);
    var vecchia = b.corrente().id;
    b.archivio.nuovaCorrente(Finti.simulazione("3d", null, "3d"));
    b.invio.spedisci(false);
    // Quella lasciata parte tutta, anche la volée a metà.
    Verifica.uguali(b.server.simulazioni[0]["id"], vecchia);
    Verifica.uguali(b.server.frecce.size(), 2);
    b.segna(3);
    b.server.rispondi(409, null);
    Verifica.uguali(b.server.invii(), 2);
    Verifica.uguali(b.server.simulazioni[0]["id"], b.archivio.idCorrente());
    b.server.accetta();
    Verifica.uguali((b.archivio.simulazione(vecchia) as Simulazione).problema, "errore");
    return true;
}

(:test)
function lasciataEMandataSparisce(logger as Logger) as Boolean {
    var b = new Banco();
    b.segna(2);
    var vecchia = b.corrente().id;
    b.archivio.nuovaCorrente(Finti.simulazione("18m", null, "trispot"));
    b.invio.spedisci(false);
    b.server.accetta();
    Test.assert(b.archivio.simulazione(vecchia) == null);
    Verifica.uguali(b.archivio.elenco().size(), 1);
    // Una senza frecce lasciata subito non resta nemmeno.
    var vuota = b.corrente().id;
    b.archivio.nuovaCorrente(Finti.simulazione("18m", null, "singolo"));
    Test.assert(b.archivio.simulazione(vuota) == null);
    return true;
}

(:test)
function presaDalTelefonoSiChiude(logger as Logger) as Boolean {
    var b = new Banco();
    b.segna(3);
    b.server.rifiuta("presa_dal_telefono");
    Test.assert(b.archivio.corrente() == null);
    Verifica.uguali(b.archivio.elenco().size(), 0);
    Test.assert(b.archivio.presa());
    Test.assert(b.segnapunti.simulazione() == null);
    // I tasti non fanno più niente.
    b.segnapunti.conferma(Finti.ADESSO);
    b.segnapunti.su();
    b.segnapunti.annulla(Finti.ADESSO);
    Verifica.uguali(b.server.invii(), 1);
    // Presa e poi conclusa sul telefono: il server risponde "conclusa", stessa cosa.
    var c = new Banco();
    c.segna(3);
    c.server.rifiuta("conclusa");
    Test.assert(c.archivio.corrente() == null && c.archivio.presa());
    return true;
}

(:test)
function altriRifiutiMettonoDaParte(logger as Logger) as Boolean {
    var b = new Banco();
    b.segna(3);
    b.server.rifiuta("data_futura");
    Verifica.uguali(b.corrente().problema, "data");
    var c = new Banco();
    c.segna(3);
    c.server.rifiuta("non_trovata");
    Verifica.uguali(c.corrente().problema, "errore");
    return true;
}

(:test)
function orologioNonRiconosciutoSiControlla(logger as Logger) as Boolean {
    var b = new Banco();
    b.segna(3);
    b.server.rispondi(401, null);
    Verifica.uguali(b.verifiche, 1);
    Verifica.uguali(b.corrente().inAttesa(), 3);
    Test.assert(b.corrente().problema == null);

    // Il collegamento chiede lo stato; se l'atleta l'ha scollegato, va via tutto.
    var server = new ServerFinto();
    var archivio = new ArchivioFinto("vecchio", "Anna");
    var collegamento = new Collegamento(server, archivio, null);
    collegamento.avvia();
    collegamento.suStato(-104, null);
    archivio.nuovaCorrente(Finti.simulazione("18m", null, "singolo"));
    var invio = new Invio(server, archivio, null);
    var segnapunti = new Segnapunti(archivio, invio);
    for (var i = 0; i < 3; i++) {
        segnapunti.conferma(Finti.ADESSO);
    }
    collegamento.verifica();
    Verifica.uguali(server.chiamate[server.chiamate.size() - 1], "stato");
    collegamento.suStato(200, { "collegato" => false, "nome_atleta" => null });
    Verifica.uguali(archivio.elenco().size(), 0);
    Test.assert(archivio.corrente() == null);
    // La risposta dell'invio di prima non conta più.
    server.accetta();
    Verifica.uguali(archivio.elenco().size(), 0);
    Test.assert(!invio.inCorso());
    return true;
}

(:test)
function nonCollegatoNonSpedisce(logger as Logger) as Boolean {
    var server = new ServerFinto();
    var archivio = new ArchivioFinto("segreto", null);
    archivio.nuovaCorrente(Finti.simulazione("18m", null, "singolo"));
    new Invio(server, archivio, null).spedisci(true);
    Verifica.uguali(server.invii(), 0);
    return true;
}

(:test)
function inBackgroundPochePerVolta(logger as Logger) as Boolean {
    var server = new ServerFinto();
    var archivio = new ArchivioFinto("segreto", "Anna");
    var s = Finti.simulazione("18m", null, "singolo");
    Finti.segna(s, 20, "9");
    archivio.nuovaCorrente(s);
    var invio = new Invio(server, archivio, null);
    invio.massimo = Configurazione.FRECCE_PER_RICHIESTA_SFONDO;
    invio.sempreTutto = true;
    Verifica.uguali(invio.massimo, 6);
    invio.spedisci(true);
    for (var i = 0; i < 3; i++) {
        Verifica.uguali(server.frecce.size(), 6);
        server.accetta();
    }
    // Il resto parte di seguito, volée a metà compresa.
    Verifica.uguali(server.frecce.size(), 2);
    server.accetta();
    Test.assert(!invio.inCorso());
    Test.assert(!archivio.daSpedire());
    return true;
}

(:test)
function ilValorePartaDaQuelloDiPrima(logger as Logger) as Boolean {
    var b = new Banco();
    // All'inizio il più alto; su e giù, e ai capi si ricomincia.
    Verifica.uguali(b.segnapunti.scelta, 0);
    b.segnapunti.su();
    Verifica.uguali(b.corrente().valori[b.segnapunti.scelta], "M");
    b.segnapunti.giu();
    b.segnapunti.giu();
    Verifica.uguali(b.corrente().valori[b.segnapunti.scelta], "9");
    b.segnapunti.conferma(Finti.ADESSO);
    Verifica.uguali(b.corrente().valori[b.segnapunti.scelta], "9");
    b.segnapunti.giu();
    b.segnapunti.conferma(Finti.ADESSO);
    // Riaprendo il segnapunti si riparte dall'ultima segnata.
    var altro = new Segnapunti(b.archivio, b.invio);
    Verifica.uguali(b.corrente().valori[altro.scelta], "8");
    altro.annulla(Finti.ADESSO + 1);
    Verifica.uguali(b.corrente().valori[altro.scelta], "9");
    return true;
}

(:test)
function scollegareCancellaLeSimulazioni(logger as Logger) as Boolean {
    var b = new Banco();
    b.segna(2);
    b.archivio.salvaScelta("18m", null, "singolo");
    b.archivio.dimentica();
    Verifica.uguali(b.archivio.elenco().size(), 0);
    Test.assert(b.archivio.corrente() == null);
    Verifica.uguali(b.archivio.inAttesa(), 0);
    // La preferenza sull'ultimo formato resta.
    Verifica.uguali((b.archivio.ultimaScelta() as Array)[0] as String, "18m");
    return true;
}
