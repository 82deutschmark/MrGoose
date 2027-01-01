/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Swan Singer layout's endpoints under /api/swan, after client/src/app/swan/contracts/backend.ts: respelling,
 *          Google's free translating, saved results read-only, a site's files, and the files of the Library's sources. A
 *          refusal is { problem }, a sentence for the operator.
 * SRP/DRY check: Pass - addresses and answers only; the work is in Services/Swan. The token and origin check in Program.cs
 *          covers these as it covers every other endpoint. The chosen results folder is a row of the existing Settings table.
 */
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using MrGoose.Backend.Data;
using MrGoose.Backend.Services.Swan;

namespace MrGoose.Backend;

public static class SwanEndpoints
{
    const string ResultsKey = "Swan.ResultsFolder";
    const int MostSiteJson = 130_000_000;   // the texts of a site just under its limit, with what JSON adds

    public sealed record ResultsChoice(string? Folder);

    public static void MapSwan(this WebApplication app)
    {
        var swan = app.MapGroup("/api/swan").AddEndpointFilter(AnswerProblems);

        swan.MapPost("/respell", async (HttpContext context) =>
        {
            var request = await Body<RespellRequest>(context);
            return Results.Ok(new { results = await Task.Run(() => Respeller.RespellMany(request, context.RequestAborted)) });
        });
        swan.MapPost("/google", async (HttpContext context) =>
            Results.Ok(await SwanGoogle.Ask(await Body<GoogleRequest>(context), context.RequestAborted)));

        // ---- saved results, read-only ----
        swan.MapGet("/results", async (MrGooseDb db) => Results.Ok(ArenaResults.List(await Chosen(db))));
        swan.MapPut("/results", async (HttpContext context, MrGooseDb db) =>
        {
            var folder = (await Body<ResultsChoice>(context)).Folder;
            folder = string.IsNullOrEmpty(folder) ? null : ArenaResults.Check(folder);
            var row = await db.Settings.FindAsync(ResultsKey);
            if (folder is null) { if (row is not null) db.Settings.Remove(row); }
            else if (row is null) db.Settings.Add(new AppSetting { Key = ResultsKey, Value = folder });
            else row.Value = folder;
            await db.SaveChangesAsync();
            return Results.Ok(ArenaResults.List(folder));
        });
        swan.MapGet("/results/{competition}/runs", async (string competition, MrGooseDb db) =>
            Results.Ok(new { runs = ArenaResults.Runs(await Chosen(db), competition) }));
        swan.MapGet("/results/{competition}/runs/{id}", async (string competition, string id, MrGooseDb db) =>
            Results.Ok(ArenaResults.Run(await Chosen(db), competition, id)));
        // what the agent did in one saved run, when each run's steps were saved, and the tools of each run (31-Dec-2026)
        swan.MapGet("/results/{competition}/runs/{id}/steps", async (string competition, string id, MrGooseDb db) =>
            Results.Ok(ArenaResults.Steps(await Chosen(db), competition, id)));
        swan.MapGet("/results/{competition}/steps", async (string competition, MrGooseDb db) =>
            Results.Ok(new { stamps = ArenaResults.StepStamps(await Chosen(db), competition) }));
        swan.MapGet("/results/{competition}/tools", async (string competition, MrGooseDb db) =>
            Results.Ok(new { tools = ArenaResults.Tools(await Chosen(db), competition) }));

        // ---- sites ----
        swan.MapPost("/sites/read", async (HttpContext context, IConfiguration settings) =>
        {
            var request = await Body<ReadSiteRequest>(context);
            return Results.Ok(await Task.Run(() => new SiteFiles(SwanFolder.From(settings)).Read(request, context.RequestAborted)));
        });
        swan.MapPost("/sites/pack", async (HttpContext context, IConfiguration settings) =>
        {
            var request = await Body<PackSiteRequest>(context);
            return Results.Ok(await Task.Run(() => new SiteFiles(SwanFolder.From(settings)).Pack(request, context.RequestAborted)));
        }).WithMetadata(new RequestSizeLimitAttribute(MostSiteJson));
        swan.MapGet("/blobs/{mark}", (string mark, HttpContext context, IConfiguration settings) =>
        {
            var place = SwanFolder.From(settings).Blob(mark) ?? throw new SwanProblem("This file is gone from the library’s folder. Add it again.", StatusCodes.Status404NotFound);
            context.Response.Headers.XContentTypeOptions = "nosniff";
            return Results.File(place, BlobType.Of(place));
        });

        // ---- sources ----
        swan.MapPost("/sources", async (HttpContext context, IConfiguration settings) =>
        {
            var request = await Body<AddSourcesRequest>(context);
            return Results.Ok(new { sources = await Task.Run(() => new SwanSources(SwanFolder.From(settings)).Add(request, context.RequestAborted)) });
        });
        swan.MapGet("/sources/{file}/text", async (string file, IConfiguration settings) =>
            Results.Ok(new { text = await Task.Run(() => new SwanSources(SwanFolder.From(settings)).Text(file)) }));
        swan.MapDelete("/sources/{file}", (string file, IConfiguration settings) =>
            Results.Ok(new { removed = new SwanSources(SwanFolder.From(settings)).Remove(file) }));
        swan.MapPost("/sources/{file}/restore", (string file, IConfiguration settings) =>
            Results.Ok(new { file = new SwanSources(SwanFolder.From(settings)).Restore(file) }));
        swan.MapSwanNotes(Body<NoteFilesRequest>, Body<NoteTextRequest>, Body<NoteForgetRequest>, Body<NoteSearchRequest>);   // research notes: SwanNotesEndpoints.cs
    }

    static async Task<string?> Chosen(MrGooseDb db) => (await db.Settings.FindAsync(ResultsKey))?.Value;

    /// Read here and not by the framework, which answers a broken body without a sentence.
    static async Task<T> Body<T>(HttpContext context) where T : class
    {
        try { return await context.Request.ReadFromJsonAsync<T>(context.RequestAborted) ?? throw new SwanProblem("The request was empty."); }
        catch (BadHttpRequestException error) when (error.StatusCode == StatusCodes.Status413PayloadTooLarge)
        { throw new SwanProblem("This is too much to send at once.", StatusCodes.Status413PayloadTooLarge); }
        catch (Exception error) when (error is JsonException or InvalidOperationException) { throw new SwanProblem("The request could not be read."); }
    }

    static async ValueTask<object?> AnswerProblems(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var stop = context.HttpContext.RequestAborted;
        try { return await next(context); }
        catch (SwanProblem problem) { return Results.Json(new { problem = problem.Message }, statusCode: problem.Status); }
        catch (OperationCanceledException) when (stop.IsCancellationRequested) { return Results.StatusCode(StatusCodes.Status499ClientClosedRequest); }
        catch (Exception error)
        {
            // Without the message: it can hold the operator's text or a path.
            context.HttpContext.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("Swan").LogError("{Path} failed with {Kind}", context.HttpContext.GetEndpoint()?.DisplayName, error.GetType().Name);
            return Results.Json(new { problem = "This could not be done. Try again, or start MrGoose again." }, statusCode: StatusCodes.Status500InternalServerError);
        }
    }
}
