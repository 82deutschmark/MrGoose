/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The operator's own research files, read where they stand and never changed: every Markdown, text and PDF file of
 *          the folder they chose. Walks the folder (hidden entries and folders that programs fill by themselves are left
 *          out, symbolic links and junctions are followed, each target once), reads one file's text with its title, and
 *          searches the texts that were read. Ported from Librarian.files(in:leavingOut:) in Swan Singer's
 *          LibrarianNotes.swift and NoteReader.title in NoteReader.swift.
 * SRP/DRY check: Pass - taking the text out of a file is SwanSources.Read, as for the Library's sources; keeping the texts
 *          for searching is NotesCache. What a note names (scenarios, papers, terms) and which notes there are is the
 *          client's: core/note-reader.ts, core/research-notes.ts and the workbench document.
 */
using System.Globalization;
using System.Security;

namespace MrGoose.Backend.Services.Swan;

public sealed record NoteFilesRequest(string? Folder, string[]? LeavingOut);
/// `Path`: from the chosen folder, with "/" between its parts. `TooLarge`: over 5 MB, or 100 MB for a PDF, so it is not read.
/// `Kept`: its text was read from the file as it is now.
public sealed record NoteFile(string Id, string Path, string Changed, long Bytes, bool TooLarge, bool Kept);
/// `Folder`: the chosen folder as the ids have it. `Closed`: folders, and links whose target is not there, that could not be opened.
public sealed record NoteFiles(string Folder, List<NoteFile> Files, List<string> Closed);
public sealed record NoteTextRequest(string? Folder, string? Path);
/// `Text` is null when the file could not be opened or is no text.
public sealed record NoteText(string? Text, string Title);
public sealed record NoteForgetRequest(string[]? Ids, string? Outside, bool? All);
public sealed record NoteSearchRequest(string? Query, int? Most);

public sealed class ResearchNotes(NotesCache cache)
{
    static readonly HashSet<string> Kinds = new(StringComparer.OrdinalIgnoreCase) { ".md", ".markdown", ".mdown", ".txt", ".text", ".pdf" };
    static readonly HashSet<string> Markdown = new(StringComparer.OrdinalIgnoreCase) { ".md", ".markdown", ".mdown" };
    /// Folders that programs fill by themselves. Hidden ones are left out as well.
    static readonly HashSet<string> BuiltFolders = new(StringComparer.OrdinalIgnoreCase)
        { "node_modules", "bower_components", "site-packages", "__pycache__", "venv", "virtualenv", "build", "dist", "deriveddata", "pods", "carthage", "vendor" };
    static readonly char[] LineBreaks = ['\n', '\r', '\u000B', '\u000C', '\u0085', '\u2028', '\u2029'];
    const long MostText = 5_000_000, MostPdf = 100_000_000;
    const int UsualHits = 200, MostHits = 5_000;
    /// A title is looked for in the beginning of a file only, and is never longer than a line of a list.
    const int TitleWithin = 20_000, MostTitle = 200;

    sealed record Found(string Path, string Changed, long Bytes, bool TooLarge);

    // ── the folder ──

    /// Every file that may be a note, by path. `LeavingOut` are folders or files: full paths, or paths from the chosen folder,
    /// in any capitals. A folder that cannot be opened is a refusal, and then its notes are to be left alone.
    public NoteFiles Files(NoteFilesRequest request, CancellationToken stop)
    {
        var folder = Chosen(request.Folder);
        var root = Real(new DirectoryInfo(folder));
        if (root is null || !CanOpen(root)) throw Trouble(folder);
        var files = new List<Found>();
        var closed = new SortedSet<string>(StringComparer.Ordinal);
        if (LeftOut(request.LeavingOut ?? [], folder, root.FullName) is { } leftOut)
            new Walk(Plain(root.FullName), leftOut.Left, leftOut.Far, files, closed, stop).Through(root, "", isLinked: false);
        var kept = cache.Stamps();
        return new(folder, files.OrderBy(one => one.Path, StringComparer.Ordinal).Select(one =>
        {
            var id = IdOf(one.Path, folder);
            return new NoteFile(id, one.Path, one.Changed, one.Bytes, one.TooLarge, kept.TryGetValue(id, out var stamp) && stamp == one.Changed);
        }).ToList(), closed.ToList());
    }

