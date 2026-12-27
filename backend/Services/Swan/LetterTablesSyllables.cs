/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Letter tables that list every consonant with every vowel, so "ki" is one sign: Devanagari and Bengali beside
 *          ICU's own spelling, and Cherokee, Canadian syllabics and Linear B, which ICU does not have. Rough on purpose
 *          and checked by no reader. Ported from Swan Singer's LetterTablesMore.swift.
 * SRP/DRY check: Pass - data and the loops that build it; the reader is LetterTables.Replace, which takes the longest entry.
 */
namespace MrGoose.Backend.Services.Swan;

public static partial class LetterTables
{
    static string Sign(int number) => char.ConvertFromUtf32(number);
    static readonly string[] Vowels = ["a", "e", "i", "o", "u"];

    /// Vowels alone, consonants alone with the stroke that silences their built-in "a", and each consonant with each vowel.
    static Dictionary<string, string> Joined(string vowelsAlone, string vowelMarks, string consonants, string noVowel)
    {
        var letters = Table(vowelsAlone);
        var marks = Pairs(vowelMarks);
        foreach (var (english, consonant) in Pairs(consonants))
        {
            letters[english] = consonant + noVowel;
            foreach (var (vowel, mark) in marks) letters[english + vowel] = consonant + mark;
        }
        return letters;
    }

    static Dictionary<string, string> DevanagariRough() => Joined(
        "a अ i इ u उ e ए o ओ aa आ ee ई oo ऊ ai ऐ au औ",
        "a - i \u093F u \u0941 e \u0947 o \u094B aa \u093E ee \u0940 oo \u0942 ai \u0948 au \u094C",
        "b ब c क d द f फ g ग h ह j ज k क l ल m म " +
        "n न p प q क r र s स t त v व w व x क\u094Dस y य z ज " +
        "sh श ch च th थ kh ख gh घ bh भ dh ध ph फ",
        "\u094D");

    static Dictionary<string, string> BengaliRough() => Joined(
        "a আ aa আ i ই ee ঈ u উ oo ঊ e এ ai ঐ o ও au ঔ",
        "a \u09BE aa \u09BE i \u09BF ee \u09C0 u \u09C1 oo \u09C2 e \u09C7 ai \u09C8 o \u09CB au \u09CC",
        "b ব c ক d দ f ফ g গ h হ j জ k ক l ল m ম " +
        "n ন p প q ক r র s স t ত v ভ w ও\u09DF x ক\u09CDস y \u09DF z জ " +
        "sh শ ch চ th থ kh খ gh ঘ bh ভ dh ধ ph ফ",
        "\u09CD");

    static Dictionary<string, string> Cherokee()
    {
        // One row for each sound, in the order a, e, i, o, u. The rows are not evenly spaced in the Unicode block.
        int[] ga = [0x13A6, 0x13A8, 0x13A9, 0x13AA, 0x13AB];
        int[] ka = [0x13A7, 0x13A8, 0x13A9, 0x13AA, 0x13AB];   // only "ka" has its own sign
        int[] ha = [0x13AD, 0x13AE, 0x13AF, 0x13B0, 0x13B1];
        int[] la = [0x13B3, 0x13B4, 0x13B5, 0x13B6, 0x13B7];
        int[] ma = [0x13B9, 0x13BA, 0x13BB, 0x13BC, 0x13BD];
        int[] na = [0x13BE, 0x13C1, 0x13C2, 0x13C3, 0x13C4];
        int[] qua = [0x13C6, 0x13C7, 0x13C8, 0x13C9, 0x13CA];
        int[] sa = [0x13CC, 0x13CE, 0x13CF, 0x13D0, 0x13D1];
        int[] da = [0x13D3, 0x13D5, 0x13D7, 0x13D9, 0x13DA];
        int[] ta = [0x13D4, 0x13D6, 0x13D8, 0x13D9, 0x13DA];   // "to" and "tu" share the d signs
        int[] tla = [0x13DD, 0x13DE, 0x13DF, 0x13E0, 0x13E1];
        int[] tsa = [0x13E3, 0x13E4, 0x13E5, 0x13E6, 0x13E7];
        int[] wa = [0x13E9, 0x13EA, 0x13EB, 0x13EC, 0x13ED];
        int[] ya = [0x13EF, 0x13F0, 0x13F1, 0x13F2, 0x13F3];
        string bareS = Sign(0x13CD), i = Sign(0x13A2), u = Sign(0x13A4);

        // Single letters first, so that a group never overwrites "q" and "u". The third is what the consonant becomes with
        // no vowel after it; null means the row's "a" sign.
        (string English, int[] Row, string? Alone)[] rows =
        [
            ("b", qua, null), ("c", ka, null), ("d", da, null), ("f", ha, null), ("g", ga, null), ("h", ha, null),
            ("j", tsa, null), ("k", ka, null), ("l", la, null), ("m", ma, null), ("n", na, null), ("p", qua, null),
            ("q", qua, null), ("r", la, null), ("s", sa, bareS), ("t", ta, null), ("v", wa, null),
            // A "w" or "y" with no vowel after it is a vowel itself in English: "low", "happy".
            ("w", wa, u), ("y", ya, i), ("z", sa, bareS),
            ("qu", qua, null), ("ch", tsa, null), ("ts", tsa, null), ("sh", sa, bareS), ("th", ta, null),
            ("ph", ha, null), ("ck", ka, null), ("tl", tla, null), ("dl", tla, null),
        ];

        var letters = new Dictionary<string, string>();
        for (var place = 0; place < Vowels.Length; place++) letters[Vowels[place]] = Sign(0x13A0 + place);
        foreach (var (english, row, alone) in rows)
        {
            for (var place = 0; place < Vowels.Length; place++)
            {
                letters[english + Vowels[place]] = Sign(row[place]);
                // A doubled English letter is one sound: "llo" is the same sign as "lo".
                if (english.Length == 1) letters[english + english + Vowels[place]] = Sign(row[place]);
            }
            letters.TryAdd(english, alone ?? Sign(row[0]));   // "qu" is already there as "q" and "u"
        }
        // "x" is two sounds, k then s.
        letters["x"] = Sign(ka[0]) + bareS;
        for (var place = 0; place < Vowels.Length; place++) letters["x" + Vowels[place]] = Sign(ka[0]) + Sign(sa[place]);
        return letters;
    }

