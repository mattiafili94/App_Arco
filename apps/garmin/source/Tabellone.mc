import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! La schermata del segnapunti. Prima si calcolano i pezzi (testo e posizione), poi si disegnano: così i test
//! controllano su ogni orologio che stiano nello schermo senza coprirsi.
//! Con la finestrella (Instinct) il valore scelto sta lì dentro e "Volée 4/20" alla sua sinistra.
module Tabellone {
    class Dati {
        var unita as String = "";
        //! "4/20"
        var posizione as String = "";
        //! "Prova 1/2", solo con due prove.
        var prova as String or Null;
        //! Le frecce della volée, con "-" per quelle che mancano.
        var frecce as Array<String> = [] as Array<String>;
        //! Il valore che si sta per segnare; null a simulazione completa.
        var scelta as String or Null;
        var totale as String = "";
        var stato as String or Null;

        function initialize() {}
    }

    class Pezzo {
        var testo as String;
        var font as Graphics.FontDefinition;
        //! Il rettangolo: `x` è il centro, `y` il bordo alto.
        var x as Number;
        var y as Number;
        var larghezza as Number;
        var altezza as Number;
        //! La scelta: testo nero in un riquadro bianco (si riconosce anche senza colori).
        var riquadro as Boolean = false;
        //! Sta apposta dentro la finestrella.
        var nellaFinestrella as Boolean = false;

        function initialize(dc as Graphics.Dc, testo as String, font as Graphics.FontDefinition) {
            self.testo = testo;
            self.font = font;
            x = 0;
            y = 0;
            larghezza = dc.getTextWidthInPixels(testo, font);
            altezza = dc.getFontHeight(font);
        }
    }

    //! [x, y, larghezza, altezza] della finestrella dell'Instinct, o null.
    function finestrella() as Array<Number> or Null {
        if (WatchUi has :getSubscreen) {
            var f = WatchUi.getSubscreen();
            if (f != null && f.x != null && f.y != null && f.width != null && f.height != null) {
                return [f.x as Number, f.y as Number, f.width as Number, f.height as Number];
            }
        }
        return null;
    }

    function pezzi(dc as Graphics.Dc, dati as Dati, tonda as Array<Number> or Null) as Array<Pezzo> {
        var larghezza = dc.getWidth();
        var pezzi = [] as Array<Pezzo>;
        var colonna = [] as Array<Pezzo>;
        var sopra = intestazione(dc, dati.unita, dati.posizione, tonda, pezzi, colonna);

        // Il valore nella finestrella.
        if (tonda != null && dati.scelta != null) {
            var scelta = inFinestrella(dc, dati.scelta as String, Graphics.FONT_LARGE, tonda);
            scelta.riquadro = true;
            pezzi.add(scelta);
        }

        if (dati.prova != null) {
            colonna.add(new Pezzo(dc, dati.prova as String, Graphics.FONT_XTINY));
        }
        var righe = righeFrecce(dc, dati.frecce, larghezza * 76 / 100);
        colonna.addAll(righe);
        if (tonda == null && dati.scelta != null) {
            var scelta = new Pezzo(dc, dati.scelta as String, Graphics.FONT_LARGE);
            scelta.riquadro = true;
            colonna.add(scelta);
        }
        colonna.add(new Pezzo(dc, dati.totale, Graphics.FONT_TINY));
        if (dati.stato != null) {
            colonna.add(new Pezzo(dc, dati.stato as String, Graphics.FONT_XTINY));
        }

        incolonna(dc, colonna, sopra, pezzi);
        return pezzi;
    }