    /// What is left out: paths in the folder, and full paths outside it, which count for what a link leads to. Null when the
    /// folder itself is left out, or a folder around it, and so all of it. Everything in small letters with "/" between parts.
    static (List<string> Left, List<string> Far)? LeftOut(string[] typed, string folder, string root)
    {
        var (left, far) = (new List<string>(), new List<string>());
        foreach (var one in typed)
        {
            if (string.IsNullOrWhiteSpace(one)) continue;
            var path = Plain(one.Trim());
            while (path.StartsWith("./", StringComparison.Ordinal)) path = path[2..];
            if (path.Trim('/') is "" or ".") continue;
            if (Path.IsPathFullyQualified(one.Trim()))
            {
                if (Rest(Plain(root), path) is not null || Rest(Plain(folder), path) is not null) return null;
                if ((Rest(path, Plain(root)) ?? Rest(path, Plain(folder))) is not { } inside) { far.Add(path); continue; }
                path = inside;
            }
            left.Add(path.Trim('/'));
        }
        return (left, far);
    }

    /// One round through the folder. What a link leads to is walked as if it stood at the link's place.
    sealed class Walk(string root, List<string> left, List<string> far, List<Found> files, SortedSet<string> closed, CancellationToken stop)
    {
        /// Each folder that a link leads to is walked once, so that a circle of links ends.
        readonly HashSet<string> linked = new(StringComparer.OrdinalIgnoreCase);

        /// Everything in `place`, which stands at `start` in the research folder. `isLinked`: a link led here, so `place` is
        /// somewhere else on the disk than its path in the folder says.
        public void Through(DirectoryInfo place, string start, bool isLinked)
        {
            List<FileSystemInfo> entries;
            try { entries = place.EnumerateFileSystemInfos().ToList(); }
            catch (Exception error) when (IsClosed(error)) { closed.Add(start); return; }
            foreach (var one in entries)
            {
                stop.ThrowIfCancellationRequested();
                try { Look(one, Join(start, one.Name), isLinked); }
                catch (Exception error) when (IsClosed(error)) { closed.Add(Join(start, one.Name)); }
            }
        }

        void Look(FileSystemInfo one, string path, bool isLinked)
        {
            if (one.Name.StartsWith('.') || (one.Attributes & (FileAttributes.Hidden | FileAttributes.System)) != 0) return;
            var isOut = IsLeftOut(path, isLinked ? one.FullName : null);
            if (one.LinkTarget is not null) { if (!isOut) Follow(one, path); }
            else if (one is DirectoryInfo folder) { if (!isOut && !IsBuilt(folder)) Through(folder, path, isLinked); }
            else if (one is FileInfo file && !isOut && IsNote(file)) Add(file, path);
        }

        /// What stands in the research folder is read at its own place, and a folder around it is not meant.
        void Follow(FileSystemInfo link, string path)
        {
            FileSystemInfo? target = null;
            try { target = link.ResolveLinkTarget(returnFinalTarget: true); }
            catch (Exception error) when (IsClosed(error)) { }
            if (target is null || !target.Exists)
            {
                // A link to a picture is no loss.
                if (Path.GetExtension(link.Name) is var kind && (kind.Length == 0 || Kinds.Contains(kind))) closed.Add(path);
                return;
            }
            var real = Plain(target.FullName);
            if (Rest(real, root) is not null || Rest(root, real) is not null || IsLeftOut(path, target.FullName)) return;
            if (target is DirectoryInfo folder) { if (!IsBuilt(folder) && !IsBuilt(link) && linked.Add(folder.FullName)) Through(folder, path, isLinked: true); }
            else if (target is FileInfo file && IsNote(file)) Add(file, path);
        }

