/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A site's files: bringing in a page, a folder or a zip, keeping what is not text under its fingerprint, and packing
 *          a site into the zip the Arena takes. A zip is read in memory and never unpacked to disk. Names, number and size are
 *          checked before anything is written. Ported from Swan Singer's SiteFiles.swift.
 * SRP/DRY check: Pass - places on disk are SwanFolder. OrganizerFileEndpoints reads zips too, but takes only their text files.
 *          What else can be wrong with a site is checked in the client (sites/site.ts).
 */
using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace MrGoose.Backend.Services.Swan;

/// Exactly one of Text and Blob.
public sealed record SiteFile(string Path, long Size,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Text = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Blob = null);
public sealed record ReadSiteRequest(string[]? Paths, string? As);
public sealed record ReadSiteResult(string Title, List<SiteFile> Files);
public sealed record PackSiteRequest(SiteFile[]? Files);
public sealed record PackedSite(string Zip, int Bytes);

public sealed partial class SiteFiles(SwanFolder folder)
{
    const string Index = "index.html";
    const long MostUnpacked = 200_000_000;   // more is not a web page for the Arena
    const int MostFiles = 2000;
    const int LongestText = 2_000_000;       // longer ones are kept as blobs, because library.json is written again at every change
    const long MostText = 4_000_000;         // the same for all texts of a site together, apart from the page itself
    const int MostZip = 25_000_000;          // the Arena's own limit

    /// A file that was found, before it is read.
    sealed record Found(string Path, long Size, Func<Stream> Open);

    // ── bringing in ──

    public ReadSiteResult Read(ReadSiteRequest request, CancellationToken stop)
    {
        var places = request.Paths ?? [];
        if (places.Length == 0 || places.Any(place => place is null || !Path.IsPathFullyQualified(place))) throw new SwanProblem("No file was chosen.");
        var title = Path.GetFileNameWithoutExtension(NameOf(places[0]));
        return request.As switch
        {
            "site" when places.Length == 1 => new(title, ReadSite(places[0], stop)),
            "site" => throw new SwanProblem("A site is made from one page, one folder or one zip."),
            "files" => new(title, ReadFiles(places, stop)),
            _ => throw new SwanProblem("It is not said whether this is a site or files for one."),
        };
    }

    List<SiteFile> ReadSite(string place, CancellationToken stop)
    {
        var name = NameOf(place);
        List<SiteFile> files;
        if (Directory.Exists(place)) files = Keep(name, WithoutOuterFolder(Walk(place, name, stop)), stop);
        else if (!File.Exists(place)) throw new SwanProblem($"{name} could not be read.");
        else if (Path.GetExtension(place).Equals(".zip", StringComparison.OrdinalIgnoreCase)) files = ReadZip(place, name, stop);
        else if (Path.GetExtension(place).ToLowerInvariant() is ".html" or ".htm") files = Keep(name, [OnDisk(place, Index)], stop);
        else throw new SwanProblem($"{name} is not a web page. A site can be made from an HTML file, a folder or a zip.");
        return files;
    }

    /// More files for a site that is there already, such as pictures. A folder keeps its name.
    List<SiteFile> ReadFiles(string[] places, CancellationToken stop)
    {
        var found = new List<Found>();
        foreach (var place in places)
        {
            var name = NameOf(place);
            if (Directory.Exists(place)) found.AddRange(Sorted(Walk(place, name, stop).Select(one => one with { Path = $"{name}/{one.Path}" })));
            else if (File.Exists(place)) found.Add(OnDisk(place, name));
            else throw new SwanProblem($"{name} could not be read.");
        }
        var what = places.Length == 1 ? NameOf(places[0]) : "What you chose";
        CheckAmount(what, found);
        return Keep(what, found, stop, needsPage: false);
    }

    static string NameOf(string place) => Path.GetFileName(Path.TrimEndingDirectorySeparator(place)) is { Length: > 0 } name ? name : place;
    static Found OnDisk(string place, string path) => new(path, new FileInfo(place).Length, () => File.OpenRead(place));

    /// Every file in a folder, without hidden ones. Links are left out too: a link could lead to any file on this computer.
    static List<Found> Walk(string place, string name, CancellationToken stop)
    {
        var found = new List<Found>();
        long total = 0;
        void Enter(DirectoryInfo from, string path)
        {
            stop.ThrowIfCancellationRequested();
            foreach (var one in from.EnumerateFileSystemInfos())
            {
                if (one.Name.StartsWith('.') || one.Attributes.HasFlag(FileAttributes.Hidden) || one.LinkTarget is not null) continue;
                if (path.Length == 0 && one.Name == "__MACOSX") continue;
                if (one is DirectoryInfo inner) { Enter(inner, $"{path}{one.Name}/"); continue; }
                if (one is not FileInfo file) continue;
                total += file.Length;
                if (total > MostUnpacked || found.Count >= MostFiles) throw TooMuch(name);
                found.Add(new(path + file.Name, file.Length, file.OpenRead));
            }
        }
        try { Enter(new DirectoryInfo(place), ""); }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { throw new SwanProblem($"{name} could not be read."); }
        return found;
    }

