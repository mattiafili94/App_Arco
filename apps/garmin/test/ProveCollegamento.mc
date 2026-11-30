import Toybox.Communications;
import Toybox.Lang;
import Toybox.Test;
import Toybox.WatchUi;

// Test della logica (si compilano solo con --unit-test). Server e memoria sono finti: niente rete.

(:test)
function improntaComeIlServer(logger as Logger) as Boolean {
    // Gli stessi valori di sha256 di Node: byte UTF-8, esadecimale minuscolo.
    Verifica.uguali(Segreto.impronta("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    Verifica.uguali(Segreto.impronta("Freccia è già nel 10"),
        "c630affaaa7c137c4ad235e2d02ef9a6ad7b9558674cd749873f41551fdbafda");
    return true;
}

(:test)
function segretoLungoECasuale(logger as Logger) as Boolean {
    var a = Segreto.nuovo();
    Verifica.uguali(a.length(), 64);
    Test.assert(!a.equals(Segreto.nuovo()));
    return true;
}

(:test)
function letturaDelCodice(logger as Logger) as Boolean {
    // Così arriva dal server (`orologio_nuovo_codice`): un oggetto JSON.
    Verifica.uguali(Risposte.codice(200, { "codice" => "A7KM2P" }), "A7KM2P");
    Test.assert(Risposte.codice(200, { "codice" => "A7KM2" }) == null);
    Test.assert(Risposte.codice(200, { "codice" => "A7KM2PP" }) == null);
    Test.assert(Risposte.codice(200, { "codice" => "A7KM0P" }) == null);
    Test.assert(Risposte.codice(200, { "codice" => 234567 }) == null);
    Test.assert(Risposte.codice(200, {}) == null);
    // Una stringa da sola l'orologio vero non la riceve: non si legge più.
    Test.assert(Risposte.codice(200, "A7KM2P") == null);
    Test.assert(Risposte.codice(409, { "codice" => "A7KM2P" }) == null);
    Test.assert(Risposte.codice(200, null) == null);
    return true;
}

//! Il simulatore accetta risposte che l'orologio vero rifiuta: tutto si chiede e si riceve come oggetto JSON.
(:test)
function tutteLeRichiesteVoglionoJson(logger as Logger) as Boolean {
    var server = new ServerSpia();
    var risposta = new Collegamento(server, new ArchivioFinto(null, null), null).method(:suCodice);
    server.nuovo("impronta", risposta);
    server.stato("segreto", risposta);
    server.invia("segreto", [] as Array<Dictionary<String, Object> >, [] as Array<Dictionary<String, Object> >,
        risposta);
    server.inviaSessioni("segreto", [] as Array<Dictionary<String, Object> >, risposta);
    Verifica.uguali(server.funzioni.toString(),
        ["orologio_nuovo_codice", "orologio_stato", "orologio_invia", "orologio_invia_sessioni"].toString());
    for (var i = 0; i < server.tipi.size(); i++) {
        Verifica.uguali(server.tipi[i], Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON);
    }
    return true;
}

//! Il numero dell'errore si vede dove serve per capire: rete e server.
(:test)
function numeroDellErrore(logger as Logger) as Boolean {
    Verifica.uguali(Testi.errore(Risposte.ERRORE_RETE, -400), Testi.di(Rez.Strings.ErroreRete) + "\n(-400)");
    Verifica.uguali(Testi.errore(Risposte.ERRORE_SERVER, 404), Testi.di(Rez.Strings.ErroreServer) + "\n(404)");
    Verifica.uguali(Testi.errore(Risposte.ERRORE_TELEFONO, -104), Testi.di(Rez.Strings.ErroreTelefono));
    Verifica.uguali(Testi.errore(Risposte.ERRORE_OCCUPATO, 503), Testi.di(Rez.Strings.ErroreOccupato));

    var c = new Collegamento(new ServerFinto(), new ArchivioFinto(null, null), null);
    c.avvia();
    c.suCodice(-400, null);
    Verifica.uguali(c.numero, -400);
    c.riprova();
    c.suCodice(200, { "codice" => "ABC234" });
    c.ogniTanto(0);
    c.suStato(404, null);
    Verifica.uguali(c.numero, 404);
    return true;
}

//! Con il numero in fondo, la schermata sta ancora tutta sullo schermo e il numero non viene tagliato.
(:test)
function schermateDiErroreCiStanno(logger as Logger) as Boolean {
    var dc = Schermo.tela();
    var c = new Collegamento(new ServerFinto(), new ArchivioFinto(null, null), null);
    c.codice = "ABC234";
    c.numero = -1001;
    var fasi = [FASE_ERRORE, FASE_CODICE] as Array<Fase>;
    var errori = [Risposte.ERRORE_RETE, Risposte.ERRORE_SERVER] as Array<Risposte.Errore>;
    for (var f = 0; f < fasi.size(); f++) {
        for (var e = 0; e < errori.size(); e++) {
            c.fase = fasi[f];
            c.errore = errori[e];
            var pagina = Disegno.impagina(dc, VistaPrincipale.righeCollegamento(c));
            logger.debug(pagina.testi.toString() + " fino a " + pagina.fine + " su " + dc.getHeight());
            Test.assertMessage(pagina.fine <= dc.getHeight(), "esce sotto");
            Test.assertMessage(pagina.testi.toString().find("(-1001)") != null, "il numero non si vede");
        }
    }
    return true;
}

(:test)
function letturaDelloStato(logger as Logger) as Boolean {
    var r = Risposte.stato(200, { "collegato" => true, "nome_atleta" => "Anna" });
    Test.assert(r != null && (r["collegato"] as Boolean) && (r["nome"] as String).equals("Anna"));
    r = Risposte.stato(200, { "collegato" => false, "nome_atleta" => null });
    Test.assert(r != null && !(r["collegato"] as Boolean) && (r["nome"] as String).equals(""));
    Test.assert(Risposte.stato(200, { "nome_atleta" => "Anna" }) == null);
    Test.assert(Risposte.stato(200, "collegato") == null);
    Test.assert(Risposte.stato(401, { "collegato" => true }) == null);
    return true;
}

(:test)
function erroriDaMostrare(logger as Logger) as Boolean {
    Verifica.uguali(Risposte.errore(-104), Risposte.ERRORE_TELEFONO);
    Verifica.uguali(Risposte.errore(-2), Risposte.ERRORE_TELEFONO);
    Verifica.uguali(Risposte.errore(-300), Risposte.ERRORE_RETE);
    Verifica.uguali(Risposte.errore(500), Risposte.ERRORE_OCCUPATO);
    Verifica.uguali(Risposte.errore(409), Risposte.ERRORE_SERVER);
    return true;
}

(:test)
function primoAvvioFinoAlCollegamento(logger as Logger) as Boolean {
    var server = new ServerFinto();
    var archivio = new ArchivioFinto(null, null);
    var c = new Collegamento(server, archivio, null);
    c.avvia();
    var segreto = archivio.segreto() as String;
    Verifica.uguali(segreto.length(), 64);
    Verifica.uguali(server.ultimo, Segreto.impronta(segreto));
    Verifica.uguali(c.fase, FASE_PREPARO);

    c.suCodice(200, { "codice" => "ABC234" });
    Verifica.uguali(c.fase, FASE_CODICE);
    Verifica.uguali(c.codice, "ABC234");

    c.ogniTanto(1000);
    Verifica.uguali(server.chiamate.size(), 2);
    Verifica.uguali(server.ultimo, segreto);
    // Mentre aspetta la risposta non ne manda un'altra.
    c.ogniTanto(6000);
    Verifica.uguali(server.chiamate.size(), 2);

    c.suStato(200, { "collegato" => false, "nome_atleta" => null });
    Verifica.uguali(c.fase, FASE_CODICE);
    c.ogniTanto(11000);
    c.suStato(200, { "collegato" => true, "nome_atleta" => "Anna" });
    Verifica.uguali(c.fase, FASE_COLLEGATO);
    Verifica.uguali(c.nome, "Anna");
    Verifica.uguali(archivio.nome(), "Anna");
    // Collegato: niente più richieste.
    c.ogniTanto(16000);
    Verifica.uguali(server.chiamate.size(), 3);
    return true;
}

(:test)
function codiceScadutoNeChiedeUnoNuovo(logger as Logger) as Boolean {
    var server = new ServerFinto();
    var archivio = new ArchivioFinto(null, null);
    var c = new Collegamento(server, archivio, null);
    c.avvia();
    var segreto = archivio.segreto();
    c.suCodice(200, { "codice" => "ABC234" });
    c.ogniTanto(0);
    c.suStato(-104, null);
    Verifica.uguali(c.errore, Risposte.ERRORE_TELEFONO);
    Verifica.uguali(c.fase, FASE_CODICE);
    c.ogniTanto(Configurazione.CODICE_VALE_MS);
    Verifica.uguali(server.chiamate[server.chiamate.size() - 1], "nuovo");
    Verifica.uguali(c.fase, FASE_PREPARO);
    // Stesso segreto: il server cancella da solo il codice vecchio.
    Verifica.uguali(archivio.segreto(), segreto);
    return true;
}

(:test)
function senzaTelefonoSiRiprova(logger as Logger) as Boolean {
    var server = new ServerFinto();
    var c = new Collegamento(server, new ArchivioFinto(null, null), null);
    c.avvia();
    c.suCodice(-104, null);
    Verifica.uguali(c.fase, FASE_ERRORE);
    Verifica.uguali(c.errore, Risposte.ERRORE_TELEFONO);
    c.ogniTanto(5000);
    Verifica.uguali(server.chiamate.size(), 1);
    c.riprova();
    Verifica.uguali(server.chiamate.size(), 2);
    Verifica.uguali(c.fase, FASE_PREPARO);
    return true;
}

(:test)
function giaCollegatoEntraSubito(logger as Logger) as Boolean {
    var server = new ServerFinto();
    var c = new Collegamento(server, new ArchivioFinto("s", "Anna"), null);
    c.avvia();
    Verifica.uguali(c.fase, FASE_COLLEGATO);
    Verifica.uguali(c.nome, "Anna");
    Verifica.uguali(server.chiamate[0], "stato");
    // Senza rete resta collegato.
    c.suStato(-104, null);
    Verifica.uguali(c.fase, FASE_COLLEGATO);
    return true;
}

(:test)
function scollegatoDallAppRiparte(logger as Logger) as Boolean {
    var server = new ServerFinto();
    var archivio = new ArchivioFinto("vecchio", "Anna");
    var c = new Collegamento(server, archivio, null);
    c.avvia();
    c.suStato(200, { "collegato" => false, "nome_atleta" => null });
    Verifica.uguali(c.fase, FASE_PREPARO);
    Test.assert(archivio.nome() == null);
    Test.assert(!"vecchio".equals(archivio.segreto()));
    Verifica.uguali(server.chiamate[1], "nuovo");
    return true;
}

(:test)
function scollegaDalMenu(logger as Logger) as Boolean {
    var server = new ServerFinto();
    var archivio = new ArchivioFinto("vecchio", "Anna");
    var c = new Collegamento(server, archivio, null);
    c.avvia();
    c.scollega();
    Verifica.uguali(c.fase, FASE_PREPARO);
    Test.assert(archivio.nome() == null);
    Test.assert(!"vecchio".equals(archivio.segreto()));
    // La risposta della verifica col vecchio segreto, arrivata dopo, non conta.
    c.suStato(200, { "collegato" => true, "nome_atleta" => "Anna" });
    Verifica.uguali(c.fase, FASE_PREPARO);
    return true;
}

(:test)
function formatiDentroLApp(logger as Logger) as Boolean {
    var dati = WatchUi.loadResource(Rez.JsonData.Formati) as Dictionary;
    var formati = dati["formati"] as Array;
    Test.assert(formati.size() > 0);
    Verifica.uguali((formati[0] as Dictionary)["codice"] as String, "18m");
    return true;
}
