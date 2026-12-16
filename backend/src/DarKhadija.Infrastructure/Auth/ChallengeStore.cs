using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;
using Microsoft.AspNetCore.WebUtilities;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.Auth;

/// <summary>
/// Keeps open sign-in steps in Redis. While Redis is down its exceptions become SERVICE_UNAVAILABLE:
/// nobody with an open step can continue, but signed-in admins are not affected.
/// </summary>
internal sealed class ChallengeStore(IConnectionMultiplexer redis) : IChallengeStore
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(5);

    public async Task<string> IssueAsync(Challenge challenge, CancellationToken cancellationToken)
    {
        var token = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
        await redis.GetDatabase().StringSetAsync(KeyOf(token), JsonSerializer.Serialize(challenge), Lifetime)
            .WaitAsync(cancellationToken);
        return token;
    }

    public async Task<Result<Challenge>> FindAsync(string token, ChallengeStep step, CancellationToken cancellationToken)
    {
        string? json = await redis.GetDatabase().StringGetAsync(KeyOf(token)).WaitAsync(cancellationToken);
        return json is not null && JsonSerializer.Deserialize<Challenge>(json) is { } challenge && challenge.Step == step
            ? challenge
            : AdminErrors.ChallengeExpired;
    }

    /// <summary>Redis deletes a key for exactly one of two requests at the same moment.</summary>
    public async Task<Result<bool>> CompleteAsync(string token, CancellationToken cancellationToken) =>
        await redis.GetDatabase().KeyDeleteAsync(KeyOf(token)).WaitAsync(cancellationToken)
            ? true
            : AdminErrors.ChallengeExpired;

    private static RedisKey KeyOf(string token) =>
        $"dk:sign-in-step:{Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)))}";
}
