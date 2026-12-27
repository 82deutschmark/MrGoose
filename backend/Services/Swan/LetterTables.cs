/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Letter tables for the scripts ICU cannot respell into, and the reader that lays a table over a word. Ported from
 *          Swan Singer's LetterTables.swift. Here: traditional Mongolian, Tibetan, N'Ko, Adlam and Tifinagh. No reader of
 *          these scripts has checked them. The other tables are in LetterTablesAlphabets, LetterTablesSyllables,
 *          LetterTablesRoughA and LetterTablesRoughB. The marks are LetterMarks.
 *          Sources of the five: Library of Congress tables (Mongolian vertical script, Tibetan, Moroccan Tamazight), the
 *          Unicode names and the Unicode Standard, chapter 19 (N'Ko).
 * SRP/DRY check: Pass - finding the words, and what must not be touched, is Respeller.
 */
using System.Globalization;
using System.Text;

namespace MrGoose.Backend.Services.Swan;

public static partial class LetterTables
{
    // ── reading a table ──

    /// "a x  b y" as pairs, in the order written. "-" stands for nothing at all.
    internal static List<(string Key, string Value)> Pairs(string written)
    {
        var parts = written.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length % 2 != 0) throw new InvalidOperationException("A letter table has a letter without its partner.");
        return parts.Chunk(2).Select(pair => (pair[0], pair[1] == "-" ? "" : pair[1])).ToList();
    }

    internal static Dictionary<string, string> Table(string written) => Pairs(written).ToDictionary(pair => pair.Key, pair => pair.Value);

    /// The first table with the second laid over it.
    internal static Dictionary<string, string> Over(Dictionary<string, string> table, Dictionary<string, string> top)
    {
        var both = new Dictionary<string, string>(table);
        foreach (var (key, value) in top) both[key] = value;
        return both;
    }

    /// Reads left to right, always taking the longest entry that fits (four letters at most). The rest stays as it is.
    public static string Replace(string word, IReadOnlyDictionary<string, string> table)
    {
        // A letter with marks on it counts as one letter, so a table's "c" never takes the c out of a marked one.
        var starts = StringInfo.ParseCombiningCharacters(word);
        int Start(int index) => index < starts.Length ? starts[index] : word.Length;
        var result = new StringBuilder(word.Length * 2);
        for (var at = 0; at < starts.Length;)
        {
            var taken = 0;
            for (var length = Math.Min(4, starts.Length - at); length > 0; length--)
                if (table.TryGetValue(word[Start(at)..Start(at + length)], out var value)) { result.Append(value); taken = length; break; }
            if (taken == 0) { result.Append(word, Start(at), Start(at + 1) - Start(at)); taken = 1; }
            at += taken;
        }
        return result.ToString();
    }

    /// Spells one word of small Latin letters. Null when the script has no table here.
    public static string? Spell(string word, string script) => script switch
    {
        "Mong" => Replace(word, Mongolian),
        "Adlm" => Replace(word, Adlam),
        "Tfng" => Replace(word, Tifinagh),
        "Nkoo" => JoinConsonants(Replace(word, Nko)),
        "Tibt" => Tibetan(word),
        _ => More.TryGetValue(script, out var table) ? Replace(word, table.Value) : null,
    };

    /// Script code to its table, each made when it is first asked for. Ukrainian and Belarusian are the rough Cyrillic
    /// table with their own letters laid over it.
    static readonly Dictionary<string, Lazy<Dictionary<string, string>>> More = new()
    {
        ["CyrlUk"] = new(() => Over(Table(CyrillicRough), Table(Ukrainian))),
        ["CyrlBe"] = new(() => Over(Table(CyrillicRough), Table(Belarusian))),
        ["Cyrl2"] = new(() => Table(CyrillicRough)),
        ["Grek2"] = new(() => Table(GreekRough)),
        ["Armn2"] = new(() => Table(ArmenianRough)),
        ["Geor2"] = new(() => Table(GeorgianRough)),
        ["Dsrt"] = new(() => Table(Deseret)),
        ["Shaw"] = new(() => Table(Shavian)),
        ["Xpeo"] = new(() => Table(OldPersian)),
        ["Deva2"] = new(DevanagariRough),
        ["Beng2"] = new(BengaliRough),
        ["Cher"] = new(Cherokee),
        ["Cans"] = new(CanadianSyllabics),
        ["Linb"] = new(LinearB),
        ["Arab2"] = new(() => Table(ArabicRough)),
        ["Hebr2"] = new(() => Table(HebrewRough)),
        ["Hang2"] = new(KoreanRough),
        ["Ethi2"] = new(EthiopicRough),
        ["Sinh"] = new(SinhalaRough),
        ["Mymr"] = new(BurmeseRough),
        ["Laoo"] = new(LaoRough),
        ["Khmr"] = new(KhmerRough),
    };

    // ── the five ──

    static readonly Dictionary<string, string> Mongolian = Table(
        "a \u1820 e \u1821 i \u1822 o \u1823 u \u1824 " +
        "n \u1828 ng \u1829 b \u182A p \u182B q \u182C g \u182D gh \u182D " +
        "m \u182E l \u182F s \u1830 sh \u1831 t \u1832 th \u1832 d \u1833 ch \u1834 " +
        "j \u1835 y \u1836 r \u1837 w \u1838 v \u1838 f \u1839 k \u183A " +
        "kh \u183B ts \u183C z \u183D h \u183E zh \u183F x \u183A\u1830");

    static readonly Dictionary<string, string> Adlam = Table(
        "a 𞤢 e 𞤫 i 𞤭 o 𞤮 u 𞤵 " +
        "d 𞤣 l 𞤤 m 𞤥 b 𞤦 s 𞤧 p 𞤨 r 𞤪 f 𞤬 w 𞤱 n 𞤲 k 𞤳 " +
        "y 𞤴 j 𞤶 ch 𞤷 h 𞤸 q 𞤹 g 𞤺 ny 𞤻 t 𞤼 th 𞤼 ng 𞤽 v 𞤾 " +
        "kh 𞤿 gb 𞥀 z 𞥁 kp 𞥂 sh 𞥃 x 𞤳𞤧");

    static readonly Dictionary<string, string> Tifinagh = Table(
        "a ⴰ e ⴻ i ⵉ o ⵧ u ⵓ " +
        "b ⴱ g ⴳ dj ⴵ d ⴷ f ⴼ k ⴽ h ⵀ kh ⵅ q ⵇ j ⵊ zh ⵊ " +
        "l ⵍ m ⵎ n ⵏ p ⵒ r ⵔ gh ⵖ s ⵙ sh ⵛ t ⵜ th ⵝ ch ⵞ " +
        "v ⵠ w ⵡ y ⵢ z ⵣ x ⴽⵙ");

    /// U+07ED, U+07EB and U+07F3 are the marks that turn a letter into a foreign sound.
    static readonly Dictionary<string, string> Nko = Table(
        "a \u07CA e \u07CB i \u07CC u \u07CE o \u07CF " +
        "b \u07D3 p \u07D4 t \u07D5 j \u07D6 ch \u07D7 d \u07D8 r \u07D9 " +
        "s \u07DB gb \u07DC f \u07DD k \u07DE l \u07DF m \u07E1 ny \u07E2 " +
        "n \u07E3 h \u07E4 w \u07E5 y \u07E6 g \u07DC\u07ED v \u07DD\u07ED " +
        "z \u07D6\u07ED zh \u07D7\u07ED sh \u07DB\u07ED kh \u07DE\u07ED " +
        "ng \u07E2\u07ED gh \u07DC\u07EB q \u07DE\u07EB th \u07DB\u07F3 " +
        "kp \u07DC\u07F3 x \u07DE\u07DB");

    /// N'Ko puts the letter dagbasinna between two consonants. Without it, a consonant with no vowel is read with the
    /// vowel of the next syllable.
    static string JoinConsonants(string word)
    {
        var result = new StringBuilder(word.Length * 2);
        var afterConsonant = false;
        foreach (var letter in word)
        {
            var consonant = letter is >= '\u07D3' and <= '\u07E7';
            if (consonant && afterConsonant) result.Append('\u07D1');
            // A mark belongs to the letter before it.
            if (letter is not (>= '\u07EB' and <= '\u07F3')) afterConsonant = consonant;
            result.Append(letter);
        }
        return result.ToString();
    }

    static readonly Dictionary<string, string> TibetanConsonants = Table(
        "k ཀ q ཀ kh ཁ g ག gh ག ng ང ch ཆ j ཇ ny ཉ t ཏ th ཐ d ད " +
        "n ན p པ b བ m མ ts ཙ tsh ཚ dz ཛ w ཝ zh ཞ z ཟ y ཡ r ར " +
        "l ལ sh ཤ s ས h ཧ f ཕ\u0F39 v བ\u0F39");

    static readonly Dictionary<string, string> TibetanVowels = Table("a - i \u0F72 u \u0F74 e \u0F7A o \u0F7C");

    /// A consonant already carries an "a", other vowels are signs on it, and a vowel with no consonant sits on ཨ. Every
    /// syllable inside a word is closed off with the tsheg dot. Consonants are never stacked.
    static string Tibetan(string word)
    {
        word = word.Replace("x", "ks");
        var result = new StringBuilder(word.Length * 2);
        for (var at = 0; at < word.Length;)
        {
            var first = Rune.TryGetRuneAt(word, at, out var rune) ? rune.ToString() : word[at].ToString();
            var isVowel = TibetanVowels.ContainsKey(first);
            var letter = isVowel ? "ཨ" : first;
            var hit = 0;
            for (var length = Math.Min(3, word.Length - at); length > 0 && hit == 0; length--)
                if (TibetanConsonants.TryGetValue(word.Substring(at, length), out var consonant)) (letter, hit) = (consonant, length);
            if (hit > 0) at += hit;
            else if (!isVowel) at += first.Length;
            if (at < word.Length && TibetanVowels.TryGetValue(word[at].ToString(), out var vowel))
            {
                if (result.Length > 0 && result[^1] != ' ') result.Append('་');
                letter += vowel;
                at++;
            }
            result.Append(letter);
        }
        return result.ToString();
    }
}
