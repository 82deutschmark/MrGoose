/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The endpoints of the research notes under /api/swan/notes, after client/src/app/swan/contracts/backend.ts: which
 *          files of the chosen folder may be notes, the text of one, taking notes out of what is kept for searching, and
 *          the search. Nothing here changes a file of the operator's.
 * SRP/DRY check: Pass - addresses and answers only; the work is Services/Swan/ResearchNotes and NotesCache. The routes are
 *          added to SwanEndpoints' own group, so its token check and its way of answering a refusal cover them, and the
 *          bodies are read by its reader, which MapSwan hands over.
 */
using MrGoose.Backend.Services.Swan;

namespace MrGoose.Backend;

public static class SwanNotesEndpoints
{
    /// `swan` is the group of /api/swan. Each reader is SwanEndpoints' Body for that request.
    public static void MapSwanNotes(this RouteGroupBuilder swan,
        Func<HttpContext, Task<NoteFilesRequest>> files, Func<HttpContext, Task<NoteTextRequest>> text,
        Func<HttpContext, Task<NoteForgetRequest>> forget, Func<HttpContext, Task<NoteSearchRequest>> search)
    {
        swan.MapPost("/notes/files", async (HttpContext context, IConfiguration settings) =>
        {
            var request = await files(context);
            return Results.Ok(await Task.Run(() => Notes(settings).Files(request, context.RequestAborted)));
        });
        // A PDF of a hundred megabytes takes a while, so away from the thread that answers.
        swan.MapPost("/notes/text", async (HttpContext context, IConfiguration settings) =>
        {
            var request = await text(context);
            return Results.Ok(await Task.Run(() => Notes(settings).Text(request)));
        });
        swan.MapPost("/notes/forget", async (HttpContext context, IConfiguration settings) =>
        {
            var request = await forget(context);
            return Results.Ok(new { gone = await Task.Run(() => Notes(settings).Forget(request)) });
        });
        swan.MapPost("/notes/search", async (HttpContext context, IConfiguration settings) =>
        {
            var request = await search(context);
            return Results.Ok(new { hits = await Task.Run(() => Notes(settings).Search(request)) });
        });
    }

    static ResearchNotes Notes(IConfiguration settings) => new(new NotesCache(SwanFolder.From(settings).NotesCache));
}
