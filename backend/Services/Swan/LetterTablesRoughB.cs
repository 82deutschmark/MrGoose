/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Rough tables that spell English by sound in Burmese, Khmer, Lao and Sinhala letters, which ICU has no spelling
 *          for. Written from memory, without tone marks, and checked by no reader. Ported from Swan Singer's
 *          LetterTableBurmese, -Khmer, -Lao and -Sinhala.
 * SRP/DRY check: Pass - data and one loop shared by the four; the reader is LetterTables.Replace, which never looks past four letters.
 */
namespace MrGoose.Backend.Services.Swan;

public static partial class LetterTables
{
    /// Adds each consonant alone, with `alone` behind it, and each consonant with each vowel sign. Where two ways of reading
    /// meet in one entry, such as "q" and "u" beside "qu", the later line wins.
    static void AddSyllables(Dictionary<string, string> table, List<(string Key, string Value)> consonants, List<(string Key, string Value)> signs, string alone)
    {
        foreach (var (english, letter) in consonants)
        {
            table[english] = letter + alone;
            foreach (var (vowel, sign) in signs)
                if (english.Length + vowel.Length <= 4) table[english + vowel] = letter + sign;
        }
    }

    static Dictionary<string, string> OnCarrier(List<(string Key, string Value)> signs, string carrier) =>
        signs.ToDictionary(sign => sign.Key, sign => carrier + sign.Value);

    /// f and v borrow ph and b; sh, ch and j are a letter and a medial sign, as in loan words.
    static Dictionary<string, string> BurmeseRough()
    {
        const string asat = "\u103A", carrier = "\u1021";   // the sign that silences a consonant's "a", and the letter a lone vowel sits on
        var signs = Pairs(
            "a - aa \u102C i \u102D ee \u102E ea \u102E " +
            "u \u102F oo \u1030 e \u1031 ay \u1031 " +
            "ai \u1032 o \u1031\u102C aw \u1031\u102C " +
            "au \u1031\u102C ou \u102D\u102F oa \u102D\u102F");
        var table = OnCarrier(signs, carrier);
        AddSyllables(table, Pairs(
            "k \u1000 kh \u1001 g \u1002 gh \u1003 " +
            "ng \u1004 s \u1005 z \u1007 ny \u100A " +
            "t \u1010 d \u1012 dh \u1013 n \u1014 " +
            "p \u1015 ph \u1016 f \u1016 b \u1017 " +
            "bh \u1018 v \u1017 m \u1019 y \u101A " +
            "r \u101B l \u101C w \u101D th \u101E " +
            "h \u101F c \u1000 q \u1000 " +
            "sh \u101B\u103E ch \u1001\u103B j \u1002\u103B " +
            "qu \u1000\u103D kw \u1000\u103D"), signs, asat);
        table["ck"] = "\u1000" + asat;
        table["x"] = "\u1000" + asat + "\u1005" + asat;   // two closed sounds, k then s
        table["tion"] = "\u101B\u103E\u1004" + asat;
        table["ing"] = carrier + "\u102D\u1004" + asat;
        return table;
    }

    /// A consonant alone is the bare letter. Nothing is stacked, so clusters come out as letters in a row.
    static Dictionary<string, string> KhmerRough()
    {
        var signs = Pairs(
            "a - aa \u17B6 ah \u17B6 ar \u17B6 " +
            "e \u17C1 ee \u17B8 ea \u17B8 ie \u17B8 " +
            "i \u17B7 ai \u17C3 ay \u17C1 " +
            "o \u17C4 oa \u17C4 ow \u17C5 au \u17C5 " +
            "u \u17BB oo \u17BC ou \u17BC ue \u17BC");
        var table = OnCarrier(signs, "\u17A2");
        AddSyllables(table, Pairs(
            "b ប c ក d ដ f ផ g គ h ហ j ជ " +
            "k ក l ល m ម n ន p ប\u17C9 q ក r រ " +
            "s ស t ត v វ w វ x កស y យ z ស " +
            "sh ស ch ឆ th ថ ph ផ kh ខ ng ង " +
            "ck ក qu កវ ny ញ wh វ gh គ zh ជ"), signs, "");
        table["tion"] = "ស\u17B7ន";
        table["ing"] = "\u17A2\u17B7ង";
        return table;
    }

    /// Only signs written after, above or below the consonant are used, so nothing is put in front. "e" and "o" borrow the
    /// nearest such signs.
    static Dictionary<string, string> LaoRough()
    {
        var signs = Pairs(
            "a \u0EB0 aa \u0EB2 ah \u0EB2 ar \u0EB2 " +
            "i \u0EB4 ee \u0EB5 ea \u0EB5 ie \u0EB5 ii \u0EB5 " +
            "u \u0EB8 oo \u0EB9 ou \u0EB9 ue \u0EB9 uu \u0EB9 " +
            "e \u0EB6 er \u0EB7 ur \u0EB7 ir \u0EB7 " +
            "o \u0EBB or \u0ECD aw \u0ECD au \u0ECD");
        var consonants = Pairs(
            "b \u0E9A c \u0E81 d \u0E94 f \u0E9F " +
            "g \u0E81 h \u0EAE j \u0E88 k \u0E81 " +
            "l \u0EA5 m \u0EA1 n \u0E99 p \u0E9B " +
            "q \u0E81 r \u0EA3 s \u0EAA t \u0E95 " +
            "v \u0EA7 w \u0EA7 x \u0E81\u0EAA y \u0EA2 " +
            "z \u0E8A " +
            "sh \u0E8A ch \u0E88 th \u0E97 ph \u0E9F " +
            "kh \u0E84 ng \u0E87 ck \u0E81 qu \u0E84\u0EA7 " +
            "ny \u0E8D wh \u0EA7 gh \u0E81 ts \u0E8A " +
            "ll \u0EA5 ss \u0EAA tt \u0E95 nn \u0E99");
        var table = OnCarrier(signs, "\u0EAD");
        AddSyllables(table, consonants, signs, "");
        table["qu"] = "\u0E81\u0EB8";   // Swan Singer adds the syllables last, so "qu" alone is read as "q" and "u"
        return table;
    }

    /// t and d use the retroflex letters, as usual for loan words. x and qu are clusters joined by the hal kirima, U+0DCA.
    static Dictionary<string, string> SinhalaRough()
    {
        var table = Table("a අ aa ආ ae ඇ i ඉ ee ඊ ea ඊ ie ඊ u උ oo ඌ e එ o ඔ ai ඓ ay ඒ au ඖ ou ඖ oa ඕ");
        var signs = Pairs(
            "a - aa \u0DCF ae \u0DD0 i \u0DD2 ee \u0DD3 ea \u0DD3 ie \u0DD3 " +
            "u \u0DD4 oo \u0DD6 e \u0DD9 o \u0DDC " +
            "ai \u0DDB ay \u0DDA au \u0DDE ou \u0DDE oa \u0DDD");
        AddSyllables(table, Pairs(
            "k ක c ක q ක ck ක kh ඛ g ග " +
            "ng ඞ ch ච tch ච j ජ t ට d ඩ " +
            "th ත dh ද n න p ප b බ m ම " +
            "y ය r ර l ල v ව w ව wh ව " +
            "s ස z ස sh ශ h හ f ෆ ph ෆ " +
            "x ක\u0DCAස qu ක\u0DCAව"), signs, "\u0DCA");
        table["ng"] = "ං";   // rare before a vowel in English, so the plain group is the nasal sign
        return table;
    }
}