    //! In cima: nome e punto ("Volée", "4/20"). Con la finestrella stanno alla sua sinistra, uno sotto l'altro;
    //! senza, fanno la prima riga della colonna. Torna da dove comincia lo spazio per la colonna.
    function intestazione(dc as Graphics.Dc, nome as String, punto as String, tonda as Array<Number> or Null,
            pezzi as Array<Pezzo>, colonna as Array<Pezzo>) as Number {
        if (tonda == null) {
            colonna.add(new Pezzo(dc, nome + " " + punto, Graphics.FONT_XTINY));
            return dc.getHeight() * 6 / 100;
        }
        var primo = new Pezzo(dc, nome, Graphics.FONT_XTINY);
        var secondo = new Pezzo(dc, punto, Graphics.FONT_SMALL);
        primo.x = tonda[0] * 55 / 100;
        secondo.x = primo.x;
        primo.y = (tonda[1] + tonda[3] - primo.altezza - secondo.altezza) / 2 + 4;
        secondo.y = primo.y + primo.altezza;
        pezzi.add(primo);
        pezzi.add(secondo);
        return tonda[1] + tonda[3];
    }

    //! Un testo nel mezzo della finestrella.
    function inFinestrella(dc as Graphics.Dc, testo as String, font as Graphics.FontDefinition,
            tonda as Array<Number>) as Pezzo {
        var p = new Pezzo(dc, testo, font);
        p.x = tonda[0] + tonda[2] / 2;
        p.y = tonda[1] + (tonda[3] - p.altezza) / 2;
        p.nellaFinestrella = true;
        return p;
    }

    //! Una sotto l'altra, nel mezzo dello spazio che resta. Se sono strette si avvicinano un po': l'altezza di un
    //! carattere comprende lo spazio sopra e sotto le lettere.
    function incolonna(dc as Graphics.Dc, colonna as Array<Pezzo>, sopra as Number, pezzi as Array<Pezzo>) as Void {
        var altezza = dc.getHeight();
        var spazio = altezza - sopra - altezza * 4 / 100;
        var somma = 0;
        for (var i = 0; i < colonna.size(); i++) {
            somma += colonna[i].altezza;
        }
        var stretta = 0;
        if (somma > spazio && colonna.size() > 1) {
            stretta = (somma - spazio + colonna.size() - 2) / (colonna.size() - 1);
        }
        var y = sopra + (somma > spazio ? 0 : (spazio - somma) / 2);
        for (var i = 0; i < colonna.size(); i++) {
            var p = colonna[i];
            p.x = dc.getWidth() / 2;
            p.y = y;
            y += p.altezza - stretta;
            pezzi.add(p);
        }
    }

    function disegna(dc as Graphics.Dc, dati as Dati) as Void {
        disegnaPezzi(dc, pezzi(dc, dati, finestrella()));
    }

    function disegnaPezzi(dc as Graphics.Dc, tutti as Array<Pezzo>) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        for (var i = 0; i < tutti.size(); i++) {
            var p = tutti[i];
            if (p.riquadro) {
                var largo = p.larghezza + p.altezza / 2;
                if (largo < p.altezza * 5 / 4) {
                    largo = p.altezza * 5 / 4;
                }
                dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_WHITE);
                dc.fillRoundedRectangle(p.x - largo / 2, p.y, largo, p.altezza, 6);
                dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
            } else {
                dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            }
            dc.drawText(p.x, p.y, p.font, p.testo, Graphics.TEXT_JUSTIFY_CENTER);
        }
    }

    //! Le frecce su una riga, o su due se non ci stanno (6 frecce sugli schermi piccoli).
    function righeFrecce(dc as Graphics.Dc, frecce as Array<String>, larga as Number) as Array<Pezzo> {
        var tutte = unite(frecce, 0, frecce.size());
        var font = Graphics.FONT_SMALL;
        if (dc.getTextWidthInPixels(tutte, font) > larga) {
            font = Graphics.FONT_XTINY;
        }
        if (dc.getTextWidthInPixels(tutte, font) <= larga || frecce.size() < 4) {
            return [new Pezzo(dc, tutte, font)] as Array<Pezzo>;
        }
        var meta = frecce.size() / 2;
        return [
            new Pezzo(dc, unite(frecce, 0, meta), Graphics.FONT_XTINY),
            new Pezzo(dc, unite(frecce, meta, frecce.size()), Graphics.FONT_XTINY),
        ] as Array<Pezzo>;
    }

    function unite(frecce as Array<String>, da as Number, a as Number) as String {
        var testo = "";
        for (var i = da; i < a; i++) {
            testo += (i > da ? "  " : "") + frecce[i];
        }
        return testo;
    }
}
