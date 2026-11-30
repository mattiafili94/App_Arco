import Toybox.Attention;
import Toybox.Lang;

//! La vibrazione breve di fine volée. Nei test se ne usa una finta. Non tutti gli orologi vibrano.
class Vibrazione {
    function initialize() {}

    function vibra() as Void {
        if (Attention has :vibrate) {
            Attention.vibrate([new Attention.VibeProfile(100, 400)]);
        }
    }
}
