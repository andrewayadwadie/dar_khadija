using DarKhadija.Application.Abstractions;

namespace DarKhadija.Infrastructure.Contact;

/// <summary>Development only: knows the token that Cloudflare's test keys give to the page, and asks nobody.</summary>
internal sealed class LocalHumanVerifier : IHumanVerifier
{
    private const string TestToken = "XXXX.DUMMY.TOKEN.XXXX";

    public Task<HumanCheck> CheckAsync(string? token, CancellationToken cancellationToken) => Task.FromResult(
        string.IsNullOrWhiteSpace(token) ? HumanCheck.Unavailable
        : token == TestToken ? HumanCheck.Passed
        : HumanCheck.Failed);
}
