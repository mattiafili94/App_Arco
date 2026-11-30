import Toybox.Lang;

enum Fase {
    FASE_PREPARO, // chiede il codice al server
    FASE_CODICE, // mostra il codice e aspetta che l'atleta lo scriva nell'app
    FASE_COLLEGATO, // "Ciao <nome>" e menu
    FASE_ERRORE, // il codice non è arrivato: si riprova con un tasto
}

//! Il collegamento dell'orologio al profilo dell'atleta. Solo logica: le richieste le fa `Server`, la memoria
//! è `Archivio`, il tempo arriva da fuori (`ogniTanto`). Così si prova tutto nei test con quelli finti.
class Collegamento {
    var fase as Fase = FASE_PREPARO;
    var codice as String or Null;
    var nome as String = "";
    //! L'errore della fase errore, o un avviso mentre si mostra il codice (null = nessuno).
    var errore as Risposte.Errore or Null;
    //! Il codice HTTP o Garmin dell'ultimo errore: si mostra per capire cosa succede sull'orologio vero.
    var numero as Number = 0;

    hidden var _server as Server;
    hidden var _archivio as Archivio;
    hidden var _cambiato as Method() as Void or Null;
    hidden var _segreto as String or Null;
    //! La richiesta in corso (:codice o :stato). Una risposta diversa da quella attesa si ignora
    //! (per esempio quella del vecchio segreto dopo "Scollega").
    hidden var _attesa as Symbol or Null;
    //! Da quando si mostra il codice (null = dal prossimo `ogniTanto`).
    hidden var _codiceDal as Number or Null;

    function initialize(server as Server, archivio as Archivio, cambiato as Method() as Void or Null) {
        _server = server;
        _archivio = archivio;
        _cambiato = cambiato;
    }

    //! All'apertura dell'app.
    function avvia() as Void {
        _segreto = _archivio.segreto();
        var nomeSalvato = _archivio.nome();
        if (_segreto != null && nomeSalvato != null) {
            // Collegato: si entra subito (anche senza rete) e intanto si controlla che lo sia ancora.
            fase = FASE_COLLEGATO;
            nome = nomeSalvato;
            chiediStato();
            avvisa();
            return;
        }
        if (_segreto == null) {
            _segreto = Segreto.nuovo();
            _archivio.salvaSegreto(_segreto as String);
        }
        chiediCodice();
    }

    //! Ogni `Configurazione.OGNI_MS` millisecondi; `adesso` = `System.getTimer()`.
    function ogniTanto(adesso as Number) as Void {
        if (fase != FASE_CODICE || _attesa != null) {
            return;
        }
        if (_codiceDal == null) {
            _codiceDal = adesso;
        }
        if (adesso - (_codiceDal as Number) >= Configurazione.CODICE_VALE_MS) {
            chiediCodice();
        } else {
            chiediStato();
        }
    }

    //! Tasto "conferma" nella fase errore.
    function riprova() as Void {
        if (fase == FASE_ERRORE) {
            chiediCodice();
        }
    }

    //! Il server non ha riconosciuto l'orologio durante un invio: si chiede se è ancora collegato.
    function verifica() as Void {
        if (fase == FASE_COLLEGATO && _attesa == null) {
            chiediStato();
        }
    }

    //! Voce di menu "Scollega" (dopo la conferma): si riparte con un segreto nuovo.
    function scollega() as Void {
        Contatore.dimentica(_archivio);
        _archivio.dimentica();
        codice = null;
        nome = "";
        errore = null;
        avvia();
    }

    function suCodice(stato as Number, dati as Dictionary or String or Null) as Void {
        if (_attesa != :codice) {
            return;
        }
        _attesa = null;
        var nuovo = Risposte.codice(stato, dati);
        if (nuovo != null) {
            fase = FASE_CODICE;
            codice = nuovo;
            errore = null;
            _codiceDal = null;
        } else {
            fase = FASE_ERRORE;
            errore = Risposte.errore(stato);
            numero = stato;
        }
        avvisa();
    }

    function suStato(stato as Number, dati as Dictionary or String or Null) as Void {
        if (_attesa != :stato) {
            return;
        }
        _attesa = null;
        var risposta = Risposte.stato(stato, dati);
        if (risposta == null) {
            // Mentre si mostra il codice si riprova da soli; da collegato si resta collegati (niente rete).
            if (fase == FASE_CODICE) {
                errore = Risposte.errore(stato);
                numero = stato;
                avvisa();
            }
            return;
        }
        if (risposta["collegato"] as Boolean) {
            nome = risposta["nome"] as String;
            _archivio.salvaNome(nome);
            fase = FASE_COLLEGATO;
            errore = null;
            avvisa();
        } else if (fase == FASE_COLLEGATO) {
            // L'atleta l'ha scollegato dall'app (o il suo link è stato revocato).
            scollega();
        } else if (errore != null) {
            errore = null;
            avvisa();
        }
    }

    hidden function chiediCodice() as Void {
        fase = FASE_PREPARO;
        codice = null;
        errore = null;
        _attesa = :codice;
        avvisa();
        _server.nuovo(Segreto.impronta(_segreto as String), method(:suCodice));
    }

    hidden function chiediStato() as Void {
        _attesa = :stato;
        _server.stato(_segreto as String, method(:suStato));
    }

    hidden function avvisa() as Void {
        if (_cambiato != null) {
            (_cambiato as Method() as Void).invoke();
        }
    }
}