    List<SiteFile> ReadZip(string place, string name, CancellationToken stop)
    {
        try
        {
            using var zip = ZipFile.OpenRead(place);
            // Looked at before it is opened: names that lead out of the folder, and a small zip that turns into a huge pile.
            if (zip.Entries.Any(entry => LeadsOutside(entry.FullName))) throw new SwanProblem($"{name} has files that would land outside its own folder, so it was not opened.");
            if (zip.Entries.Aggregate(0m, (sum, entry) => sum + entry.Length) > MostUnpacked) throw new SwanProblem($"{name} holds more than 200 MB, which is too much for a site.");
            var entries = new Dictionary<string, Found>();   // of two with one name the later counts, as when unpacking
            foreach (var entry in zip.Entries)
            {
                var parts = entry.FullName.Split('/');
                if (parts[^1].Length == 0 || parts[0] == "__MACOSX" || parts.Any(part => part.StartsWith('.')) || IsLink(entry)) continue;
                entries[entry.FullName] = new(entry.FullName, entry.Length, entry.Open);
            }
            CheckAmount(name, entries.Values);
            return Keep(name, WithoutOuterFolder([.. entries.Values]), stop);
        }
        catch (InvalidDataException) { throw new SwanProblem($"{name} could not be read as a zip."); }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or NotSupportedException) { throw new SwanProblem($"{name} could not be opened."); }
    }

    static bool LeadsOutside(string path) => path.StartsWith('/') || path.StartsWith('\\') || DriveName().IsMatch(path) || path.Split('/', '\\').Contains("..");
    [GeneratedRegex(@"^[A-Za-z]:[\\/]")] private static partial Regex DriveName();

    /// The upper half holds the Unix kind of file; 0xA000 is a symbolic link.
    static bool IsLink(ZipArchiveEntry entry) => ((entry.ExternalAttributes >> 16) & 0xF000) == 0xA000;

    static SwanProblem TooMuch(string name) => new($"{name} holds too much for a site: more than 200 MB or 2000 files.");
    static void CheckAmount(string name, IReadOnlyCollection<Found> found)
    {
        if (found.Count > MostFiles || found.Sum(one => one.Size) > MostUnpacked) throw TooMuch(name);
    }

    /// When the page is inside one folder, as in many zips, that folder is taken off.
    static List<Found> WithoutOuterFolder(List<Found> found)
    {
        if (found.Count == 0 || found.Any(one => one.Path == Index)) return found;
        var outer = found[0].Path[..(found[0].Path.IndexOf('/') + 1)];
        return outer.Length > 0 && found.All(one => one.Path.StartsWith(outer, StringComparison.Ordinal))
            ? found.Select(one => one with { Path = one.Path[outer.Length..] }).ToList() : found;
    }

    /// index.html first, the others by path.
    static IEnumerable<Found> Sorted(IEnumerable<Found> found) => found.OrderBy(one => one.Path == Index ? 0 : 1).ThenBy(one => one.Path, StringComparer.Ordinal);

    /// Reads all of it, and only when nothing is wrong keeps what is not text beside the library.
    List<SiteFile> Keep(string name, List<Found> found, CancellationToken stop, bool needsPage = true)
    {
        var read = new List<(string Path, byte[] Data, string? Text)>();
        long texts = 0, left = MostUnpacked;
        foreach (var one in needsPage ? Sorted(found) : found)
        {
            stop.ThrowIfCancellationRequested();
            var path = TidyPath(one.Path) ?? throw new SwanProblem($"{one.Path.Split('/')[^1]} has a name that a site cannot use.");
            byte[] data;
            try { data = ReadAll(one, left) ?? throw TooMuch(name); }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException) { throw new SwanProblem($"{one.Path.Split('/')[^1]} could not be read."); }
            left -= data.Length;
            var text = (texts < MostText || path == Index) && data.Length <= LongestText ? AsText(data) : null;
            if (text is not null) texts += data.Length;
            read.Add((path, data, text));
        }
        if (needsPage)
        {
            var page = read.Find(one => one.Path == Index);
            if (page.Path is null) throw new SwanProblem($"{name} has no index.html, neither at the top nor inside one folder.");
            if (page.Text is null) throw new SwanProblem($"The index.html in {name} is not saved as UTF-8 text, or is far too long. Save it as UTF-8, then bring it in again.");
        }
        return read.Select(one => one.Text is not null ? new SiteFile(one.Path, one.Data.Length, Text: one.Text) : new SiteFile(one.Path, one.Data.Length, Blob: folder.KeepBlob(one.Data))).ToList();
    }

    /// Null when there is more in it than `most`. What a zip says about its sizes need not be true, so the bytes are counted.
    static byte[]? ReadAll(Found one, long most)
    {
        using var from = one.Open();
        using var data = new MemoryStream();
        var part = new byte[81920];
        for (int length; (length = from.Read(part)) > 0;)
        {
            if (data.Length + length > most) return null;
            data.Write(part, 0, length);
        }
        return data.ToArray();
    }

    static readonly UTF8Encoding Strict = new(encoderShouldEmitUTF8Identifier: false, throwOnInvalidBytes: true);
    static string? AsText(byte[] data)
    {
        if (data.AsSpan().Contains((byte)0)) return null;
        try { return Strict.GetString(data); } catch (DecoderFallbackException) { return null; }
    }

    /// A path that stays inside the site, or null. One leading "./" or "/" is forgiven.
    static string? TidyPath(string typed)
    {
        var path = typed.Trim(' ', '\t');
        if (path.StartsWith("./", StringComparison.Ordinal)) path = path[2..]; else if (path.StartsWith('/')) path = path[1..];
        return path.Split('/').All(part => part.Length > 0 && part[0] != '.' && part.IndexOfAny(Refused) < 0) ? path : null;
    }
    static readonly char[] Refused = ['\\', '\0', '\n', '\r', '\v', '\f', '\u0085', '\u2028', '\u2029'];

    // ── packing ──

    /// The zip the Arena takes, with index.html at the top.
    public PackedSite Pack(PackSiteRequest request, CancellationToken stop)
    {
        var files = request.Files ?? [];
        if (!files.Any(file => file?.Path == Index)) throw new SwanProblem("There is no index.html. The page the agent opens has to have that name.");
        if (files.Length > MostFiles) throw new SwanProblem("The site has more than 2000 files, which is too many.");

        var parts = new List<(string Path, long Size, Func<byte[]> Read)>();
        var taken = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var file in files)
        {
            var path = TidyPath(file?.Path ?? "") ?? throw new SwanProblem($"{file?.Path} is not a name a site can use.");
            if (!taken.TryAdd(path, path)) throw new SwanProblem(taken[path] == path ? $"{path} is in the site twice." : $"{taken[path]} and {path} differ only in capitals. Rename one of them.");
            if (file!.Text is { } text) parts.Add((path, Encoding.UTF8.GetByteCount(text), () => Encoding.UTF8.GetBytes(text)));
            else if (folder.Blob(file.Blob) is { } blob) parts.Add((path, new FileInfo(blob).Length, () => File.ReadAllBytes(blob)));
            else throw new SwanProblem($"The file {path} is gone from the library’s folder. Add it again.");
        }
        if (parts.FirstOrDefault(part => FoldersOf(part.Path).Any(taken.ContainsKey)) is { Path: { } clash })
            throw new SwanProblem($"The site could not be zipped: {clash} is inside something that is a file itself.");
        // A zip can be smaller than its files, so only one far over the limit is stopped here. The zip itself is measured below.
        var total = parts.Sum(part => part.Size);
        if (total > MostZip * 4L) throw new SwanProblem($"The files are {Megabytes(total)} together. The zip may be 25 MB at most.");

        using var data = new MemoryStream();
        using (var zip = new ZipArchive(data, ZipArchiveMode.Create, leaveOpen: true))
            foreach (var part in parts.OrderBy(part => part.Path == Index ? 0 : 1))
            {
                stop.ThrowIfCancellationRequested();
                using var into = zip.CreateEntry(part.Path, CompressionLevel.Optimal).Open();
                into.Write(part.Read());
            }
        if (data.Length > MostZip) throw new SwanProblem($"The zip is {Megabytes(data.Length)}. The Arena takes 25 MB at most.");
        return new(Convert.ToBase64String(data.GetBuffer(), 0, (int)data.Length), (int)data.Length);
    }

    static IEnumerable<string> FoldersOf(string path)
    {
        for (var at = path.IndexOf('/'); at > 0; at = path.IndexOf('/', at + 1)) yield return path[..at];
    }

    static string Megabytes(long bytes) => (bytes / 1_000_000m).ToString("0.0", CultureInfo.InvariantCulture) + " MB";
}
