import Toybox.Lang;

//! Manda la coda con `orologio_invia` (simulazioni) e `orologio_invia_sessioni` (contafrecce): una per richiesta,
//! una richiesta alla volta, prima le simulazioni.
//! Una freccia esce dalla coda solo quando il server ha risposto. Senza rete si riprova più tardi; se invece il
//! database rifiuta la richiesta, la simulazione si mette da parte (non si ripete all'infinito).
(:background)
class Invio {
    //! Quante frecce al massimo in una richiesta (in background c'è meno memoria).
    var massimo as Number = Configurazione.FRECCE_PER_RICHIESTA;
    //! Vero dopo un invio non arrivato: si riprova da soli.
    var daRiprovare as Boolean = false;
    //! In background: si manda sempre tutto, anche la volée non finita.
    var sempreTutto as Boolean = false;

    hidden var _server as Server;
    hidden var _archivio as Archivio;
    hidden var _cambiato as Method() as Void or Null;
    //! Da chiamare se il server non riconosce più l'orologio.
    var verifica as Method() as Void or Null;

    //! La simulazione (o sessione) della richiesta in corso (null = nessuna).
    hidden var _inVolo as String or Null;
    //! I numeri delle frecce che ci sono dentro.
    hidden var _buone as Array<Number> = [] as Array<Number>;
    hidden var _cancellate as Array<Number> = [] as Array<Number>;
    //! Nella richiesta c'è anche "conclusa".
    hidden var _fine as Boolean = false;
    hidden var _segreto as String or Null;
    //! Se in viaggio c'è una sessione del contafrecce, il suo `modificato_il`; null = una simulazione.
    hidden var _sessione as String or Null;
    //! Qualcuno ha chiesto di mandare anche la sessione che si sta contando.
    hidden var _contando as Boolean = false;
    //! Qualcuno ha chiesto di mandare anche la volée non finita.
    hidden var _tutto as Boolean = false;
    hidden var _fallitoAlle as Number or Null;
    hidden var _telefonoCera as Boolean = true;

    function initialize(server as Server, archivio as Archivio, cambiato as Method() as Void or Null) {
        _server = server;
        _archivio = archivio;
        _cambiato = cambiato;
    }

    function inCorso() as Boolean {
        return _inVolo != null;
    }

    //! Manda la prossima richiesta, se ce n'è una e non ne sta già andando un'altra. `tutto` = anche le frecce
    //! della volée non finita (uscendo dal segnapunti, riaprendo l'app, riprovando).
    function spedisci(tutto as Boolean) as Void {
        if (tutto) {
            _tutto = true;
            _contando = true;
        }
        var segreto = _archivio.segreto();
        if (_inVolo != null || segreto == null || _archivio.nome() == null) {
            return;
        }
        var ids = _archivio.elenco();
        var corrente = _archivio.idCorrente();
        for (var i = 0; i < ids.size(); i++) {
            var s = _archivio.simulazione(ids[i]);
            if (s == null || s.problema != null) {
                continue;
            }
            var eCorrente = s.id.equals(corrente);
            var anche = sempreTutto || _tutto || !eCorrente;
            if (!s.daInviare(anche)) {
                continue;
            }
            var pacco = s.pacco(anche, massimo);
            if (eCorrente && !pacco.troncato) {
                _tutto = false;
            }
            _inVolo = s.id;
            _sessione = null;
            _buone = pacco.buone;
            _cancellate = pacco.cancellate;
            _segreto = segreto;
            var testata = s.testata();
            // Dopo "conclusa" il server non accetta altro: va con le ultime frecce, mai prima.
            _fine = s.conclusa && !pacco.troncato;
            if (_fine) {
                testata["conclusa"] = true;
            }
            // In background la memoria è poca: la simulazione intera non serve più.
            s = null;
            _server.invia(segreto, [testata] as Array<Dictionary<String, Object> >, pacco.frecce, method(:suInvio));
            return;
        }
        _tutto = false;
        if (!spedisciSessione(segreto)) {
            daRiprovare = false;
        }
    }

    //! La prossima sessione del contafrecce da mandare (in `Contatore` c'è com'è fatta); falso se non ce n'è.
    hidden function spedisciSessione(segreto as String) as Boolean {
        var ids = _archivio.leggi("sfs") as Array<String> or Null;
        var quante = ids == null ? 0 : ids.size();
        for (var i = 0; i < quante; i++) {
            var id = (ids as Array<String>)[i];
            var eAperta = id.equals(_archivio.leggi("sessione"));
            if (eAperta && !sempreTutto && !_contando) {
                continue;
            }
            var riga = _archivio.leggi("sf:" + id) as Dictionary<String, Object>;
            if (eAperta) {
                _contando = false;
            }
            _inVolo = id;
            _sessione = riga["modificato_il"] as String;
            _segreto = segreto;
            _server.inviaSessioni(segreto, [riga] as Array<Dictionary<String, Object> >, method(:suInvio));
            return true;
        }
        _contando = false;
        return false;
    }

