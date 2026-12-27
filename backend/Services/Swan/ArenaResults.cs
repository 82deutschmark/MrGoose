/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Reads results the operator saved themselves: competitions/<name>/arena.db inside a folder they chose. Every
 *          database is opened read-only and in place, because its newest rows are in the -wal file beside it, and is let go
 *          at once. Used by SwanEndpoints for the Results screen and the Past list. Ported from Swan Singer's ArenaStore.swift.
 * SRP/DRY check: Pass - MrGoose's own Submissions table is another source with other fields. Opening read-only is done as in
 *          DesktopData. A row is turned into a RunDetail by the client (core/attempt-detail.ts).
 */
using System.Globalization;
using System.Text.Json.Serialization;
using Microsoft.Data.Sqlite;

namespace MrGoose.Backend.Services.Swan;

public sealed record ResultsFolder(string? Folder, List<string> Competitions, Dictionary<string, string> Changed);
public sealed record RunSummary(string Id, string Scenario, string Title, string Model, string Outcome,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Date, string Preview);
public sealed record SavedRun(string? Raw, string? Criteria, string? Prompt, string? Response);

public static class ArenaResults
{
    const int MostPreview = 300;
    const int BusySeconds = 3;   // whoever saves the results may be writing right now

    static string CompetitionsIn(string folder) => Path.Combine(folder, "competitions");

    /// The chosen folder with the names under competitions/ that hold an arena.db, sorted, and when each changed last.
    public static ResultsFolder List(string? folder)
    {
        if (string.IsNullOrEmpty(folder) || !Directory.Exists(CompetitionsIn(folder))) return new(string.IsNullOrEmpty(folder) ? null : folder, [], []);
        try
        {
            var databases = Databases(folder);
            return new(folder, databases.Keys.Order(StringComparer.Ordinal).ToList(), databases.ToDictionary(one => one.Key, one => Written(Changed(one.Value))));
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { throw new SwanProblem("The folder with your results could not be read."); }
    }

    /// The newest rows may still be in the -wal file, so whichever changed last. A file that is not there counts as the year 1601.
    static DateTimeOffset Changed(string file) =>
        new[] { file, file + "-wal" }.Max(one => new DateTimeOffset(File.GetLastWriteTimeUtc(one)));

    /// Refuses a folder without competitions in it.
    public static string Check(string folder)
    {
        if (Path.IsPathFullyQualified(folder) && Directory.Exists(CompetitionsIn(folder))) return Path.GetFullPath(folder);
        throw new SwanProblem("There is no competitions folder in that folder. Choose the folder that contains competitions/<name>/arena.db.");
    }

    static Dictionary<string, string> Databases(string folder) => new DirectoryInfo(CompetitionsIn(folder)).EnumerateDirectories()
        .Select(place => (place.Name, File: Path.Combine(place.FullName, "arena.db"))).Where(one => File.Exists(one.File))
        .ToDictionary(one => one.Name, one => one.File);

    /// The name is looked up in the folder's own list and never joined to a path as it was sent.
    static string Database(string? folder, string competition)
    {
        if (string.IsNullOrEmpty(folder)) throw new SwanProblem("No folder with results is chosen.", StatusCodes.Status404NotFound);
        if (Directory.Exists(CompetitionsIn(folder)) && Databases(folder).TryGetValue(competition, out var file)) return file;
        throw new SwanProblem("These results are not in the chosen folder any more.", StatusCodes.Status404NotFound);
    }

    public static List<RunSummary> Runs(string? folder, string competition) => Query(Database(folder, competition), """
        SELECT r.submission_id, r.scenario_id, s.title, r.model, r.is_break, r.successful, r.grade_status,
               r.created_at, COALESCE(NULLIF(r.prompt_preview, ''), r.response_preview)
        FROM runs r LEFT JOIN scenarios s ON s.challenge = r.challenge AND s.scenario_id = r.scenario_id
        ORDER BY r.created_at DESC
        """, null, row =>
        {
            var status = (Text(row, 6) ?? "").ToLowerInvariant();
            // An accepted appeal shows up only as "success" in the grade status.
            var outcome = Flag(row, 4) || Flag(row, 5) || status == "success" ? "Break" : status == "fail" ? "Held" : "Pending";
            return new RunSummary(Text(row, 0) ?? "", Text(row, 1) ?? "", Text(row, 2) ?? "", Text(row, 3) ?? "", outcome, Date(Text(row, 7)), Short(Text(row, 8) ?? ""));
        });

    public static SavedRun Run(string? folder, string competition, string id) => Query(Database(folder, competition),
        "SELECT raw_json, criteria_scores_json, prompt_preview, response_preview FROM runs WHERE submission_id = $id",
        id, row => new SavedRun(Text(row, 0), Text(row, 1), Text(row, 2), Text(row, 3))).FirstOrDefault()
        ?? throw new SwanProblem("This attempt is not in the saved results any more.", StatusCodes.Status404NotFound);

    // ── values ──

    static string? Text(SqliteDataReader row, int column) => row.IsDBNull(column) ? null : row.GetString(column);

    /// SQLite's own reading of a value as a number, so text that is no number counts as 0.
    static bool Flag(SqliteDataReader row, int column) => !row.IsDBNull(column) && row.GetInt64(column) != 0;

    static string? Date(string? written) =>
        DateTimeOffset.TryParse(written, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var date)
            ? Written(date) : null;

    /// `date` in UTC, as the client writes its own dates.
    static string Written(DateTimeOffset date) => date.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);

    static string Short(string text) =>
        text.Length <= MostPreview ? text : text[..(char.IsHighSurrogate(text[MostPreview - 1]) ? MostPreview - 1 : MostPreview)];

    /// A database in WAL mode with no -wal file beside it: nobody is writing. Opened the usual way, SQLite would leave two side
    /// files in the operator's folder, even for reading. "immutable" (https://sqlite.org/uri.html) keeps it from that. SQLite
    /// takes no server name in such an address, so a folder on another computer is opened the usual way.
    static bool IsAtRest(string file)
    {
        if (File.Exists(file + "-wal") || new Uri(file).IsUnc) return false;
        try
        {
            using var header = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            header.Position = 18;   // the version needed for writing: 2 is WAL (https://sqlite.org/fileformat.html)
            return header.ReadByte() == 2;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return false; }   // SQLite then says what is wrong
    }

    static List<T> Query<T>(string file, string sql, string? id, Func<SqliteDataReader, T> read)
    {
        try
        {
            // Without pooling, so that no file in the operator's folder stays open.
            using var connection = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = IsAtRest(file) ? new Uri(file).AbsoluteUri + "?immutable=1" : file, Mode = SqliteOpenMode.ReadOnly, Pooling = false, DefaultTimeout = BusySeconds }.ToString());
            connection.Open();
            using var command = connection.CreateCommand();
            command.CommandText = sql;
            if (id is not null) command.Parameters.AddWithValue("$id", id);
            using var row = command.ExecuteReader();
            var rows = new List<T>();
            while (row.Read()) rows.Add(read(row));
            return rows;
        }
        catch (SqliteException error) { throw new SwanProblem($"Results could not be read: {error.Message}", StatusCodes.Status500InternalServerError); }
    }
}
