import Toybox.Application;
import Toybox.Lang;

//! Quello che l'orologio ricorda tra un avvio e l'altro.
class Archivio {
    function initialize() {}

    function segreto() as String or Null {
        return Application.Storage.getValue("segreto") as String or Null;
    }

    function salvaSegreto(segreto as String) as Void {
        Application.Storage.setValue("segreto", segreto);
    }

    //! Il nome dell'atleta: c'è solo quando l'orologio è collegato.
    function nome() as String or Null {
        return Application.Storage.getValue("nome") as String or Null;
    }

    function salvaNome(nome as String) as Void {
        Application.Storage.setValue("nome", nome);
    }

    //! "Scollega": l'orologio dimentica il segreto. Nell'app l'orologio resta in elenco finché l'atleta non lo
    //! scollega anche lì, ma senza il segreto nessuno lo può più usare.
    function dimentica() as Void {
        Application.Storage.deleteValue("segreto");
        Application.Storage.deleteValue("nome");
    }
}