        void Add(FileInfo file, string path) => files.Add(new(path, Written(file.LastWriteTimeUtc), file.Length, IsTooLarge(file)));

        /// `target` is where it really stands, when a link led there.
        bool IsLeftOut(string path, string? target)
        {
            var plain = path.ToLowerInvariant();
            return left.Any(one => Rest(plain, one) is not null) || (target is not null && Plain(target) is var real && far.Any(one => Rest(real, one) is not null));
        }

        static string Join(string start, string name) => start.Length == 0 ? name : $"{start}/{name}";
    }

    /// "target" is also a good name for a folder of notes. It is a program's only beside the program's own file.
    static bool IsBuilt(FileSystemInfo folder)
    {
        if (!folder.Name.Equals("target", StringComparison.OrdinalIgnoreCase)) return BuiltFolders.Contains(folder.Name);
        return Path.GetDirectoryName(folder.FullName) is { } around && new[] { "Cargo.toml", "pom.xml" }.Any(name => File.Exists(Path.Combine(around, name)));
    }

    // ── one file ──

    /// The text of the note at this path in the folder, and its title. From the kept copy when the file did not change since.
    public NoteText Text(NoteTextRequest request)
    {
        var folder = Chosen(request.Folder);
        var path = request.Path ?? "";
        var parts = path.Split('/');
        // Only a path in the folder: no drive, no way up and no name that Windows would read as something else.
        if (parts.Any(part => part.Length == 0 || part is "." or ".." || part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0))
            throw new SwanProblem("That note is not in the research folder.");
        var name = parts[^1];
        FileInfo file;
        try
        {
            var there = new FileInfo(Path.Combine([folder, .. parts]));
            file = there.LinkTarget is null ? there : there.ResolveLinkTarget(returnFinalTarget: true) as FileInfo ?? there;
            if (!file.Exists) return new(null, Path.GetFileNameWithoutExtension(name));
            if (!IsNote(file)) throw new SwanProblem($"{name} is not a Markdown, text or PDF file.");
            if (IsTooLarge(file)) throw new SwanProblem($"{name} is too large to be read as a note.");
        }
        catch (Exception error) when (IsClosed(error)) { return new(null, Path.GetFileNameWithoutExtension(name)); }

        var (id, changed) = (IdOf(path, folder), Written(file.LastWriteTimeUtc));
        if (cache.Find(id, changed) is { } kept) return new(kept.Body, kept.Title);
        if (SwanSources.Read(file.FullName) is not { } read) return new(null, Path.GetFileNameWithoutExtension(name));
        var title = Title(read.Text, name);
        cache.Keep(id, path, changed, title, read.Text);
        return new(read.Text, title);
    }

    /// The first heading of a Markdown file, and for anything else the file's name.
    static string Title(string text, string name)
    {
        var bare = Path.GetFileNameWithoutExtension(name);
        if (!Markdown.Contains(Path.GetExtension(name))) return bare;
        var (isCode, isRemark) = (false, false);
        foreach (var whole in (text.Length > TitleWithin ? text[..TitleWithin] : text).Split(LineBreaks, StringSplitOptions.RemoveEmptyEntries))
        {
            var line = whole.Trim();
            // A # in code or in a remark that nobody sees is no heading.
            if (line.StartsWith("```", StringComparison.Ordinal) || line.StartsWith("~~~", StringComparison.Ordinal)) { isCode = !isCode; continue; }
            if (!isCode && line.StartsWith("<!--", StringComparison.Ordinal)) isRemark = true;
            if (isRemark) { if (line.Contains("-->", StringComparison.Ordinal)) isRemark = false; continue; }
            if (isCode || !line.StartsWith('#')) continue;
            var words = line.TrimStart('#');
            if (words.Length == 0 || words[0] != ' ') continue;
            // Without the signs that Markdown makes bold, slanted and code with, and without quotes around it.
            var title = words.Trim('#', ' ', '\t').Replace("**", "").Replace("`", "").Trim(' ', '\t', '*', '_', '"', '“', '”');
            if (title.Length > MostTitle) title = title[..(char.IsHighSurrogate(title[MostTitle - 1]) ? MostTitle - 1 : MostTitle)];
            if (title.Length > 0) return title;
        }
        return bare;
    }

