/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Respelling: the same words in another script's letters, done on this computer. Finds the words, leaves web and
 *          mail addresses and {{ ... }} alone, spells each word through ICU or a letter table, and cleans up after ICU. Only
 *          letters are ever handed over, because the transforms also change commas, full stops and spaces. Ported from Swan
 *          Singer's Scripts.swift. RespellMany is what POST /api/swan/respell answers with.
 * SRP/DRY check: Pass - the library is Icu, the scripts' own data RespellHints, the tables LetterTables and LetterMarks.
 */
using System.Buffers;
using System.Globalization;
using System.Text;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace MrGoose.Backend.Services.Swan;

public sealed record RespellRequest(string[]? Texts, string[]? Scripts);
public sealed record RespellResult(string Script, string[] Texts, [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Problem = null);

public static class Respeller
{
    const int MostTexts = 2000, MostScripts = 58, MostCharacters = 2_000_000;
    const string Missing = "This Windows has no letters for this script.";

    /// Every text in every script, in the order asked for. A script whose letters are not on this computer gets a problem of
    /// its own, and the others still come.
    public static List<RespellResult> RespellMany(RespellRequest request, CancellationToken stop)
    {
        var texts = request.Texts ?? [];
        var scripts = request.Scripts ?? [];
        if (texts.Length is 0 or > MostTexts || texts.Contains(null!)) throw new SwanProblem($"Respelling takes 1 to {MostTexts} texts at once.");
        if (scripts.Length is 0 or > MostScripts) throw new SwanProblem($"Respelling takes 1 to {MostScripts} scripts at once.");
        if (texts.Sum(text => (long)text.Length) * scripts.Length > MostCharacters) throw new SwanProblem("This is too much text to respell at once.");
        if (scripts.Any(script => !IsKnown(script))) throw new SwanProblem("This script is not in the app.");

        return scripts.Select(script =>
        {
            var words = Speller(script, stop);
            try { return new RespellResult(script, texts.Select(text => Respell(text, words, stop)).ToArray()); }
            catch (IcuMissingException) { return new RespellResult(script, [], Missing); }
        }).ToList();
    }

    static bool IsKnown(string? script) =>
        script is not null && (RespellHints.Known.ContainsKey(script) || RespellHints.Unchanged.Contains(script) || LetterMarks.For(script) is not null);

    static Func<string, string> Speller(string script, CancellationToken stop)
    {
        if (LetterMarks.For(script) is { } marks) return marks;
        return RespellHints.Known.TryGetValue(script, out var entry) ? new ScriptSpeller(script, entry, stop).Words : text => text;
    }

    static string Respell(string text, Func<string, string> words, CancellationToken stop)
    {
        var result = new StringBuilder(text.Length * 2);
        var done = 0;
        foreach (Match match in Untouched.Matches(text))
        {
            stop.ThrowIfCancellationRequested();
            result.Append(words(text[done..match.Index])).Append(match.ValueSpan);
            done = match.Index + match.Length;
        }
        return result.Append(words(text[done..])).ToString();
    }

    /// Web addresses, mail addresses, site names on their own, and whatever the Arena fills in between {{ and }}. The atomic
    /// groups stop the search from going back over what it has read, which is slow on long odd text.
    static readonly Regex Untouched = MakeUntouched();
    static Regex MakeUntouched()
    {
        const string filledIn = @"\{\{(?>(?:[^{}]|\{(?!\{)|\}(?!\}))*)\}\}";
        const string sites = "com|org|net|edu|gov|io|ai|app|dev|co|uk|info|example|test";
        const string address = $@"(?:{filledIn}|[^\s<>""{{}}])";
        return new Regex(string.Join('|',
            $@"(?:https?|ftp)://{address}+",
            $@"(?:mailto:|\bwww\.){address}+",
            $@"(?<![\w.+%-])(?>(?:{filledIn}|[\w.+%-])+)@(?>[\w-]+)(?>(?:\.(?>[\w-]+))+)",
            $@"(?<![\w.-])(?:(?>[\w-]+)\.)+(?:{sites})\b(?:/{address}*)?",
            filledIn), RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled);
    }
}

/// Respells whole words into one script. One of these serves one request, so what it remembers stays small.
sealed class ScriptSpeller(string id, RespellEntry entry, CancellationToken stop)
{
    readonly Dictionary<string, string> spelled = [];

    public string Words(string text)
    {
        StringBuilder result = new(text.Length * 2), word = new();
        void FinishWord()
        {
            if (word.Length == 0) return;
            stop.ThrowIfCancellationRequested();
            var whole = word.ToString();
            if (!spelled.TryGetValue(whole, out var answer)) spelled[whole] = answer = Spell(whole);
            result.Append(answer);
            word.Clear();
        }
        for (var at = 0; at < text.Length;)
        {
            // Half of a pair on its own is no letter, and goes back as it came.
            var whole = Rune.DecodeFromUtf16(text.AsSpan(at), out var letter, out var length) == OperationStatus.Done;
            if (whole && !IsOwn(letter) && (IsLetter(letter) || (word.Length > 0 && IsMark(letter)))) word.Append(text, at, length);
            else { FinishWord(); result.Append(text, at, length); }
            at += length;
        }
        FinishWord();
        return result.ToString();
    }

    // ── one word ──

    string Spell(string word)
    {
        string respelled;
        if (word.EnumerateRunes().All(letter => IsLatin(letter) || IsMark(letter)))
            respelled = SpellPlain(LetterTables.Replace(Plain(word), English));
        else
        {
            var latin = Icu.Apply("Any-Latin", word);
            if (latin == word || latin.EnumerateRunes().Any(letter => IsLetter(letter) && !IsLatin(letter))) return word;
            var small = Icu.Apply("Any-Lower", latin);
            // The accents of romanised words say exactly which letter of an Indian script, or which Chinese tone, is meant.
            // Elsewhere ICU reads them as something else.
            var exact = entry.Transform is { } transform && (id == "Bopo" || IsIndic(entry.Blocks[0].From)) ? Tidy(Icu.Apply(transform, small)) : null;
            if (exact is not null && IsClean(exact)) respelled = exact;
            else
            {
                var indic = word.EnumerateRunes().Any(letter => IsIndic(letter.Value));
                respelled = SpellPlain(Plain(LetterTables.Replace(Icu.Apply("NFC", small), indic ? RomanisedIndic : Romanised)));
            }
        }
        return WithCapitals(word, respelled);
    }

    /// `plain` is small unaccented Latin letters.
    string SpellPlain(string plain)
    {
        if (entry.Transform is null) return LetterTables.Spell(plain, id) ?? plain;
        var hinted = LetterTables.Replace(plain, entry.Hints);
        if (id == "Thai") hinted = ThaiCarriers(hinted);
        return Tidy(Icu.Apply(entry.Transform, hinted));
    }

    bool IsOwn(Rune letter) => entry.Blocks.Any(block => letter.Value >= block.From && letter.Value <= block.To);
    bool IsClean(string text) => text.EnumerateRunes().All(letter => IsOwn(letter) || !(IsLetter(letter) || IsMark(letter)));

    /// Only these scripts have capitals.
    static readonly HashSet<string> WithCase = ["Cyrl", "Grek", "Armn", "Adlm", "Dsrt", "Cyrl2", "Grek2", "Armn2", "CyrlUk", "CyrlBe"];

    string WithCapitals(string word, string respelled)
    {
        var letters = word.EnumerateRunes().Where(letter => !IsMark(letter)).ToArray();
        if (!WithCase.Contains(id) || respelled.Length == 0 || letters.Length == 0 || !IsCapital(letters[0])) return respelled;
        if (letters.Length > 1 && letters.All(letter => IsCapital(letter) || Rune.ToUpperInvariant(letter) == letter)) return Upper(respelled);
        var first = StringInfo.GetNextTextElementLength(respelled);
        return Upper(respelled[..first]) + respelled[first..];
    }

    static bool IsCapital(Rune letter) => Rune.GetUnicodeCategory(letter) == UnicodeCategory.UppercaseLetter;

    /// Tables of our own work without the library, so their capitals do too.
    static string Upper(string text)
    {
        try { return Icu.Apply("Any-Upper", text); }
        catch (IcuMissingException) { return text.ToUpperInvariant(); }
    }

    // ── cleaning up after ICU ──

    string Tidy(string text)
    {
        var result = new List<Rune>(text.Length);
        // Greek breathings are ancient spelling.
        var source = id == "Grek" ? Icu.Apply("NFD", text) : text;
        foreach (var letter in source.EnumerateRunes())
        {
            var value = letter.Value;
            Rune? last = result.Count > 0 ? result[^1] : null;
            if (value is 0x27 or 0x2018 or 0x2019 or (>= 0x02B0 and <= 0x02C5)) continue;   // signs that keep Latin letters apart
            if (id == "Bopo" && value == 0x02D9) continue;                                  // it marks every vowel as having no tone
            if (id == "Grek" && value is 0x0313 or 0x0314) continue;
            if (id == "Syrc" && value == 0x0742) { result.Add(new Rune(0x073A)); continue; }   // i comes with a mark that is not a vowel
            if (id == "Bopo" && value == 'w') { result.Add(new Rune('ㄨ')); continue; }
            if (id == "Bopo" && value == 'y') { result.Add(new Rune('ㄧ')); continue; }
            // In Hebrew j and ch end in a geresh, and the vowel goes on the letter, before it.
            if (id == "Hebr" && last?.Value == 0x05F3 && value is >= 0x05B0 and <= 0x05BB) { result.Insert(result.Count - 1, letter); continue; }
            if (VowelSigns.TryGetValue(id, out var vowels) && value >= vowels.From && value <= vowels.To
                && (last is null || (last.Value.Value >= vowels.From && last.Value.Value <= vowels.To) || !IsOwn(last.Value)))
                result.Add(new Rune(vowels.Carrier));
            if (id == "Ethi" && last is { } marker && EthiopicSteps.TryGetValue(marker.Value, out var step)) { result[^1] = new Rune(value + step); continue; }
            result.Add(letter);
        }
        var tidied = string.Concat(result);
        return id == "Grek" ? Icu.Apply("NFC", tidied) : tidied;
    }

    /// A vowel sign needs a letter to sit on. ICU leaves it hanging at the start of a word and after another vowel.
    static readonly Dictionary<string, (int From, int To, int Carrier)> VowelSigns = new()
    {
        ["Arab"] = (0x064B, 0x0650, 0x0627), ["Hebr"] = (0x05B0, 0x05BB, 0x05D0),
        ["Syrc"] = (0x0730, 0x073F, 0x0710), ["Thaa"] = (0x07A6, 0x07AF, 0x0787),
    };

    /// ICU has no letters for ch, sh, j and zh in Ethiopic. Each has a row of its own, a fixed step after the row for t, s, d
    /// and z, so the hints ask for that row and leave a marker in front: č, š, ǧ and ž.
    static readonly Dictionary<int, int> EthiopicSteps = new() { [0x010D] = 8, [0x0161] = 8, [0x01E7] = 16, [0x017E] = 8 };

    /// The same for Thai, before the transform, because some Thai vowels are written ahead of their letter. "x" is อ.
    static string ThaiCarriers(string word)
    {
        var result = new StringBuilder(word.Length * 2);
        var afterConsonant = false;
        foreach (var letter in word)
        {
            var vowel = "aeiou".Contains(letter);
            if (vowel && !afterConsonant) result.Append('x');
            result.Append(letter);
            afterConsonant = !vowel;
        }
        return result.ToString();
    }

    // ── Latin letters ──

    /// Small letters a to z, without accents. Letters that have no plain form stay.
    static string Plain(string word)
    {
        if (Ascii.IsValid(word)) return word.ToLowerInvariant();
        var folded = Icu.Apply("Any-Lower", Icu.Apply("Latin-ASCII", word));
        return string.Concat(folded.EnumerateRunes().Where(letter => letter.Value == ' ' || (IsLetter(letter) && letter.Value is not (>= 0x02B0 and <= 0x02FF))));
    }

    /// English spelling closer to its sound, so that c, q and ph need no letters of their own.
    static readonly Dictionary<string, string> English = LetterTables.Table(
        "ch ch tch ch ck k ce se ci si cy sy c k ph f qu kw \u0259 e \u01DD e \u0283 sh");
    const string RomanisedLetters = "š sh ŝ sh ś sh ş sh ṣ sh č ch ž zh ǰ j ǧ j ñ ny ṅ ng ŋ ng ch ch ";
    static readonly Dictionary<string, string> Romanised = LetterTables.Table(RomanisedLetters + "c ts");
    static readonly Dictionary<string, string> RomanisedIndic = LetterTables.Table(RomanisedLetters + "c ch");

    static bool IsIndic(int value) => value is >= 0x0900 and <= 0x0D7F;
    static bool IsLatin(Rune letter) => IsLetter(letter) && letter.Value is < 0x02B0 or (>= 0x1E00 and <= 0x1EFF) or (>= 0x2C60 and <= 0x2C7F)
        or (>= 0xA720 and <= 0xA7FF) or (>= 0xFB00 and <= 0xFB06) or (>= 0xFF21 and <= 0xFF5A);
    /// ª, µ and º are signs, not spelling.
    static bool IsLetter(Rune letter) => letter.Value is not (0xAA or 0xB5 or 0xBA) && Rune.GetUnicodeCategory(letter)
        is UnicodeCategory.UppercaseLetter or UnicodeCategory.LowercaseLetter or UnicodeCategory.TitlecaseLetter or UnicodeCategory.ModifierLetter or UnicodeCategory.OtherLetter;
    static bool IsMark(Rune letter) => Rune.GetUnicodeCategory(letter)
        is UnicodeCategory.NonSpacingMark or UnicodeCategory.SpacingCombiningMark or UnicodeCategory.EnclosingMark;
}
