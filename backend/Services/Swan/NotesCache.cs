/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The texts of the research notes, kept so that they can be searched and shown without reading every file again:
 *          one file, data/swan/notes-cache.db, with the table Swan Singer searches (FTS5 over title, path and body). It is a
 *          copy and nothing more. Every text in it was read from a file of the operator's own and can be read again, so a
 *          cache that is damaged, or of a layout this version does not know, is thrown away and begun anew. It is not
 *          MrGoose's database and shares nothing with it. Ported from the notes' part of Swan Singer's WorkbenchStore.swift.
 * SRP/DRY check: Pass - keeps and searches texts. Walking the folder and reading a file is ResearchNotes; which notes there
 *          are, what they name and what was filed for them is the client's workbench document.
 */
using Microsoft.Data.Sqlite;

namespace MrGoose.Backend.Services.Swan;

/// A note that a search found, and the words around the first hit.
public sealed record NoteHit(string Id, string Glimpse);

public sealed class NotesCache(string file)
{
    /// Goes up when the tables change. A cache with another number is begun anew.
    const int Layout = 1;
    const int BusySeconds = 5;
    const string Tables = """
        DROP TABLE IF EXISTS note_texts;
        DROP TABLE IF EXISTS notes;
        CREATE TABLE notes(number INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE COLLATE NOCASE, changed TEXT NOT NULL);
        CREATE VIRTUAL TABLE note_texts USING fts5(title, path, body, tokenize = 'unicode61 remove_diacritics 2');
        """;
    const string Trouble = "The app could not keep the texts of your notes for searching. Look whether the disk is full, then read the notes again.";
    /// One at a time. The calls are short, and the file is this app's alone.
    static readonly Lock Turn = new();

    /// When each note with a kept text was last changed, by id. A file with another date has to be read again.
    public Dictionary<string, string> Stamps() => Work(db =>
    {
        var found = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        using var command = Command(db, null, "SELECT id, changed FROM notes");
        using var row = command.ExecuteReader();
        while (row.Read()) found[row.GetString(0)] = row.GetString(1);
        return found;
    });

    /// The kept text of a note, when it was read from the file as it is now. Null when it has to be read.
    public (string Title, string Body)? Find(string id, string changed) => Work(db =>
    {
        using var command = Command(db, null, "SELECT t.title, t.body FROM note_texts t JOIN notes n ON n.number = t.rowid WHERE n.id = $id AND n.changed = $changed",
            ("$id", id), ("$changed", changed));
        using var row = command.ExecuteReader();
        return row.Read() ? (row.GetString(0), row.GetString(1)) : ((string, string)?)null;
    });

    /// `path` is the note's place in the research folder, which a search also looks through.
    public void Keep(string id, string path, string changed, string title, string body) => Work(db =>
    {
        using var all = db.BeginTransaction();
        // The number stays the same when the note is there already. Its text is kept under that number.
        Run(db, all, "INSERT INTO notes(id, changed) VALUES($id, $changed) ON CONFLICT(id) DO UPDATE SET changed = excluded.changed", ("$id", id), ("$changed", changed));
        Run(db, all, "INSERT OR REPLACE INTO note_texts(rowid, title, path, body) SELECT number, $title, $path, $body FROM notes WHERE id = $id",
            ("$id", id), ("$title", title), ("$path", path), ("$body", body));
        all.Commit();
        return true;
    });

    /// Takes these notes out. Says how many were there.
    public int Forget(IReadOnlyCollection<string> ids) => ids.Count == 0 ? 0 : Work(db => Remove(db, ids));

    /// Takes out every note that does not stand in this folder. `folder` is a full path without a separator at its end.
    public int ForgetOutside(string folder) => Work(db =>
    {
        var start = folder.EndsWith(Path.DirectorySeparatorChar) ? folder : folder + Path.DirectorySeparatorChar;
        var ids = new List<string>();
        using (var command = Command(db, null, "SELECT id FROM notes"))
        using (var row = command.ExecuteReader())
            while (row.Read()) if (!row.GetString(0).StartsWith(start, StringComparison.OrdinalIgnoreCase)) ids.Add(row.GetString(0));
        return Remove(db, ids);
    });

