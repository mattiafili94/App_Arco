import Toybox.Communications;
import Toybox.Lang;

(:background)
typedef Risposta as Method(stato as Number, dati as Dictionary or String or Null) as Void;

//! Le funzioni del database per l'orologio (supabase/migrations/20261129170000_orologio.sql).
//! Su un orologio vero le richieste passano dall'app Garmin Connect del telefono.
(:background)
class Server {
    function initialize() {}

    //! Chiede un codice nuovo per l'impronta. Il server risponde `"A7KM2P"` (una stringa JSON da sola):
    //! Connect IQ come JSON la rifiuta (-400), quindi si legge come testo, virgolette comprese.
    function nuovo(impronta as String, risposta as Risposta) as Void {
        chiama("orologio_nuovo", {
            "p_impronta" => impronta,
            "p_nome" => Configurazione.NOME_OROLOGIO,
            "p_piattaforma" => Configurazione.PIATTAFORMA,
        }, Communications.HTTP_RESPONSE_CONTENT_TYPE_TEXT_PLAIN, risposta);
    }

    //! Collegato o no, e il nome dell'atleta. Risposta: `{"collegato", "nome_atleta"}`.
    function stato(segreto as String, risposta as Risposta) as Void {
        chiama("orologio_stato", { "p_segreto" => segreto }, Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON,
            risposta);
    }

    //! Simulazioni e frecce segnate. Risposta: `{"accettate": [id], "rifiutate": [{"id", "motivo"}]}`.
    function invia(segreto as String, simulazioni as Array<Dictionary<String, Object> >,
            frecce as Array<Dictionary<String, Object> >, risposta as Risposta) as Void {
        chiama("orologio_invia", { "p_segreto" => segreto, "p_simulazioni" => simulazioni, "p_frecce" => frecce },
            Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON, risposta);
    }

    //! Le sessioni del contafrecce. Risposta come `invia`.
    function inviaSessioni(segreto as String, sessioni as Array<Dictionary<String, Object> >,
            risposta as Risposta) as Void {
        chiama("orologio_invia_sessioni", { "p_segreto" => segreto, "p_sessioni" => sessioni },
            Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON, risposta);
    }

    hidden function chiama(funzione as String, parametri as Dictionary<Object, Object>,
            tipo as Communications.HttpResponseContentType, risposta as Risposta) as Void {
        Communications.makeWebRequest(Configurazione.INDIRIZZO + funzione, parametri, {
            :method => Communications.HTTP_REQUEST_METHOD_POST,
            :headers => {
                "Content-Type" => Communications.REQUEST_CONTENT_TYPE_JSON,
                "apikey" => Configurazione.CHIAVE_PUBBLICA,
            },
            :responseType => tipo,
        }, risposta);
    }
}
