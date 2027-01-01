/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Swan layout's own files under data/swan: sources with their text, files of sites by fingerprint (blobs) and
 *          removed sources, and where the research notes' cache lies (31-Dec-2026). Electron names the folder in
 *          MRGOOSE_SWAN_DIR. Used by SiteFiles, SwanSources and SwanNotesEndpoints.
 * SRP/DRY check: Pass - places and names only. The JSON documents in the same folder belong to electron/swan/documents.cjs.
 */
using System.Security.Cryptography;

namespace MrGoose.Backend.Services.Swan;

public sealed class SwanFolder(string root)
{
    public string Sources => Path.Combine(root, "sources");
    public string SourceTexts => Path.Combine(Sources, "text");
    public string Removed => Path.Combine(root, "removed");
    string Blobs => Path.Combine(root, "blobs");
    public string NotesCache => Path.Combine(root, "notes-cache.db");

    public static SwanFolder From(IConfiguration settings) =>
        settings["MRGOOSE_SWAN_DIR"] is { Length: > 0 } folder && Path.IsPathFullyQualified(folder)
            ? new SwanFolder(folder)
            : throw new SwanProblem("The folder for the Swan Singer layout is not known. Start MrGoose again.", StatusCodes.Status503ServiceUnavailable);

    // ── blobs ──

    /// Keeps bytes under their SHA-256. They never change, so what is there already is not written again.
    public string KeepBlob(byte[] data)
    {
        var mark = Convert.ToHexStringLower(SHA256.HashData(data));
        var place = Path.Combine(Blobs, mark);
        if (File.Exists(place)) return mark;
        Directory.CreateDirectory(Blobs);
        WriteWhole(place, data);
        return mark;
    }

    /// Where a blob is, or null when there is none. Only ever a fingerprint, also when somebody changed library.json by hand.
    public string? Blob(string? mark)
    {
        if (mark is not { Length: 64 } || !mark.All(letter => letter is (>= '0' and <= '9') or (>= 'a' and <= 'f'))) return null;
        var place = Path.Combine(Blobs, mark);
        return File.Exists(place) ? place : null;
    }

    /// Written beside its place and renamed, so a file is never there by half.
    public static void WriteWhole(string place, byte[] data)
    {
        var beside = $"{place}.{Guid.NewGuid():N}.tmp";
        try { File.WriteAllBytes(beside, data); File.Move(beside, place, overwrite: true); }
        finally { File.Delete(beside); }
    }

    // ── names ──

    /// The name, or the same with a number when it is taken: "paper 2.pdf". `suits` can refuse a name that is free in the folder.
    public static string FreeName(string name, string folder, Func<string, bool>? suits = null)
    {
        var (start, end) = (Path.GetFileNameWithoutExtension(name), Path.GetExtension(name));
        var found = name;
        for (var number = 2; Path.Exists(Path.Combine(folder, found)) || suits?.Invoke(found) == false; number++) found = $"{start} {number}{end}";
        return found;
    }

    /// The file of that name in the folder, by the folder's own list. A name that was sent is never joined to a path.
    public static string? Find(string folder, string name) =>
        Directory.Exists(folder) ? Directory.EnumerateFiles(folder).FirstOrDefault(file => Path.GetFileName(file) == name) : null;
}