    static Dictionary<string, string> CanadianSyllabics()
    {
        // Five signs each: with e, i, o, a, and last the small raised sign for no vowel. "w" is the western Cree set.
        var rows = Table(
            "p ᐯᐱᐳᐸᑉ t ᑌᑎᑐᑕᑦ k ᑫᑭᑯᑲᒃ ch ᒉᒋᒍᒐᒡ " +
            "m ᒣᒥᒧᒪᒻ n ᓀᓂᓄᓇᓐ l ᓓᓕᓗᓚᓪ s ᓭᓯᓱᓴᔅ " +
            "sh ᔐᔑᔓᔕᔥ y ᔦᔨᔪᔭᔾ r ᕃᕆᕈᕋᕐ f ᕓᕕᕗᕙᕝ " +
            "th ᕞᕠᕤᕦᕪ w ᐍᐏᐓᐘᐤ");
        // English sounds the script has no row for, and the row each one borrows.
        var borrowed = Pairs("b p d t g k c k q k j ch ts ch z s v f ph f");
        const string vowelSigns = "ᐁᐃᐅᐊ";
        (string English, int Place)[] vowels = [("e", 0), ("i", 1), ("o", 2), ("a", 3), ("u", 2)];
        const string breath = "ᐦ";   // "h" has no syllables: it is a small raised mark before a plain vowel sign

        var letters = new Dictionary<string, string> { ["h"] = breath };
        foreach (var (english, place) in vowels)
        {
            letters[english] = vowelSigns[place].ToString();
            letters["h" + english] = breath + vowelSigns[place];
        }
        foreach (var (english, row) in rows.Select(row => (row.Key, row.Value)).Concat(borrowed.Select(one => (one.Key, rows[one.Value]))))
        {
            letters[english] = row[4].ToString();
            foreach (var (vowel, place) in vowels) letters[english + vowel] = row[place].ToString();
        }
        // "x" is a final k, then whatever the s row gives.
        letters["x"] = $"{rows["k"][4]}{rows["s"][4]}";
        foreach (var (vowel, place) in vowels) letters["x" + vowel] = $"{rows["k"][4]}{rows["s"][place]}";
        return letters;
    }

    static Dictionary<string, string> LinearB()
    {
        // In the order a, e, i, o, u. The chart has gaps, so a missing sign borrows its neighbour in the same row.
        var rows = new Dictionary<string, int[]>
        {
            [""] = [0x10000, 0x10001, 0x10002, 0x10003, 0x10004],
            ["d"] = [0x10005, 0x10006, 0x10007, 0x10008, 0x10009],
            ["j"] = [0x1000A, 0x1000B, 0x1000B, 0x1000D, 0x1000E],
            ["k"] = [0x1000F, 0x10010, 0x10011, 0x10012, 0x10013],
            ["m"] = [0x10014, 0x10015, 0x10016, 0x10017, 0x10018],
            ["n"] = [0x10019, 0x1001A, 0x1001B, 0x1001C, 0x1001D],
            ["p"] = [0x1001E, 0x1001F, 0x10020, 0x10021, 0x10022],
            ["q"] = [0x10023, 0x10024, 0x10025, 0x10026, 0x10026],
            ["r"] = [0x10028, 0x10029, 0x1002A, 0x1002B, 0x1002C],
            ["s"] = [0x1002D, 0x1002E, 0x1002F, 0x10030, 0x10031],
            ["t"] = [0x10032, 0x10033, 0x10034, 0x10035, 0x10036],
            ["w"] = [0x10037, 0x10038, 0x10039, 0x1003A, 0x1003A],
            ["z"] = [0x1003C, 0x1003D, 0x1003D, 0x1003F, 0x1003F],
        };
        // To the row that sounds nearest. The script's own "j" row is the English "y" sound. "qu" comes after "q", so that
        // "qu" on its own is the sign with "a".
        var english = Pairs(
            "b p c k d d f p g k h k j z k k l r m m " +
            "n n p p q q r r s s t t v w w w y j z z " +
            "sh s ch k th t ph p kh k gh k ck k ts z qu q");

        var signs = new Dictionary<string, string>();
        for (var place = 0; place < Vowels.Length; place++) signs[Vowels[place]] = Sign(rows[""][place]);
        foreach (var (letters, name) in english)
        {
            // The script has no bare consonants, so one with nothing after it takes the "a" sign.
            signs[letters] = Sign(rows[name][0]);
            for (var place = 0; place < Vowels.Length; place++) signs[letters + Vowels[place]] = Sign(rows[name][place]);
        }
        signs["x"] = Sign(rows["k"][0]) + Sign(rows["s"][0]);
        for (var place = 0; place < Vowels.Length; place++) signs["x" + Vowels[place]] = Sign(rows["k"][0]) + Sign(rows["s"][place]);
        return signs;
    }
}
