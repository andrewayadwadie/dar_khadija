using Microsoft.Extensions.Configuration;

namespace DarKhadija.Infrastructure.Problems;

/// <summary>The Problems section, checked when the API starts (016).</summary>
internal sealed class ProblemSettings
{
    public ProblemSettings(IConfiguration configuration)
    {
        var settings = configuration.GetSection("Problems");
        Release = settings[nameof(Release)] is { Length: > 0 } release ? release : "unknown";
        if (settings[nameof(Dsn)] is not { Length: > 0 } dsn)
        {
            return;
        }

        Dsn = Uri.TryCreate(dsn, UriKind.Absolute, out var address)
            && address is { Scheme: "http" or "https", UserInfo.Length: > 0, AbsolutePath.Length: > 1 }
                ? dsn
                : throw new InvalidOperationException("Problems:Dsn must be the DSN that GlitchTip shows for the project, such as https://key@errors.example.com/1.");
    }

    /// <summary>GlitchTip's address with the key of the project. Null: problems are only in the log.</summary>
    public string? Dsn { get; }

    /// <summary>The commit that is running.</summary>
    public string Release { get; }
}
