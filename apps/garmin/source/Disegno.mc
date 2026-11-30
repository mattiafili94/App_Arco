import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

//! Schermate che vanno bene su ogni orologio: rotondo, quadrato o Instinct (con la finestrella in alto a
//! destra), da 2 colori in su. Solo bianco su nero: si legge ovunque e sugli AMOLED consuma poco.
module Disegno {
    //! Una riga: testo e carattere. `grande` = sceglie il carattere più grande che ci sta in larghezza.
    class Riga {
        var testo as String;
        var font as Graphics.FontDefinition;
        var grande as Boolean;

        function initialize(testo as String, font as Graphics.FontDefinition, grande as Boolean) {
            self.testo = testo;
            self.font = font;
            self.grande = grande;
        }
    }

    //! Il riquadro dove il testo si vede tutto: [x, y, larghezza, altezza].
    function area(dc as Graphics.Dc) as Array<Number> {
        var larghezza = dc.getWidth();
        var altezza = dc.getHeight();
        var forma = System.getDeviceSettings().screenShape;
        // Sugli schermi rotondi un quadrato largo il 70% sta tutto dentro il cerchio.
        var margine = forma == System.SCREEN_SHAPE_RECTANGLE ? larghezza * 6 / 100 : larghezza * 15 / 100;
        var sopra = forma == System.SCREEN_SHAPE_RECTANGLE ? altezza * 6 / 100 : altezza * 15 / 100;
        if (WatchUi has :getSubscreen) {
            var finestrella = WatchUi.getSubscreen();
            if (finestrella != null && finestrella.y != null && finestrella.height != null) {
                var sotto = (finestrella.y as Number) + (finestrella.height as Number);
                if (sotto > sopra) {
                    sopra = sotto;
                    // Sotto la finestrella lo schermo è largo quasi tutto: serve spazio per i testi lunghi.
                    margine = larghezza * 8 / 100;
                }
            }
        }
        return [margine, sopra, larghezza - 2 * margine, altezza - sopra - margine];
    }

    //! Le righe già andate a capo, con i caratteri, dove cominciano (`y`) e dove finiscono (`fine`).
    class Pagina {
        var testi as Array<String> = [] as Array<String>;
        var fonts as Array<Graphics.FontDefinition> = [] as Array<Graphics.FontDefinition>;
        var y as Number = 0;
        var fine as Number = 0;
    }

    function impagina(dc as Graphics.Dc, righe as Array<Riga>) as Pagina {
        var pagina = new Pagina();
        var a = area(dc);
        var totale = 0;
        for (var i = 0; i < righe.size(); i++) {
            var font = righe[i].grande ? fontGrande(dc, righe[i].testo, a[2]) : righe[i].font;
            var testo = Graphics.fitTextToArea(righe[i].testo, font, a[2], a[3], true);
            if (testo == null) {
                testo = righe[i].testo;
            }
            pagina.testi.add(testo);
            pagina.fonts.add(font);
            totale += dc.getTextDimensions(testo, font)[1];
        }
        var y = a[1] + (a[3] - totale) / 2;
        if (y < a[1]) {
            y = a[1];
        }
        pagina.y = y;
        pagina.fine = y + totale;
        return pagina;
    }

    //! Righe centrate, una sotto l'altra, nel mezzo dell'area. Un testo lungo va a capo.
    function righe(dc as Graphics.Dc, righe as Array<Riga>) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var pagina = impagina(dc, righe);
        var a = area(dc);
        var centro = a[0] + a[2] / 2;
        var y = pagina.y;
        for (var i = 0; i < pagina.testi.size(); i++) {
            dc.drawText(centro, y, pagina.fonts[i], pagina.testi[i], Graphics.TEXT_JUSTIFY_CENTER);
            y += dc.getTextDimensions(pagina.testi[i], pagina.fonts[i])[1];
        }
    }

    //! Il carattere più grande in cui `testo` sta su una riga larga `larghezza`.
    function fontGrande(dc as Graphics.Dc, testo as String, larghezza as Number) as Graphics.FontDefinition {
        var scelte = [Graphics.FONT_LARGE, Graphics.FONT_MEDIUM, Graphics.FONT_SMALL] as Array<Graphics.FontDefinition>;
        for (var i = 0; i < scelte.size(); i++) {
            if (dc.getTextWidthInPixels(testo, scelte[i]) <= larghezza) {
                return scelte[i];
            }
        }
        return Graphics.FONT_TINY;
    }

    //! "Premi" sugli orologi con i tasti, "Tocca" su quelli touch (che di solito hanno anche i tasti).
    function touch() as Boolean {
        return System.getDeviceSettings().isTouchScreen;
    }
}
