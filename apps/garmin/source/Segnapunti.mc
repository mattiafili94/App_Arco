import Toybox.Lang;
import Toybox.Time;

//! Cosa deve fare la schermata dopo un tasto.
enum Azione {
    AZIONE_NIENTE,
    AZIONE_ESCI,
    AZIONE_CHIEDI_FINE,
    AZIONE_CHIEDI_CANCELLA,
}

//! Il segnapunti della simulazione in corso: il valore scelto, conferma e cancella, il riepilogo di fine volée e
//! quello dopo "Fine". Solo logica.
class Segnapunti {
    //! Quanto resta il riepilogo di fine volée (o piazzola), in millisecondi.
    static const PAUSA_MS = 2500;

    //! La posizione, tra i valori del bersaglio, di quello che si sta per segnare.
    var scelta as Number = 0;
    //! La volée appena finita, da far vedere per un attimo; null = si segna.
    var pausa as Conti.Volee or Null;
    //! Dopo "Fine": il totale e le prove; null = non ancora.
    var riepilogo as Array<Conti.Parziale> or Null;
    //! La pagina del riepilogo (0 = totale).
    var pagina as Number = 0;
    var vibrazione as Vibrazione = new Vibrazione();

    hidden var _archivio as Archivio;
    hidden var _invio as Invio;
    //! La simulazione appena conclusa.
    hidden var _conclusa as String or Null;

    function initialize(archivio as Archivio, invio as Invio) {
        _archivio = archivio;
        _invio = invio;
        var s = simulazione();
        if (s != null) {
            riparti(s);
        }
    }

    //! Null se la simulazione si è chiusa ("Fine", passata al telefono, orologio scollegato).
    function simulazione() as Simulazione or Null {
        return _archivio.corrente();
    }

    //! Tasto "conferma" (o tocco).
    function premi(adesso as Number) as Azione {
        var s = simulazione();
        if (riepilogo != null || s == null) {
            return AZIONE_ESCI;
        }
        if (pausa != null) {
            // Chi preme per andare avanti non deve segnare una freccia senza volerlo.
            chiudiPausa();
            return AZIONE_NIENTE;
        }
        if (s.completa()) {
            return AZIONE_CHIEDI_FINE;
        }
        conferma(adesso);
        return AZIONE_NIENTE;
    }

    //! Tasto "indietro": cancella l'ultima (con domanda); senza frecce, o a cose finite, esce.
    function indietro() as Azione {
        var s = simulazione();
        if (riepilogo != null || s == null) {
            return AZIONE_ESCI;
        }
        chiudiPausa();
        return s.frecce.size() == 0 ? AZIONE_ESCI : AZIONE_CHIEDI_CANCELLA;
    }

    //! Su = punteggio più alto (i valori sono in ordine dal più alto; ai capi si ricomincia). Nel riepilogo, la
    //! pagina prima.
    function su() as Void {
        sposta(-1);
    }

    function giu() as Void {
        sposta(1);
    }

    //! Segna la freccia. A fine volée (o piazzola) vibra, la fa vedere un attimo e parte l'invio: mai una richiesta
    //! a ogni freccia.
    function conferma(adesso as Number) as Void {
        var s = simulazione();
        if (s == null || scelta >= s.valori.size() || !s.aggiungi(s.valori[scelta], adesso)) {
            return;
        }
        _archivio.salva(s);
        contaOggi(s, adesso);
        if (s.fineVolee()) {
            pausa = Conti.volee(s);
            vibrazione.vibra();
            _invio.spedisci(true);
        }
    }

    function chiudiPausa() as Void {
        pausa = null;
    }

    function annulla(adesso as Number) as Void {
        chiudiPausa();
        var s = simulazione();
        if (s != null && s.annulla(adesso)) {
            _archivio.salva(s);
            contaOggi(s, adesso);
            riparti(s);
        }
    }

    //! "Fine", dopo la conferma: da qui la simulazione è del telefono.
    function concludi(adesso as Number) as Void {
        var s = simulazione();
        if (s == null || s.frecce.size() == 0) {
            return;
        }
        chiudiPausa();
        Chiusura.concludi(_archivio, s, adesso);
        _conclusa = s.id;
        riepilogo = Conti.riepilogo(s, Formati.conteggi(Formati.carica(), s.formato));
        pagina = 0;
        // L'invio ne legge un'altra copia: questa non serve più.
        s = null;
        _invio.spedisci(true);
    }

    //! Cosa manca da mandare della simulazione conclusa, o null se è tutto partito.
    function statoConclusa() as String or Null {
        var s = _conclusa == null ? null : _archivio.simulazione(_conclusa as String);
        if (s == null) {
            return _archivio.presa() ? Testi.di(Rez.Strings.ContinuataTelefono) : null;
        }
        if (s.problema != null) {
            return Testi.problema(s.problema as String);
        }
        var attesa = s.inAttesa();
        return attesa > 0 ? Testi.di(Rez.Strings.DaInviare) + " " + attesa : Testi.di(Rez.Strings.FineDaInviare);
    }

    //! Uscendo parte anche la volée a metà.
    function esci() as Void {
        _invio.spedisci(true);
    }

    function adesso() as Number {
        return Time.now().value();
    }

    //! Per "Oggi N frecce".
    hidden function contaOggi(s as Simulazione, adesso as Number) as Void {
        Giornata.segna(_archivio, s.id, s.giorno, s.frecce.size(), Tempo.giorno(adesso));
    }

    //! Il valore parte da quello della freccia prima.
    hidden function riparti(s as Simulazione) as Void {
        if (s.frecce.size() > 0) {
            scelta = s.frecce[s.frecce.size() - 1];
        }
    }

    hidden function sposta(passo as Number) as Void {
        if (riepilogo != null) {
            var pagine = (riepilogo as Array<Conti.Parziale>).size();
            pagina = (pagina + passo + pagine) % pagine;
            return;
        }
        if (pausa != null) {
            chiudiPausa();
            return;
        }
        var s = simulazione();
        if (s != null) {
            scelta = (scelta + passo + s.valori.size()) % s.valori.size();
        }
    }
}