    //! La sessione non è più da mandare.
    hidden function fuoriCoda(id as String) as Void {
        var ids = _archivio.leggi("sfs") as Array<String>;
        ids.remove(id);
        _archivio.scrivi("sfs", ids);
    }

    function suInvio(stato as Number, dati as Dictionary or String or Null) as Void {
        var id = _inVolo;
        if (id == null) {
            return;
        }
        _inVolo = null;
        // Scollegato mentre la richiesta era in viaggio: quella roba non c'è più.
        if (!(_segreto as String).equals(_archivio.segreto())) {
            avvisa();
            return;
        }
        if (stato == 200 && dati instanceof Dictionary) {
            var risposta = dati as Dictionary;
            var accettate = risposta["accettate"] as Array or Null;
            var motivo = motivoRifiuto(risposta, id as String);
            if (accettate != null && accettate.indexOf(id) >= 0) {
                daRiprovare = false;
                arrivata(id as String);
            } else if (motivo != null) {
                rifiutata(id as String, motivo);
            } else {
                fallita();
                return;
            }
            spedisci(false);
            avvisa();
        } else if (stato == 401 || stato == 403) {
            fallita();
            if (verifica != null) {
                (verifica as Method() as Void).invoke();
            }
        } else if (stato == 400 || stato == 409 || stato == 413 || stato == 422) {
            // Il database non la vuole e non la vorrà: da parte.
            daParte(id as String, "errore");
            spedisci(false);
            avvisa();
        } else {
            fallita();
        }
    }

    //! Ogni `Configurazione.OGNI_MS`: riprova se l'ultima non è arrivata, subito quando torna il telefono.
    function ogniTanto(adesso as Number, telefono as Boolean) as Void {
        var tornato = telefono && !_telefonoCera;
        _telefonoCera = telefono;
        if (!daRiprovare || _inVolo != null) {
            return;
        }
        if (_fallitoAlle == null) {
            _fallitoAlle = adesso;
        }
        if (telefono && (tornato || adesso - (_fallitoAlle as Number) >= Configurazione.RIPROVA_MS)) {
            daRiprovare = false;
            spedisci(true);
        }
    }

    //! La simulazione si carica solo qui dentro: in background la memoria basta per una sola copia.
    hidden function arrivata(id as String) as Void {
        if (_sessione != null) {
            // Cambiata mentre era in viaggio: resta da mandare.
            var riga = _archivio.leggi("sf:" + id) as Dictionary;
            if ((_sessione as String).equals(riga["modificato_il"] as String)) {
                fuoriCoda(id);
                if (!id.equals(_archivio.leggi("sessione"))) {
                    _archivio.togli("sf:" + id);
                }
            }
            return;
        }
        var s = _archivio.simulazione(id);
        if (s == null) {
            return;
        }
        s.conferma(_buone, _cancellate);
        // Quella che non si segna più, una volta mandata tutta, non serve. Se "Fine" è stato premuto mentre la
        // richiesta era in viaggio, resta da dirlo al server.
        if (!id.equals(_archivio.idCorrente()) && s.inAttesa() == 0 && (!s.conclusa || _fine)) {
            // Via la copia prima di cancellare: in background, con tutte e due, la memoria non basta.
            s = null;
            _archivio.rimuovi(id);
        } else {
            _archivio.salvaCoda(s);
        }
    }

    hidden function rifiutata(id as String, motivo as String) as Void {
        if (motivo.equals("presa_dal_telefono") || motivo.equals("conclusa")) {
            _archivio.rimuovi(id);
            _archivio.segnaPresa();
        } else {
            daParte(id, motivo.equals("data_futura") ? "data" : "errore");
        }
    }

    hidden function daParte(id as String, problema as String) as Void {
        if (_sessione != null) {
            fuoriCoda(id);
            var messe = _archivio.leggi("sfp") as Dictionary or Null;
            if (messe == null) {
                messe = {};
            }
            messe[id] = problema;
            _archivio.scrivi("sfp", messe);
            return;
        }
        var s = _archivio.simulazione(id);
        if (s != null) {
            s.problema = problema;
            _archivio.salvaCoda(s);
        }
    }

    hidden function motivoRifiuto(risposta as Dictionary, id as String) as String or Null {
        var rifiutate = risposta["rifiutate"] as Array or Null;
        if (rifiutate == null) {
            return null;
        }
        for (var i = 0; i < rifiutate.size(); i++) {
            var r = rifiutate[i] as Dictionary;
            if (id.equals(r["id"] as String)) {
                return r["motivo"] as String;
            }
        }
        return null;
    }

    hidden function fallita() as Void {
        daRiprovare = true;
        _fallitoAlle = null;
        avvisa();
    }

    hidden function avvisa() as Void {
        if (_cambiato != null) {
            (_cambiato as Method() as Void).invoke();
        }
    }
}
