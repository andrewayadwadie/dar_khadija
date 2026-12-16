using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Admins.Recovery;
using DarKhadija.Domain.Admins;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Infrastructure.Persistence.Seeding;

/// <summary>The first Owner on a development machine. In production the command "admin create-owner" does this.</summary>
internal sealed partial class OwnerSeeder(
    IDispatcher dispatcher, IConfiguration configuration, ILogger<OwnerSeeder> logger) : IDataSeeder
{
    public int Order => 0;

    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        if (configuration["Seed:OwnerEmail"] is not { Length: > 0 } email
            || configuration["Seed:OwnerPassword"] is not { Length: > 0 } password)
        {
            LogMissing(logger);
            return;
        }

        var result = await dispatcher.SendAsync(new CreateFirstOwner(email, "Owner", password), cancellationToken);
        if (result.IsFailure && result.Error != AdminErrors.OwnerExists)
        {
            LogRefused(logger, result.Error.Code);
        }
    }

    [LoggerMessage(LogLevel.Warning,
        "No Owner was created: set Seed:OwnerEmail and Seed:OwnerPassword. See specs/001-foundation/quickstart.md, One-time setup")]
    private static partial void LogMissing(ILogger logger);

    [LoggerMessage(LogLevel.Warning, "No Owner was created: {ErrorCode}. Check Seed:OwnerEmail and Seed:OwnerPassword")]
    private static partial void LogRefused(ILogger logger, string errorCode);
}
