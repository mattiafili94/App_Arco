import Toybox.Graphics;
import Toybox.Lang;

//! Le schermate che riassumono: la volée appena finita, la fine della simulazione e quella rimasta a metà. Il
//! numero che conta sta nella finestrella dell'Instinct (o grande nel mezzo); i testi dicono sempre cos'è.
module Riepiloghi {
    //! "Continua la simulazione?", con quale e a che punto è, e come si risponde.
    function ripresa(dc as Graphics.Dc, s as Simulazione, tonda as Array<Number> or Null)
            as Array<Tabellone.Pezzo> {
        var pezzi = [] as Array<Tabellone.Pezzo>;
        var colonna = [] as Array<Tabellone.Pezzo>;
        var segnate = s.frecce.size() + "/" + s.frecceTotali();
        var sopra = dc.getHeight() * 6 / 100;
        if (tonda != null) {
            sopra = Tabellone.intestazione(dc, Testi.di(Rez.Strings.Frecce), segnate, tonda, pezzi, colonna);
            pezzi.add(Tabellone.inFinestrella(dc, "?", Graphics.FONT_LARGE, tonda));
        }
        colonna.add(new Tabellone.Pezzo(dc, Testi.di(Rez.Strings.ContinuaDomanda1), Graphics.FONT_TINY));
        colonna.add(new Tabellone.Pezzo(dc, Testi.di(Rez.Strings.ContinuaDomanda2), Graphics.FONT_TINY));
        colonna.add(new Tabellone.Pezzo(dc, s.nome, Graphics.FONT_XTINY));
        if (tonda == null) {
            colonna.add(new Tabellone.Pezzo(dc, Testi.di(Rez.Strings.Frecce) + " " + segnate, Graphics.FONT_XTINY));
        }
        var touch = Disegno.touch();
        colonna.add(new Tabellone.Pezzo(dc, Testi.di(touch ? Rez.Strings.ToccaSi : Rez.Strings.PremiSi),
            Graphics.FONT_XTINY));
        colonna.add(new Tabellone.Pezzo(dc, Testi.di(Rez.Strings.IndietroNo), Graphics.FONT_XTINY));
        Tabellone.incolonna(dc, colonna, sopra, pezzi);
        return pezzi;
    }

    //! "Volée 4/20" con i suoi punti, le frecce e il totale.
    function volee(dc as Graphics.Dc, s as Simulazione, v as Conti.Volee, tonda as Array<Number> or Null)
            as Array<Tabellone.Pezzo> {
        var pezzi = [] as Array<Tabellone.Pezzo>;
        var colonna = [] as Array<Tabellone.Pezzo>;
        var sopra = Tabellone.intestazione(dc, s.unita, v.volee + "/" + v.voleeInTutto, tonda, pezzi, colonna);
        if (s.prove.size() > 1) {
            colonna.add(new Tabellone.Pezzo(dc, Testi.di(Rez.Strings.Prova) + " " + v.prova + "/" + s.prove.size(),
                Graphics.FONT_XTINY));
        }
        var punti = Conti.somma(s, s.frecce.size() - v.frecce.size(), s.frecce.size()).toString();
        colonna.addAll(Tabellone.righeFrecce(dc, v.frecce, dc.getWidth() * 76 / 100));
        evidenza(dc, punti, tonda, pezzi, colonna);
        colonna.add(new Tabellone.Pezzo(dc, Testi.di(Rez.Strings.Tot) + " " + Conti.totale(s), Graphics.FONT_SMALL));
        Tabellone.incolonna(dc, colonna, sopra, pezzi);
        return pezzi;
    }

    //! Una pagina del riepilogo finale: il totale (pagina 0) o una prova, con i due conteggi. `stato` dice cosa
    //! manca da mandare (null = è partito tutto).
    function fine(dc as Graphics.Dc, riepilogo as Array<Conti.Parziale>, pagina as Number, stato as String or Null,
            tonda as Array<Number> or Null) as Array<Tabellone.Pezzo> {
        var p = riepilogo[pagina];
        var pezzi = [] as Array<Tabellone.Pezzo>;
        var colonna = [] as Array<Tabellone.Pezzo>;
        var nome = pagina == 0
            ? Testi.di(Rez.Strings.Totale)
            : Testi.di(Rez.Strings.Prova) + " " + pagina + "/" + (riepilogo.size() - 1);
        var sopra = Tabellone.intestazione(dc, nome, p.frecce + "/" + p.frecceInTutto, tonda, pezzi, colonna);
        evidenza(dc, p.totale.toString(), tonda, pezzi, colonna);
        colonna.addAll(righeConteggi(dc, p.conteggi, dc.getWidth() * 70 / 100));
        if (stato != null) {
            colonna.add(new Tabellone.Pezzo(dc, stato, Graphics.FONT_XTINY));
        }
        colonna.add(new Tabellone.Pezzo(dc, Testi.di(aiuto(riepilogo.size() > 1)), Graphics.FONT_XTINY));
        Tabellone.incolonna(dc, colonna, sopra, pezzi);
        return pezzi;
    }

    function aiuto(piuPagine as Boolean) as ResourceId {
        if (piuPagine) {
            return Disegno.touch() ? Rez.Strings.ScorriProve : Rez.Strings.SuGiuProve;
        }
        return Disegno.touch() ? Rez.Strings.ToccaUscire : Rez.Strings.PremiUscire;
    }

    //! "10+X: 12   X: 5" su una riga, o su due se non ci stanno.
    function righeConteggi(dc as Graphics.Dc, conteggi as Array<Array>, larga as Number) as Array<Tabellone.Pezzo> {
        var testi = [] as Array<String>;
        for (var i = 0; i < conteggi.size(); i++) {
            testi.add(Lang.format("$1$: $2$", [conteggi[i][0], conteggi[i][1]]));
        }
        var insieme = Tabellone.unite(testi, 0, testi.size());
        if (dc.getTextWidthInPixels(insieme, Graphics.FONT_SMALL) <= larga) {
            return [new Tabellone.Pezzo(dc, insieme, Graphics.FONT_SMALL)] as Array<Tabellone.Pezzo>;
        }
        var righe = [] as Array<Tabellone.Pezzo>;
        for (var i = 0; i < testi.size(); i++) {
            righe.add(new Tabellone.Pezzo(dc, testi[i], Graphics.FONT_TINY));
        }
        return righe;
    }

    function evidenza(dc as Graphics.Dc, numero as String, tonda as Array<Number> or Null,
            pezzi as Array<Tabellone.Pezzo>, colonna as Array<Tabellone.Pezzo>) as Void {
        if (tonda == null) {
            colonna.add(new Tabellone.Pezzo(dc, numero, Graphics.FONT_LARGE));
        } else {
            var font = Disegno.fontGrande(dc, numero, tonda[2] * 75 / 100);
            pezzi.add(Tabellone.inFinestrella(dc, numero, font, tonda));
        }
    }
}
