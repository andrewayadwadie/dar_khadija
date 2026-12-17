using DarKhadija.Domain.ValueObjects;
using Microsoft.Net.Http.Headers;

namespace DarKhadija.Api.Endpoints;

/// <summary>The language of a public answer: ?lang= first, then Accept-Language, then Arabic.</summary>
internal static class RequestLanguage
{
    public static Language Language(this HttpContext context)
    {
        // A cache between the API and the caller must keep one copy per language.
        context.Response.Headers.Append(HeaderNames.Vary, HeaderNames.AcceptLanguage);

        if (Find(context.Request.Query["lang"].ToString()) is { } chosen)
        {
            return chosen;
        }

        return context.Request.GetTypedHeaders().AcceptLanguage
            .Where(language => language.Quality is not 0)
            .OrderByDescending(language => language.Quality ?? 1)
            .Select(language => Find(language.Value.ToString()))
            .FirstOrDefault(language => language is not null) ?? Domain.ValueObjects.Language.Ar;
    }

    /// <summary>Both "en" and "en-GB" are English. Null for any other language.</summary>
    private static Language? Find(string tag) => tag.Split('-')[0].ToUpperInvariant() switch
    {
        "AR" => Domain.ValueObjects.Language.Ar,
        "EN" => Domain.ValueObjects.Language.En,
        _ => null,
    };
}
