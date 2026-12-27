/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The marks: English that still reads as English, with the marks of Vietnamese, Polish, Turkish or Czech on it, or
 *          of many languages mixed. For the look only; none of it is that language, and no reader has checked it. Ported
 *          from Swan Singer's LetterTables.swift and its four LetterMarks files.
 * SRP/DRY check: Pass - needs no library. The tables are written as in LetterTables; what must not be touched is Respeller.
 */
using System.Globalization;
using System.Text;

namespace MrGoose.Backend.Services.Swan;

public static class LetterMarks
{
    /// The marks of one language, or null when the code is not one of the marks.
    public static Func<string, string>? For(string script) => script switch
    {
        "Viet" => text => Marks(text, Vietnamese),
        "LatnPl" => text => Marks(text, Polish),
        "LatnTr" => text => Marks(text, Turkish),
        "LatnCs" => text => Marks(text, Czech),
        "LatnMix" => MixedMarks,
        _ => null,
    };

    static bool IsCapital(Rune letter) => Rune.GetUnicodeCategory(letter) == UnicodeCategory.UppercaseLetter;

    /// Lays a table of marked letters over plain ones. A key of two letters wins over one. Every value has as many letters
    /// as its key, so each letter keeps its own capital.
    static string Marks(string text, Dictionary<string, string> table)
    {
        var letters = text.EnumerateRunes().ToArray();
        var result = new StringBuilder(text.Length * 2);
        for (var at = 0; at < letters.Length;)
        {
            var length = at + 1 < letters.Length && table.ContainsKey(Small(letters[at]) + Small(letters[at + 1])) ? 2 : 1;
            var plain = length == 2 ? Small(letters[at]) + Small(letters[at + 1]) : Small(letters[at]);
            if (table.TryGetValue(plain, out var marked))
            {
                var place = at;
                foreach (var mark in marked.EnumerateRunes()) result.Append(IsCapital(letters[place++]) ? Rune.ToUpperInvariant(mark) : mark);
            }
            else result.Append(letters[at]);
            at += length;
        }
        return result.ToString();
    }

    static string Small(Rune letter) => Rune.ToLowerInvariant(letter).ToString();

    /// Every letter takes one of its marked forms from any language, a different one each time it comes round. Which one
    /// depends only on how many times the letter has come up, so the same text always gives the same result.
    static string MixedMarks(string text)
    {
        var result = new StringBuilder(text.Length * 2);
        var seen = new Dictionary<string, int>();
        foreach (var letter in text.EnumerateRunes())
        {
            var plain = Small(letter);
            if (!Mixed.TryGetValue(plain, out var forms)) { result.Append(letter); continue; }
            var times = seen.GetValueOrDefault(plain);
            seen[plain] = times + 1;
            var form = forms[times % forms.Length];
            result.Append(IsCapital(letter) ? Rune.ToUpperInvariant(form) : form);
        }
        return result.ToString();
    }

    /// Two vowels in a row get other marks than one, for variety.
    static readonly Dictionary<string, string> Vietnamese = LetterTables.Table(
        "a ầ e ệ i ỉ o ợ u ữ y ỹ d đ " +
        "aa ắẫ ee ếể oo ốỡ ou ỗử ea ẹẩ ai ặĩ io ịờ");

    /// Only the nine letters Polish really has. z alone takes ż, and the pairs with z in them take ź.
    static readonly Dictionary<string, string> Polish = LetterTables.Table(
        "a ą c ć e ę l ł n ń o ó s ś z ż " +
        "zz źż za źą ze źę zo źó az ąź ez ęź oz óź nz ńź");

    /// The alphabet's own marks, and the circumflex vowels in pairs. Plain i becomes dotless ı, whose capital is plain I.
    static readonly Dictionary<string, string> Turkish = LetterTables.Table(
        "a â c ç g ğ i ı o ö s ş u ü " +
        "ii îı uu ûü ai âî io îö ou öû ui ûı is îş us ûş si şî ci çî gu ğû");

    /// The hook where Czech has one, and the acute on at least one letter of a pair.
    static readonly Dictionary<string, string> Czech = LetterTables.Table(
        "a á c č d ď e ě i í n ň o ó r ř s š t ť u ů y ý z ž " +
        "ee éě oo óo uu úů " +
        "ea éa ou oú ue úe er éř en éň es éš un úň ch čh sh šh th ťh ss sš tt tť ly lý");

    /// Each form is one character with an ordinary capital. The commonest come first. "q" has no usable marked form.
    static readonly Dictionary<string, Rune[]> Mixed = LetterTables.Pairs(
        "a áàâäãå b ḃḅḇ c çćčĉċ d ďđḋḍ e éèêëęě f ḟƒ g ğĝġģǧǵ h ĥħḥȟḧḫ i íìîïįī j ĵɉ " +
        "k ķǩḱḳḵ l łľĺļḷ m ḿṁṃ n ñńňņǹṅ o óòôöõő p ṕṗƥ r ŕřŗȑṙṛ s śšşșŝṣ t ťţțŧṫṭ u úùûüůű " +
        "v ṽṿ w ŵẁẃẅẇẉ x ẋẍ y ýÿŷỳỹȳ z źżžẑẓƶ").ToDictionary(pair => pair.Key, pair => pair.Value.EnumerateRunes().ToArray());
}
