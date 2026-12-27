/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Asks Google's free, unofficial translating service for one piece of text in one language, for a click on "Ask Google"
 *          on Scripts. No key and no cost. The address is fixed here; it is the `endpoint` in client/public/engine/dash-engine.js.
 *          Ported from the request in Swan Singer's Translator.swift.
 * SRP/DRY check: Pass - splitting, reading the answer and joining are the client's. This has a client of its own, because the
 *          shared one follows redirects and writes addresses to the log.
 */
using System.Net;
using System.Text;
using System.Text.RegularExpressions;

namespace MrGoose.Backend.Services.Swan;

public sealed record GoogleRequest(string? Text, string? Code);
public sealed record GoogleResult(int Status, string Body);

public static partial class SwanGoogle
{
    const string Address = "https://translate.googleapis.com/translate_a/single";
    const int MostCharacters = 50_000;

    static readonly HttpClient Client = new(new SocketsHttpHandler
    {
        AllowAutoRedirect = false,   // it sends blocked visitors to a "Sorry" page
        UseCookies = false,
        PooledConnectionLifetime = TimeSpan.FromMinutes(10),
    }) { Timeout = TimeSpan.FromSeconds(20), MaxResponseContentBufferSize = 4_000_000 };

    [GeneratedRegex(@"^[A-Za-z0-9-]{1,12}\z")] private static partial Regex LanguageCode();

    public static async Task<GoogleResult> Ask(GoogleRequest request, CancellationToken stop)
    {
        if (request.Text is not { Length: > 0 and <= MostCharacters } text) throw new SwanProblem("Google takes 1 to 50,000 characters at once.");
        if (request.Code is not { } code || !LanguageCode().IsMatch(code)) throw new SwanProblem("This language is not in the app.");
        try
        {
            // In the body, not the address, so the text stays out of logs that record addresses.
            using var body = new StringContent("q=" + Uri.EscapeDataString(text), Encoding.UTF8, "application/x-www-form-urlencoded");
            using var answer = await Client.PostAsync($"{Address}?client=gtx&sl=auto&tl={code}&dt=t", body, stop);
            return new((int)answer.StatusCode, answer.StatusCode == HttpStatusCode.OK ? Encoding.UTF8.GetString(await answer.Content.ReadAsByteArrayAsync(stop)) : "");
        }
        catch (Exception error) when (error is HttpRequestException or TaskCanceledException && !stop.IsCancellationRequested)
        { throw new SwanProblem("Google Translate could not be reached. Try again later.", StatusCodes.Status502BadGateway); }
    }
}