    // ── the kept texts ──

    /// Takes notes out of what is kept for searching: all of them, those outside a folder, or these. The files are not touched.
    public int Forget(NoteForgetRequest request)
    {
        if (request.All == true) return cache.Clear();
        var gone = request.Outside is { Length: > 0 } outside ? cache.ForgetOutside(Chosen(outside)) : 0;
        return gone + cache.Forget(request.Ids?.Where(id => !string.IsNullOrEmpty(id)).ToList() ?? []);
    }

    public List<NoteHit> Search(NoteSearchRequest request) => cache.Search(request.Query ?? "", Math.Clamp(request.Most ?? UsualHits, 1, MostHits));

    // ── places and names ──

    /// The folder as it was chosen, also when it is a link, so that the ids are the same when its disk is not there.
    static string Chosen(string? folder)
    {
        try { if (folder is { Length: > 0 } && Path.IsPathFullyQualified(folder)) return Path.TrimEndingDirectorySeparator(Path.GetFullPath(folder)); }
        catch (Exception error) when (error is ArgumentException or NotSupportedException or PathTooLongException) { }
        throw new SwanProblem("No research folder is chosen.");
    }

    /// Where the folder really is, when it is itself a link. Null when that cannot be found out.
    static DirectoryInfo? Real(DirectoryInfo folder)
    {
        try { return folder.LinkTarget is null ? folder : folder.ResolveLinkTarget(returnFinalTarget: true) as DirectoryInfo; }
        catch (Exception error) when (IsClosed(error)) { return null; }
    }

    static bool CanOpen(DirectoryInfo folder)
    {
        try { using var entries = folder.EnumerateFileSystemInfos().GetEnumerator(); entries.MoveNext(); return true; }
        catch (Exception error) when (IsClosed(error)) { return false; }
    }

    static SwanProblem Trouble(string folder) =>
        new($"The research folder {(Path.GetFileName(folder) is { Length: > 0 } name ? name : folder)} could not be opened. It may have been moved, or its disk is not there. Its notes were left as they were.",
            StatusCodes.Status404NotFound);

    /// Where the note at this path stands on this computer. Two folders can both have a "README.md", and the same file has the
    /// same id when the folder above it is chosen or one inside.
    static string IdOf(string path, string folder) => Path.Combine(folder, path.Replace('/', Path.DirectorySeparatorChar));

    static bool IsNote(FileInfo file) => Kinds.Contains(file.Extension);
    static bool IsTooLarge(FileInfo file) => file.Length > (file.Extension.Equals(".pdf", StringComparison.OrdinalIgnoreCase) ? MostPdf : MostText);
    static bool IsClosed(Exception error) => error is IOException or UnauthorizedAccessException or SecurityException;

    /// In small letters and with "/" between its parts, which is how paths are held against each other here.
    static string Plain(string path) => path.Replace('\\', '/').ToLowerInvariant();

    /// What is left of a path after the way to a folder. Empty for the folder itself, and null for one that is not in it.
    static string? Rest(string path, string folder)
    {
        var (bare, start) = (path.TrimEnd('/'), folder.TrimEnd('/'));
        if (bare == start) return "";
        return bare.StartsWith(start + "/", StringComparison.Ordinal) ? bare[(start.Length + 1)..] : null;
    }

    /// In UTC, as the client writes its own dates.
    static string Written(DateTime date) => date.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);
}
