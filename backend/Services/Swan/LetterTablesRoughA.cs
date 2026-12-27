/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Rough tables that spell English by sound in Arabic, Hebrew, Korean and Ethiopic letters, beside ICU's own
 *          spelling. Written from memory and checked by no reader. Ported from Swan Singer's LetterTableArabic, -Hebrew,
 *          -Korean and -Ethiopic.
 * SRP/DRY check: Pass - data and the loops that build it; the reader is LetterTables.Replace, which never looks past four letters.
 */
namespace MrGoose.Backend.Services.Swan;

public static partial class LetterTables
{
    /// Vowels are written with the long-vowel letters. p, v, g and ch use the Persian letters. No direction marks are added.
    const string ArabicRough =
        "a ا b ب c ك d د e ي f ف g گ " +
        "h ه i ي j ج k ك l ل m م n ن " +
        "o و p پ q ق r ر s س t ت u و " +
        "v ڤ w و x كس y ي z ز " +
        // consonant groups
        "sh ش ch چ tch چ th ث ph ف kh خ " +
        "gh غ dh ذ zh ژ ng نگ ck ك qu كو " +
        "wh و wr ر kn ن ps س sch سك dge ج " +
        "ce سي ci سي cy سي ge جي gi جي " +
        "tion شن sion شن ture چر ough و ight ايت " +
        // doubled consonants are written once
        "bb ب cc ك dd د ff ف gg گ ll ل " +
        "mm م nn ن pp پ rr ر ss س tt ت zz ز " +
        // vowel groups
        "oo و ee ي ea ي ie ي ei ي ey ي " +
        "ai اي ay اي oa و ou او ow او au او " +
        "aw او oi وي oy وي ue و ew يو aa ا " +
        "er ر ar ار or ور ir ير ur ور";

    /// No vowel points and no final forms. The foreign sounds use the geresh mark: j, ch, zh and th.
    const string HebrewRough =
        "a א b ב c ק d ד e א f פ g ג " +
        "h ה i י j ג׳ k ק l ל m מ n נ " +
        "o ו p פ q ק r ר s ס t ט u ו " +
        "v ב w וו x קס y י z ז " +
        // consonant groups
        "sh ש ch צ׳ tch צ׳ th ת׳ ph פ kh כ " +
        "gh ג zh ז׳ ts צ tz צ ng נג nk נק " +
        "ck ק qu קוו wh וו wr ר kn נ sch ש " +
        "dg ג׳ dge ג׳ ss ס ll ל tt ט mm מ " +
        "nn נ pp פ bb ב dd ד ff פ gg ג " +
        "rr ר zz ז cc ק " +
        // soft c and g before front vowels
        "ce סא ci סי cy סי ge ג׳א gi ג׳י " +
        // vowel groups
        "oo ו ou או ow או oa ו oi וי oy וי " +
        "ee י ea י ie י ei יי ey יי " +
        "ai יי ay יי au או aw ו ue ו ew יו " +
        "igh יי eigh יי ough ו augh ו " +
        // common endings
        "tion שן sion ז׳ן ture צ׳ר ing ינג er ר " +
        "le ל ly לי ed ד";

    /// Every block is worked out: U+AC00 + initial * 588 + vowel * 28. There are no final consonants, so a closing consonant
    /// becomes a block of its own with the "eu" vowel. The y and w glides are part of the vowel.
    static Dictionary<string, string> KoreanRough()
    {
        (string English, int Initial)[] initials =
        [
            ("b", 7), ("c", 15), ("d", 3), ("f", 17), ("g", 0), ("h", 18), ("j", 12), ("k", 15),
            ("l", 5), ("m", 6), ("n", 2), ("p", 17), ("q", 15), ("r", 5), ("s", 9), ("t", 16),
            ("v", 7), ("z", 12),
            ("sh", 9), ("ch", 14), ("th", 9), ("ph", 17), ("kh", 15), ("ck", 15), ("ng", 0),
            ("qu", 15), ("ts", 14), ("zh", 12), ("gh", 0), ("wh", 18),
        ];
        (string English, int Vowel)[] vowels =
        [
            ("a", 0), ("e", 5), ("i", 20), ("o", 8), ("u", 13),
            ("oo", 13), ("ee", 20), ("ae", 1), ("eo", 4), ("eu", 18), ("ou", 13),
            ("ya", 2), ("yo", 12), ("yu", 17), ("ye", 7), ("wa", 9), ("wo", 14), ("wi", 16), ("we", 15),
        ];
        const int silent = 11, eu = 18;   // the initial that makes no sound, and the vowel a lone consonant leans on
        static string Block(int initial, int vowel) => Sign(0xAC00 + initial * 588 + vowel * 28);

        var table = new Dictionary<string, string>();
        foreach (var (english, initial) in initials)
        {
            table[english] = Block(initial, eu);
            foreach (var (name, vowel) in vowels)
                if (english.Length + name.Length <= 4) table[english + name] = Block(initial, vowel);
        }
        foreach (var (name, vowel) in vowels) table[name] = Block(silent, vowel);
        table["y"] = Block(silent, 20);
        table["w"] = Block(silent, 13);
        table["x"] = Block(15, eu) + Block(9, eu);
        return table;
    }

    /// Each row in Unicode holds seven signs in a fixed order, so a consonant and a vowel are the row's first sign and a
    /// step. A bare consonant takes the sixth, and a vowel alone sits on the glottal row.
    static Dictionary<string, string> EthiopicRough()
    {
        (string English, int Order)[] vowels = [("a", 3), ("e", 4), ("i", 2), ("o", 6), ("u", 1), ("oo", 1), ("ee", 2)];
        (string English, int First)[] rows =
        [
            ("h", 0x1200), ("l", 0x1208), ("m", 0x1218), ("r", 0x1228), ("s", 0x1230),
            ("sh", 0x1238), ("q", 0x1240), ("b", 0x1260), ("v", 0x1268), ("t", 0x1270),
            ("th", 0x1270), ("ch", 0x1278), ("n", 0x1290), ("ny", 0x1298), ("k", 0x12A8),
            ("c", 0x12A8), ("ck", 0x12A8), ("kh", 0x12B8), ("w", 0x12C8), ("z", 0x12D8),
            ("zh", 0x12E0), ("y", 0x12E8), ("d", 0x12F0), ("j", 0x1300), ("g", 0x1308),
            ("ts", 0x1338), ("f", 0x1348), ("ph", 0x1348), ("p", 0x1350),
        ];
        var table = new Dictionary<string, string>();
        foreach (var (vowel, order) in vowels) table[vowel] = Sign(0x12A0 + order);
        foreach (var (english, first) in rows)
        {
            table[english] = Sign(first + 5);
            foreach (var (vowel, order) in vowels)
                if (english.Length + vowel.Length <= 4) table[english + vowel] = Sign(first + order);
        }
        table["x"] = Sign(0x12A8 + 5) + Sign(0x1230 + 5);    // k and s
        table["ng"] = Sign(0x1290 + 5) + Sign(0x1308 + 5);   // n and g
        table["qu"] = Sign(0x12A8 + 5) + Sign(0x12C8 + 5);   // k and w
        return table;
    }
}
