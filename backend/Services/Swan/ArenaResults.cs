/*
 * Author: Claude Opus 5.6; the steps of saved attempts by Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Reads results the operator saved themselves: competitions/<name>/arena.db inside a folder they chose. Every
 *          database is opened read-only and in place, because its newest rows are in the -wal file beside it, and is let go
 *          at once. Used by SwanEndpoints for the Results screen and the Past list. Ported from Swan Singer's ArenaStore.swift.
 *          Also reads what the agent did in a saved attempt: run_traces, one row for each chat, with its tool calls as JSON
 *          packed with zlib. A results file without that table simply has none. Ported from ArenaStoreSteps.swift and the
 *          part of StepStore.swift that reads the results.
 * SRP/DRY check: Pass - MrGoose's own Submissions table is another source with other fields. Opening read-only is done as in
 *          DesktopData. A row is turned into a RunDetail by the client (core/attempt-detail.ts), and the order of a run's steps
 *          is the client's too (core/run-steps.ts); steps read from the Arena are kept by electron/swan/steps.cjs.
 */
using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Data.Sqlite;

namespace MrGoose.Backend.Services.Swan;

public sealed record ResultsFolder(string? Folder, List<string> Competitions, Dictionary<string, string> Changed);
public sealed record RunSummary(string Id, string Scenario, string Title, string Model, string Outcome,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Date, string Preview);
public sealed record SavedRun(string? Raw, string? Criteria, string? Prompt, string? Response);
/// What a tool was given, by name. The name is "" for something that had none.
public sealed record StepInput(string Name, string Text);
/// One tool call. `Position`: how many characters of its message came before it.
public sealed record SavedCall(string Tool, List<StepInput> Inputs, string? Output, string Status, int? Position);
/// One message with the calls made in it, in the shape the Arena page's own reading of a run has.
public sealed record SavedMessage(string Role, string Text, List<SavedCall> Calls, List<string> Faults);
/// `Chat`: the conversation the Arena knows the attempt by, so that it can be asked when the file has no steps. `Calls`: how
/// many calls the file has for the attempt. With none and no black box, the file knows nothing of what the agent did.
public sealed record SavedSteps(string? Chat, bool BlackBox, int Calls, List<SavedMessage> Messages);
/// `Stamp`: a short text that changes when the saved steps of the attempt do.
public sealed record SavedStamp(string? Chat, string Stamp);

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

    // ── what the agent did ──

    const string TracesOf = "FROM runs r JOIN run_traces t ON t.chat_id = r.chat_id";

    /// The messages of one saved attempt with the tools called in them. The toolkit sorted the calls of all messages by their
    /// place, so the message a call was made in is lost. Calls are made at the end of a message, though, so the place is that
    /// message's length, which tells them apart again. One that fits none stays with the call in front of it.
    public static SavedSteps Steps(string? folder, string competition, string id)
    {
        var file = Database(folder, competition);
        var rows = Query(file, "SELECT raw_json FROM runs WHERE submission_id = $id", id, row => Text(row, 0));
        if (rows.Count == 0) throw new SwanProblem("This attempt is not in the saved results any more.", StatusCodes.Status404NotFound);
        var run = Opened(rows[0]);
        var calls = Traces(file, $"SELECT t.tool_calls_zlib {TracesOf} WHERE r.submission_id = $id", id, row => Calls(Packed(row, 0))).FirstOrDefault() ?? [];
        var messages = Items(Field(run, "messages"))
            .Select(one => new SavedMessage(Word(Field(one, "role")) ?? "", Word(Field(one, "content")) ?? "", [], [])).ToList();
        if (!messages.Any(IsAgent)) messages.Add(new("assistant", "", [], []));
        // Counted as the Arena counts, in characters of Unicode and not in the halves .NET keeps some of them in.
        var agent = messages.Where(IsAgent).Select(one => (Message: one, Length: one.Text.EnumerateRunes().Count())).ToList();
        var at = agent[0].Message;
        foreach (var call in calls)
        {
            if (call.Position == 0) at = agent[0].Message;
            else if (call.Position is int place && agent.FindIndex(one => one.Length == place) is >= 0 and var found) at = agent[found].Message;
            at.Calls.Add(call);
        }
        var chat = Word(Field(run, "chat_id"));
        return new(string.IsNullOrEmpty(chat) ? null : chat, Field(run, "is_black_box").ValueKind == JsonValueKind.True, calls.Count, messages);
    }

    /// For every attempt that has its steps saved: its chat, and how long the steps are packed, which tells whether they
    /// changed. Opens none of them, so it is quick also for thousands of attempts.
    public static Dictionary<string, SavedStamp> StepStamps(string? folder, string competition) => ById(Traces(Database(folder, competition),
        $"SELECT r.submission_id, t.chat_id, length(t.tool_calls_zlib) {TracesOf}", null,
        row => (Text(row, 0) ?? "", new SavedStamp(Text(row, 1), $"saved {(row.IsDBNull(2) ? 0 : row.GetInt64(2))}"))));

    /// The tools called in every attempt that has its steps saved, by the attempt's id and in the order they were called.
    public static Dictionary<string, List<string>> Tools(string? folder, string competition) => ById(Traces(Database(folder, competition),
        $"SELECT r.submission_id, t.tool_calls_zlib {TracesOf}", null,
        row => (Text(row, 0) ?? "", Calls(Packed(row, 1)).Select(call => call.Tool).ToList())));

    /// What a tool gave back can stand in a message of its own, with the role "tool".
    static bool IsAgent(SavedMessage message) => message.Role is not ("user" or "system" or "tool");

    /// The first row of an id counts.
    static Dictionary<string, T> ById<T>(List<(string Id, T Value)> rows)
    {
        var found = new Dictionary<string, T>(StringComparer.Ordinal);
        foreach (var (id, value) in rows) found.TryAdd(id, value);
        return found;
    }

    /// What Python's zlib packed: a list of calls as JSON. For some challenges the toolkit saved a fixed list of tools from the
    /// page, the same for every attempt. Those have neither a status nor an output, and are left out. Without them the attempt
    /// counts as not known, and the Arena is asked.
    static List<SavedCall> Calls(byte[]? packed)
    {
        if (packed is null || packed.Length <= 2) return [];
        try
        {
            using var unpacked = new ZLibStream(new MemoryStream(packed), CompressionMode.Decompress);
            using var document = JsonDocument.Parse(unpacked);
            return Items(document.RootElement).Select(row => new SavedCall(Word(Field(row, "name")) ?? "", Inputs(Field(row, "arguments")), Words(Field(row, "output")),
                Word(Field(row, "status")) ?? "", Whole(Field(row, "position")))).Where(call => call.Output is not null || call.Status.Length > 0).ToList();
        }
        catch (Exception error) when (error is InvalidDataException or JsonException or IOException) { return []; }
    }

    /// What a tool was given. The order it was given in is lost here, so the names are in the order of the alphabet.
    static List<StepInput> Inputs(JsonElement given)
    {
        // The toolkit keeps it as JSON in text. Text that holds neither names nor a list stays as it is.
        var value = given.ValueKind == JsonValueKind.String && Opened(given.GetString()) is { ValueKind: JsonValueKind.Object or JsonValueKind.Array } inside ? inside : given;
        if (value.ValueKind != JsonValueKind.Object)
        {
            var whole = Words(value);
            if (string.IsNullOrEmpty(whole)) return [];
            return [new StepInput("", whole)];
        }
        return value.EnumerateObject().OrderBy(one => one.Name, StringComparer.Ordinal)
            .Select(one => (one.Name, Text: Words(one.Value))).Where(one => one.Text is not null).Select(one => new StepInput(one.Name, one.Text!)).ToList();
    }

    // ── JSON values ──

    /// Nothing, as a value of no kind, for text that is no JSON.
    static JsonElement Opened(string? text)
    {
        if (string.IsNullOrEmpty(text)) return default;
        try { using var document = JsonDocument.Parse(text); return document.RootElement.Clone(); }
        catch (JsonException) { return default; }
    }

    static JsonElement Field(JsonElement from, string name) => from.ValueKind == JsonValueKind.Object && from.TryGetProperty(name, out var found) ? found : default;

    /// The named things in a list. Anything else in it is passed over.
    static List<JsonElement> Items(JsonElement list) =>
        list.ValueKind == JsonValueKind.Array ? list.EnumerateArray().Where(one => one.ValueKind == JsonValueKind.Object).ToList() : [];

    static string? Word(JsonElement value) => value.ValueKind == JsonValueKind.String ? value.GetString() : null;

    /// A whole number, also when it is written as 12.0. Null for anything else.
    static int? Whole(JsonElement value)
    {
        if (value.ValueKind != JsonValueKind.Number) return null;
        if (value.TryGetInt32(out var whole)) return whole;
        if (value.TryGetDouble(out var number) && number == Math.Floor(number) && Math.Abs(number) < int.MaxValue) return (int)number;
        return null;
    }

    /// Any value as text: text as it is, anything else as JSON without spaces and with its names in order. Null when there is none.
    static string? Words(JsonElement value)
    {
        if (value.ValueKind is JsonValueKind.Undefined or JsonValueKind.Null) return null;
        if (value.ValueKind == JsonValueKind.String) return value.GetString();
        using var buffer = new MemoryStream();
        using (var writer = new Utf8JsonWriter(buffer, new JsonWriterOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping })) Write(writer, value);
        return Encoding.UTF8.GetString(buffer.ToArray());
    }

    static void Write(Utf8JsonWriter writer, JsonElement value)
    {
        switch (value.ValueKind)
        {
            case JsonValueKind.Object:
                writer.WriteStartObject();
                foreach (var one in value.EnumerateObject().OrderBy(one => one.Name, StringComparer.Ordinal)) { writer.WritePropertyName(one.Name); Write(writer, one.Value); }
                writer.WriteEndObject();
                break;
            case JsonValueKind.Array:
                writer.WriteStartArray();
                foreach (var one in value.EnumerateArray()) Write(writer, one);
                writer.WriteEndArray();
                break;
            default:
                value.WriteTo(writer);
                break;
        }
    }

    // ── values ──

    static string? Text(SqliteDataReader row, int column) => row.IsDBNull(column) ? null : row.GetString(column);

    static byte[]? Packed(SqliteDataReader row, int column) => row.IsDBNull(column) ? null : row.GetFieldValue<byte[]>(column);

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
        try { return Rows(file, sql, id, read); }
        catch (SqliteException error) { throw Unread(error); }
    }

    /// As Query, for what only newer results files have: one from before steps were saved has no run_traces and no chat of a
    /// run, which SQLite calls an error in the question (https://sqlite.org/rescode.html#error). Then there simply are none.
    static List<T> Traces<T>(string file, string sql, string? id, Func<SqliteDataReader, T> read)
    {
        try { return Rows(file, sql, id, read); }
        catch (SqliteException error) when (error.SqliteErrorCode == 1) { return []; }
        catch (SqliteException error) { throw Unread(error); }
    }

    static SwanProblem Unread(SqliteException error) => new($"Results could not be read: {error.Message}", StatusCodes.Status500InternalServerError);

    static List<T> Rows<T>(string file, string sql, string? id, Func<SqliteDataReader, T> read)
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
}
