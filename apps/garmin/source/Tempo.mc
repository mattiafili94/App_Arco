import Toybox.Lang;
import Toybox.Time;
import Toybox.Time.Gregorian;

//! Date come le vuole il server. `epoca` = secondi di `Time.now().value()` (l'ora dell'orologio).
(:background)
module Tempo {
    //! "2026-11-29T10:30:00Z" (ora di Greenwich).
    function iso(epoca as Number) as String {
        var d = Gregorian.utcInfo(new Time.Moment(epoca), Time.FORMAT_SHORT);
        return Lang.format("$1$-$2$-$3$T$4$:$5$:$6$Z", [
            d.year, due(d.month as Number), due(d.day), due(d.hour), due(d.min), due(d.sec),
        ]);
    }

    //! "2026-11-29": il giorno dove si trova l'atleta.
    (:background, :glance)
    function giorno(epoca as Number) as String {
        var d = Gregorian.info(new Time.Moment(epoca), Time.FORMAT_SHORT);
        return Lang.format("$1$-$2$-$3$", [d.year, due(d.month as Number), due(d.day)]);
    }

    (:background, :glance)
    function due(numero as Number) as String {
        return numero.format("%02d");
    }
}
