import Toybox.Communications;
import Toybox.Lang;

//! Lettura delle risposte del server (codice HTTP o errore Garmin, più i dati).
module Risposte {
    enum Errore {
        ERRORE_TELEFONO = 1, // Garmin Connect non raggiungibile (Bluetooth)
        ERRORE_RETE = 2, // il telefono non arriva a internet
        ERRORE_OCCUPATO = 3, // troppi collegamenti in attesa sul server
        ERRORE_SERVER = 4, // qualunque altra risposta
    }

    //! Il codice di 6 caratteri di `orologio_nuovo`, o null se la risposta non va bene.
    function codice(stato as Number, dati as Dictionary or String or Null) as String or Null {
        if (stato != 200 || !(dati instanceof String)) {
            return null;
        }
        // Arriva come testo (vedi `Server.nuovo`): via virgolette, barre e spazi del JSON.
        var testo = "";
        var caratteri = (dati as String).toUpper().toCharArray();
        for (var i = 0; i < caratteri.size(); i++) {
            var c = caratteri[i].toString();
            if ("\"\\ \n\r\t".find(c) == null) {
                testo += c;
            }
        }
        return valido(testo) ? testo : null;
    }

    //! `{"collegato", "nome"}` dalla risposta di `orologio_stato`, o null se la risposta non va bene.
    function stato(stato as Number, dati as Dictionary or String or Null) as Dictionary<String, Boolean or String> or Null {
        if (stato != 200 || !(dati instanceof Dictionary)) {
            return null;
        }
        var collegato = (dati as Dictionary)["collegato"];
        if (!(collegato instanceof Boolean)) {
            return null;
        }
        var nome = (dati as Dictionary)["nome_atleta"];
        return {
            "collegato" => collegato as Boolean,
            "nome" => nome instanceof String ? nome as String : "",
        };
    }

    //! Che errore far vedere per un codice che non è 200.
    function errore(stato as Number) as Errore {
        if (stato == Communications.BLE_CONNECTION_UNAVAILABLE || stato == Communications.BLE_HOST_TIMEOUT
                || stato == Communications.BLE_SERVER_TIMEOUT || stato == Communications.BLE_NO_DATA
                || stato == Communications.BLE_QUEUE_FULL || stato == Communications.BLE_UNKNOWN_SEND_ERROR) {
            return ERRORE_TELEFONO;
        }
        if (stato < 0) {
            return ERRORE_RETE;
        }
        // 54000 "troppi collegamenti in attesa": PostgREST lo manda come 500 o 503.
        if (stato == 500 || stato == 503) {
            return ERRORE_OCCUPATO;
        }
        return ERRORE_SERVER;
    }

    //! 6 caratteri dell'alfabeto del server (niente 0, 1, I, O).
    function valido(testo as String) as Boolean {
        if (testo.length() != 6) {
            return false;
        }
        var ammessi = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
        var caratteri = testo.toCharArray();
        for (var i = 0; i < caratteri.size(); i++) {
            if (ammessi.find(caratteri[i].toString()) == null) {
                return false;
            }
        }
        return true;
    }
}
