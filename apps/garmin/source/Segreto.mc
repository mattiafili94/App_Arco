import Toybox.Cryptography;
import Toybox.Lang;
import Toybox.StringUtil;

//! Il segreto dell'orologio e la sua impronta.
//! Il server tiene solo l'impronta: sha256 dei byte UTF-8 del segreto, in esadecimale minuscolo.
module Segreto {
    //! Un segreto nuovo: 32 byte casuali scritti in esadecimale (64 caratteri).
    function nuovo() as String {
        return esadecimale(Cryptography.randomBytes(32));
    }

    function impronta(segreto as String) as String {
        var byte = StringUtil.convertEncodedString(segreto, {
            :fromRepresentation => StringUtil.REPRESENTATION_STRING_PLAIN_TEXT,
            :toRepresentation => StringUtil.REPRESENTATION_BYTE_ARRAY,
            :encoding => StringUtil.CHAR_ENCODING_UTF8,
        }) as ByteArray;
        var hash = new Cryptography.Hash({ :algorithm => Cryptography.HASH_SHA256 });
        hash.update(byte);
        return esadecimale(hash.digest());
    }

    function esadecimale(byte as ByteArray) as String {
        var testo = StringUtil.convertEncodedString(byte, {
            :fromRepresentation => StringUtil.REPRESENTATION_BYTE_ARRAY,
            :toRepresentation => StringUtil.REPRESENTATION_STRING_HEX,
        }) as String;
        return testo.toLower();
    }
}