    /// Takes out all of them, and the file with them, so that no text stays behind on the disk. Says how many were there.
    public int Clear()
    {
        lock (Turn)
        {
            if (!File.Exists(file)) return 0;
            int count;
            try { using var db = Open(); count = (int)Number(db, "SELECT count(*) FROM notes"); }
            catch (SqliteException) { count = 0; }
            if (!Discard()) throw new SwanProblem(Trouble, StatusCodes.Status500InternalServerError);
            return count;
        }
    }

    /// The notes with every one of these words, or with words that begin like them, best first. The title counts most, then
    /// the path. Nothing for a search without words.
    public List<NoteHit> Search(string query, int most)
    {
        // Each word in quotes, so that none is taken for one of the search's own signs, such as OR or a bracket. A word without
        // a letter or a digit is no word to the index.
        var words = query.Replace('\0', ' ').Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)
            .Where(word => word.Any(char.IsLetterOrDigit)).Select(word => $"\"{word.Replace("\"", "\"\"")}\"*").ToList();
        if (words.Count == 0) return [];
        return Work(db =>
        {
            var hits = new List<NoteHit>();
            using var command = Command(db, null, """
                SELECT n.id, snippet(note_texts, 2, '', '', '…', 24) FROM note_texts JOIN notes n ON n.number = note_texts.rowid
                WHERE note_texts MATCH $words ORDER BY bm25(note_texts, 10, 5, 1), note_texts.path LIMIT $most
                """, ("$words", string.Join(' ', words)), ("$most", most));
            using var row = command.ExecuteReader();
            while (row.Read()) hits.Add(new(row.GetString(0), string.Join(' ', row.GetString(1).Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))));
            return hits;
        });
    }

    // ── the file ──

    static int Remove(SqliteConnection db, IReadOnlyCollection<string> ids)
    {
        using var all = db.BeginTransaction();
        var gone = 0;
        foreach (var id in ids)
        {
            Run(db, all, "DELETE FROM note_texts WHERE rowid = (SELECT number FROM notes WHERE id = $id)", ("$id", id));
            gone += Run(db, all, "DELETE FROM notes WHERE id = $id", ("$id", id));
        }
        all.Commit();
        return gone;
    }

    /// A damaged cache is thrown away and the work tried once more on a new one. Nothing in it is the only copy.
    T Work<T>(Func<SqliteConnection, T> work)
    {
        lock (Turn)
        {
            try
            {
                try { using var db = Open(); return work(db); }
                catch (SqliteException error) when (IsDamage(error))
                {
                    // Only here, where the file is let go of: a filter would still find it open.
                    if (!Discard()) throw;
                    using var db = Open();
                    return work(db);
                }
            }
            catch (Exception error) when (error is SqliteException or IOException or UnauthorizedAccessException)
            { throw new SwanProblem(Trouble, StatusCodes.Status500InternalServerError); }
        }
    }

    /// Not a database, broken inside, or without the tables: SQLite's codes 26, 11 and 1. A full disk or a file that is
    /// held by somebody is another matter, and throwing the cache away would not help.
    static bool IsDamage(SqliteException error) => error.SqliteErrorCode is 26 or 11 or 1;

    SqliteConnection Open()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(file)!);
        var db = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = file, Pooling = false, DefaultTimeout = BusySeconds }.ToString());
        try
        {
            db.Open();
            if (Number(db, "PRAGMA user_version") != Layout)
            {
                using var all = db.BeginTransaction();
                Run(db, all, Tables);
                Run(db, all, $"PRAGMA user_version = {Layout}");
                all.Commit();
            }
            return db;
        }
        catch { db.Dispose(); throw; }
    }

    /// False when the file is still there afterwards.
    bool Discard()
    {
        try
        {
            foreach (var one in new[] { file, file + "-journal", file + "-wal", file + "-shm" }) File.Delete(one);
            return true;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return false; }
    }

    static long Number(SqliteConnection db, string sql)
    {
        using var command = Command(db, null, sql);
        return command.ExecuteScalar() is long number ? number : 0;
    }

    static int Run(SqliteConnection db, SqliteTransaction? all, string sql, params (string Name, object Value)[] values)
    {
        using var command = Command(db, all, sql, values);
        return command.ExecuteNonQuery();
    }

    static SqliteCommand Command(SqliteConnection db, SqliteTransaction? all, string sql, params (string Name, object Value)[] values)
    {
        var command = db.CreateCommand();
        (command.CommandText, command.Transaction) = (sql, all);
        foreach (var (name, value) in values) command.Parameters.AddWithValue(name, value);
        return command;
    }
}
