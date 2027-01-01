/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The files of the Library's sources: a copy of each under data/swan/sources, and its text. The text of a PDF is taken
 *          out once and kept in sources/text; it is made again whenever it is missing. A deleted file goes to data/swan/removed,
 *          so Undo can bring it back. Ported from Swan Singer's LibraryStore.swift. ResearchNotes reads a note's text with the
 *          same Read (31-Dec-2026), as on the Mac.
 * SRP/DRY check: Pass - PDFs are read by SourceEndpoints.ExtractPdfIsolated, in a process of its own. The standard layout keeps
 *          its documents in the database, with other limits and kinds. Which sources there are is the client's library document.
 */
using System.Text;
using System.Text.Json.Serialization;

namespace MrGoose.Backend.Services.Swan;

public sealed record AddSourcesRequest(string[]? Paths);
public sealed record ReadSource(string File, string Title,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] int? Pages, int Length,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Warning);

public sealed class SwanSources(SwanFolder folder)
{
    const long MostBytes = 200_000_000;
    static readonly Lock Naming = new();   // finding a free name and taking it go together

    internal sealed record FileText(string Text, int? Pages);

    /// Looks at all of them before the first is copied, so a refusal leaves nothing behind.
    public List<ReadSource> Add(AddSourcesRequest request, CancellationToken stop)
    {
        var places = request.Paths ?? [];
        if (places.Length == 0 || places.Any(place => place is null || !Path.IsPathFullyQualified(place))) throw new SwanProblem("No file was chosen.");
        foreach (var place in places)
        {
            var name = Path.GetFileName(Path.TrimEndingDirectorySeparator(place));
            if (Directory.Exists(place)) throw new SwanProblem($"{name} is a folder. Add the files in it.");
            if (!File.Exists(place) || name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0) throw new SwanProblem($"{name} could not be read.");
            if (new FileInfo(place).Length > MostBytes) throw new SwanProblem($"{name} is larger than 200 MB, which is too large for the library.");
        }
        // With the folder for texts in it, so that a file called "text" cannot take its place.
        Directory.CreateDirectory(folder.SourceTexts);
        return places.Select(place => { stop.ThrowIfCancellationRequested(); return AddOne(place); }).ToList();
    }

    ReadSource AddOne(string place)
    {
        var name = Path.GetFileName(place);
        string own;
        try
        {
            lock (Naming)
            {
                own = SwanFolder.FreeName(name, folder.Sources, ForgetText);
                File.Copy(place, Path.Combine(folder.Sources, own));
            }
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { throw new SwanProblem($"{name} could not be copied into the library.", StatusCodes.Status500InternalServerError); }
        var read = Read(Path.Combine(folder.Sources, own));
        if (read?.Pages is not null) KeepText(own, read.Text);
        return new(own, Path.GetFileNameWithoutExtension(name), read?.Pages, read?.Text.Length ?? 0, read is null ? Unreadable(name) : null);
    }

    static string Unreadable(string name) => $"{name} is not a PDF without a password or a text file, so its text cannot be read.";

    public string Text(string file)
    {
        var place = Find(folder.Sources, file);
        if (SwanFolder.Find(folder.SourceTexts, file + ".txt") is { } kept) return File.ReadAllText(kept, Encoding.UTF8);
        var read = Read(place) ?? throw new SwanProblem(Unreadable(file));
        if (read.Pages is not null) KeepText(file, read.Text);
        return read.Text;
    }

    public string Remove(string file)
    {
        var place = Find(folder.Sources, file);
        var removed = Move(place, folder.Removed, file);
        // The file is moved by now, and Undo needs its name. A text that stays is dealt with when the name is used again.
        ForgetText(file);
        return removed;
    }

    /// Its old name may have been taken since, so the answer says which one it has now.
    public string Restore(string removed) => Move(Find(folder.Removed, removed), folder.Sources, removed, ForgetText);

    /// Deletes the kept text of a name. False when it cannot: a new file of that name would then be read as the old one.
    bool ForgetText(string file)
    {
        var kept = Path.Combine(folder.SourceTexts, file + ".txt");
        try { if (File.Exists(kept)) File.Delete(kept); return true; }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return false; }
    }

    static string Find(string from, string file) =>
        SwanFolder.Find(from, file) ?? throw new SwanProblem("The file is gone.", StatusCodes.Status404NotFound);

    static string Move(string place, string into, string name, Func<string, bool>? suits = null)
    {
        try
        {
            lock (Naming)
            {
                Directory.CreateDirectory(into);
                var free = SwanFolder.FreeName(name, into, suits);
                File.Move(place, Path.Combine(into, free));
                return free;
            }
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        { throw new SwanProblem($"{name} could not be moved. Another program may have it open.", StatusCodes.Status500InternalServerError); }
    }

    /// Only a copy that saves time, so a full disk is no reason to stop.
    void KeepText(string file, string text)
    {
        try { Directory.CreateDirectory(folder.SourceTexts); SwanFolder.WriteWhole(Path.Combine(folder.SourceTexts, file + ".txt"), Encoding.UTF8.GetBytes(text)); }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
    }

    // ── reading a file ──

    /// Null when it is neither a PDF that can be read nor text.
    internal static FileText? Read(string place)
    {
        byte[] data;
        try { data = File.ReadAllBytes(place); }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return null; }
        if (data.AsSpan().StartsWith("%PDF"u8) || Path.GetExtension(place).Equals(".pdf", StringComparison.OrdinalIgnoreCase)) return ReadPdf(data);
        if (data is [0xFF, 0xFE, ..]) return new(Encoding.Unicode.GetString(data, 2, data.Length - 2), null);
        if (data is [0xFE, 0xFF, ..]) return new(Encoding.BigEndianUnicode.GetString(data, 2, data.Length - 2), null);
        // A picture or a program has zero bytes in it, and no text file does.
        if (data.AsSpan().Contains((byte)0)) return null;
        try { return new(new UTF8Encoding(false, throwOnInvalidBytes: true).GetString(data), null); }
        catch (DecoderFallbackException) { return new(CodePagesEncodingProvider.Instance.GetEncoding(1252)!.GetString(data), null); }   // an old text file
    }

    /// The extractor writes one line for each page, also for one without text. Every page with text begins with its number,
    /// so that a place can be named.
    static FileText? ReadPdf(byte[] data)
    {
        if (SourceEndpoints.ExtractPdfIsolated(data) is not { Length: > 0 } text) return null;
        var pages = text.Split(Environment.NewLine)[..^1];
        if (pages.Length == 0) return null;
        return new(string.Join("\n\n", pages.Select((page, at) => (Text: page.Trim(), Number: at + 1)).Where(page => page.Text.Length > 0)
            .Select(page => $"[Page {page.Number}]\n{page.Text}")), pages.Length);
    }
}
