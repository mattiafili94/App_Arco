import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Time;
import Toybox.WatchUi;

//! Il riquadro rapido (glance): "Oggi 84 frecce". Scegliendolo si apre l'app, da cui il menu porta a Contafrecce e
//! Nuova simulazione. Gira da solo, con poca memoria: legge solo il conto del giorno.
(:glance)
class Riquadro extends WatchUi.GlanceView {
    function initialize() {
        GlanceView.initialize();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var oggi = Giornata.somma(Application.Storage.getValue("oggi") as Array or Null,
            Tempo.giorno(Time.now().value()));
        var titolo = WatchUi.loadResource(Rez.Strings.NomeApp) as String;
        var testo = Lang.format(WatchUi.loadResource(Rez.Strings.OggiFrecce) as String, [oggi]);
        var mezzo = dc.getHeight() / 2;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(0, mezzo - dc.getFontHeight(Graphics.FONT_XTINY), Graphics.FONT_XTINY, titolo,
            Graphics.TEXT_JUSTIFY_LEFT);
        dc.drawText(0, mezzo, Graphics.FONT_TINY, testo, Graphics.TEXT_JUSTIFY_LEFT);
    }
}
