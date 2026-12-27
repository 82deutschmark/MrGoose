/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What Respeller knows about each script: ICU's name for the transform (none for the scripts of LetterTables), the
 *          Unicode blocks that are its own letters, and hints that rewrite sounds ICU has no letter for, or gets wrong.
 *          Ported from the table at the end of Swan Singer's Scripts.swift.
 * SRP/DRY check: Pass - data only. The names, samples and notes for the screen are the client's script table.
 */
namespace MrGoose.Backend.Services.Swan;

public sealed record RespellEntry(string? Transform, (int From, int To)[] Blocks, Dictionary<string, string> Hints);

public static class RespellHints
{
    /// Scripts of the table that nothing is respelled into. Their text comes back as it was.
    public static readonly HashSet<string> Unchanged = ["Hani", "Jpan", "Latn"];

    static RespellEntry System(string name, string hints, params (int, int)[] blocks) => new("Latin-" + name, blocks, LetterTables.Table(hints));
    static RespellEntry Own(params (int, int)[] blocks) => new(null, blocks, []);

    const string Indic = "ch c sh ś ssh ś";
    const string Kana = "v b th s";

    public static readonly Dictionary<string, RespellEntry> Known = new()
    {
        ["Arab"] = System("Arabic", "ch چ sh ش kh خ th ث gh غ zh ژ oo ū ee ī", (0x0600, 0x06FF), (0x0750, 0x077F)),
        ["Hebr"] = System("Hebrew", "ts צ sh ש ch צ׳ kh ח th ת j ג׳ zh ז׳", (0x0590, 0x05FF)),
        ["Syrc"] = System("Syriac", "ch tsh kh k th t zh z f p v b j g x ks", (0x0700, 0x074F)),
        ["Thaa"] = System("Thaana", "w v x ks ch č sh š th t", (0x0780, 0x07BF)),
        ["Cyrl"] = System("Cyrillic", "ch ч sh ш zh ж kh х th т ts ц j дж w в ya я yu ю yo ё ye е y и ay ай ey ей oy ой", (0x0400, 0x052F)),
        ["Grek"] = System("Greek", "ch ts sh s th th kh ch gh g zh z j tz w ou ou ou u ou y i h ch", (0x0370, 0x03FF), (0x1F00, 0x1FFF)),
        ["Armn"] = System("Armenian", "ch չ sh շ zh ժ kh խ ts ց th թ gh ղ j ջ q ք x քս", (0x0530, 0x058F)),
        ["Geor"] = System("Georgian", "w v x ks f p y i th t", (0x10A0, 0x10FF)),
        ["Ethi"] = System("Ethiopic", "ch čt sh šs zh žz j ǧd x ks th t kh k gh g", (0x1200, 0x139F)),
        ["Deva"] = System("Devanagari", Indic, (0x0900, 0x097F)),
        ["Beng"] = System("Bengali", Indic, (0x0980, 0x09FF)),
        ["Guru"] = System("Gurmukhi", Indic, (0x0A00, 0x0A7F)),
        ["Gujr"] = System("Gujarati", Indic, (0x0A80, 0x0AFF)),
        ["Orya"] = System("Oriya", Indic, (0x0B00, 0x0B7F)),
        ["Taml"] = System("Tamil", Indic, (0x0B80, 0x0BFF)),
        ["Telu"] = System("Telugu", Indic, (0x0C00, 0x0C7F)),
        ["Knda"] = System("Kannada", Indic + " f ph", (0x0C80, 0x0CFF)),
        ["Mlym"] = System("Malayalam", Indic, (0x0D00, 0x0D7F)),
        ["Thai"] = System("Thai", "ch ch sh ch th th kh kh gh k zh s h h\u0304 x ks v w", (0x0E00, 0x0E7F)),
        ["Hang"] = System("Hangul", "shi si shy si sh sy th s zh j kh k gh g", (0x1100, 0x11FF), (0x3130, 0x318F), (0xAC00, 0xD7AF)),
        ["Hira"] = System("Hiragana", Kana, (0x3040, 0x309F), (0x30FC, 0x30FC)),
        ["Kana"] = System("Katakana", Kana, (0x30A0, 0x30FF), (0x31F0, 0x31FF)),
        ["Bopo"] = System("Bopomofo", "v ㄪ th s kh k gh g x ks", (0x3100, 0x312F), (0x31A0, 0x31BF), (0x02C7, 0x02CB)),

        ["Mong"] = Own((0x1800, 0x18AF)),
        ["Tibt"] = Own((0x0F00, 0x0FFF)),
        ["Nkoo"] = Own((0x07C0, 0x07FF)),
        ["Adlm"] = Own((0x1E900, 0x1E95F)),
        ["Tfng"] = Own((0x2D30, 0x2D7F)),
        ["Cher"] = Own((0x13A0, 0x13FF)),
        ["Cans"] = Own((0x1400, 0x167F)),
        ["Dsrt"] = Own((0x10400, 0x1044F)),
        ["Shaw"] = Own((0x10450, 0x1047F)),
        ["Linb"] = Own((0x10000, 0x1007F)),
        ["Xpeo"] = Own((0x103A0, 0x103DF)),
        ["Cyrl2"] = Own((0x0400, 0x052F)),
        ["CyrlUk"] = Own((0x0400, 0x052F)),
        ["CyrlBe"] = Own((0x0400, 0x052F)),
        ["Grek2"] = Own((0x0370, 0x03FF)),
        ["Armn2"] = Own((0x0530, 0x058F)),
        ["Geor2"] = Own((0x10A0, 0x10FF)),
        ["Deva2"] = Own((0x0900, 0x097F)),
        ["Beng2"] = Own((0x0980, 0x09FF)),
        ["Arab2"] = Own((0x0600, 0x06FF), (0x0750, 0x077F)),
        ["Hebr2"] = Own((0x0590, 0x05FF)),
        ["Hang2"] = Own((0xAC00, 0xD7AF)),
        ["Ethi2"] = Own((0x1200, 0x139F)),
        ["Sinh"] = Own((0x0D80, 0x0DFF)),
        ["Mymr"] = Own((0x1000, 0x109F)),
        ["Laoo"] = Own((0x0E80, 0x0EFF)),
        ["Khmr"] = Own((0x1780, 0x17FF)),
    };
}
