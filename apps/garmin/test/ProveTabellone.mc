import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Test;

// La schermata del segnapunti sullo schermo di QUESTO orologio (i test si lanciano su più dispositivi).

(:test)
module Schermo {
    //! Un disegno fuori schermo grande come lo schermo. Gli orologi più vecchi non hanno
    //! `createBufferedBitmap`: niente controllo dei tipi qui.
    (:typecheck(false))
    function tela() as Graphics.Dc {
        var s = System.getDeviceSettings();
        var opzioni = { :width => s.screenWidth, :height => s.screenHeight };
        if (Graphics has :createBufferedBitmap) {
            return Graphics.createBufferedBitmap(opzioni).get().getDc();
        }
        return new Graphics.BufferedBitmap(opzioni).getDc();
    }

    //! Il caso più pieno: 6 frecce da due cifre, due prove e un avviso.
    function pieno() as Tabellone.Dati {
        var d = new Tabellone.Dati();
        d.unita = "Piazzola";
        d.posizione = "48/48";
        d.prova = "Prova 2/2";
        d.frecce = ["10", "10", "10", "10", "10", "10"] as Array<String>;
        d.scelta = "10";
        d.totale = "Tot 1440";
        d.stato = "Controlla data e ora";
        return d;
    }

    //! Ogni pezzo sta nello schermo (rotondo: dentro il cerchio), senza finire sopra gli altri.
    function controlla(logger as Logger, dc as Graphics.Dc, dati as Tabellone.Dati) as Void {
        var finestrella = Tabellone.finestrella();
        var pezzi = Tabellone.pezzi(dc, dati, finestrella);
        var larghezza = dc.getWidth();
        var altezza = dc.getHeight();
        var tondo = System.getDeviceSettings().screenShape == System.SCREEN_SHAPE_ROUND;
        for (var i = 0; i < pezzi.size(); i++) {
            var p = pezzi[i];
            logger.debug(p.testo + " x=" + p.x + " y=" + p.y + " " + p.larghezza + "x" + p.altezza);
            Test.assertMessage(p.x - p.larghezza / 2 >= 0 && p.x + p.larghezza / 2 <= larghezza,
                p.testo + ": esce di lato");
            Test.assertMessage(p.y >= 0 && p.y + p.altezza <= altezza, p.testo + ": esce sopra o sotto");
            if (tondo) {
                var raggio = larghezza / 2.0;
                var dy = p.y + p.altezza / 2.0 - raggio;
                var corda = 2 * Math.sqrt(raggio * raggio - dy * dy);
                Test.assertMessage(p.larghezza <= corda, p.testo + ": esce dal cerchio");
            }
            if (finestrella != null && !p.riquadro) {
                var fuori = p.x + p.larghezza / 2 <= finestrella[0] || p.y >= finestrella[1] + finestrella[3];
                Test.assertMessage(fuori, p.testo + ": finisce nella finestrella");
            }
            for (var j = 0; j < i; j++) {
                var q = pezzi[j];
                var diLato = (p.x - q.x).abs() >= (p.larghezza + q.larghezza) / 2;
                // I caratteri hanno spazio sopra e sotto: un quarto di sovrapposizione non si vede.
                var sopraSotto = p.y >= q.y + q.altezza * 3 / 4 || q.y >= p.y + p.altezza * 3 / 4;
                Test.assertMessage(diLato || sopraSotto, p.testo + " copre " + q.testo);
            }
        }
        Tabellone.disegna(dc, dati);
    }
}

(:test)
function segnapuntiPienoCiSta(logger as Logger) as Boolean {
    Schermo.controlla(logger, Schermo.tela(), Schermo.pieno());
    return true;
}

(:test)
function segnapuntiSempliceCiSta(logger as Logger) as Boolean {
    var d = new Tabellone.Dati();
    d.unita = "Volée";
    d.posizione = "4/20";
    d.frecce = ["10", "9", "-"] as Array<String>;
    d.scelta = "9";
    d.totale = "Tot 105";
    Schermo.controlla(logger, Schermo.tela(), d);
    d.scelta = null;
    d.stato = "Completa";
    Schermo.controlla(logger, Schermo.tela(), d);
    return true;
}

(:test)
function leAltreSchermateSiDisegnano(logger as Logger) as Boolean {
    var dc = Schermo.tela();
    var archivio = new ArchivioFinto("s", "Anna");
    var invio = new Invio(new ServerFinto(), archivio, null);
    archivio.nuovaCorrente(Finti.simulazione("25+18m", null, "trispot"));
    var segnapunti = new Segnapunti(archivio, invio);
    var vista = new VistaSegnapunti(segnapunti, archivio);
    vista.onUpdate(dc);
    for (var i = 0; i < 4; i++) {
        segnapunti.conferma(Finti.ADESSO);
    }
    var dati = vista.dati(segnapunti.simulazione() as Simulazione, segnapunti.scelta);
    Verifica.uguali(dati.unita, "Volée");
    Verifica.uguali(dati.posizione, "2/20");
    Verifica.uguali(dati.prova, "Prova 1/2");
    Verifica.uguali(dati.frecce.toString(), ["10", "-", "-"].toString());
    Verifica.uguali(dati.totale, "Tot 40");
    Test.assert(dati.stato == null);
    vista.onUpdate(dc);
    // Chiusa dal server: resta il messaggio.
    archivio.rimuovi(archivio.idCorrente() as String);
    vista.onUpdate(dc);
    return true;
}
