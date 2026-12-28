using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Admins.Recovery;
using DarKhadija.Application.Catalog.Products;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;

namespace DarKhadija.Api.Commands;

/// <summary>
/// For whoever can log in to the server: the first Owner, the way back in for an Owner who cannot sign in, and
/// the words shoppers find products by, once after the update that adds them (008). The scripts in infra/ use the last
/// two (016): the tables before a release, and whether the closed shop may be opened.
/// No endpoint offers any of this. Passwords are asked for and never taken from arguments, which other users
/// of the server could read.
/// </summary>
internal static class AdminCommands
{
    private const int Failed = 1;

    private const int WrongUse = 2;

    private const string Usage =
        """
        admin create-owner                     Creates the first Owner. Uses Seed:OwnerEmail, Seed:OwnerName
                                               and Seed:OwnerPassword when they are set, and asks otherwise.
        admin reset-password --email <email>   Sets a temporary password and ends every session.
        admin disable-2fa --email <email>      Turns off two-factor sign-in and ends every session.
        admin rebuild-search                   Rebuilds the words every product is found by.
        admin migrate                          Brings the tables up to this version. Needs a login that may change them.
        admin can-open                         Says what still speaks against opening the shop. Fails when something does.
        """;

    /// <summary>They also appear in the public log of the workflow, so nothing about the server may stand in them.</summary>
    private static readonly Dictionary<OpeningObstacle, string> Obstacles = new()
    {
        [OpeningObstacle.MessagesGoToMailbox] =
            "Codes and messages go to the shop's test mailbox. Customers get them only with WhatsApp:Mode Meta.",
        [OpeningObstacle.PicturesOnServer] =
            "Pictures are kept on the server's disk, where nobody sees them. Set Storage:Provider to R2.",
        [OpeningObstacle.PrivacyPageMissing] = "The privacy page is not published. Dashboard, Settings, Pages.",
        [OpeningObstacle.TermsPageMissing] = "The terms are not published. Dashboard, Settings, Pages.",
    };

    /// <param name="args">Without the word "admin".</param>
    public static async Task<int> RunAsync(
        IServiceProvider services, string[] args, AdminConsole console, CancellationToken cancellationToken = default)
    {
        await using var scope = services.CreateAsyncScope();
        var dispatcher = scope.ServiceProvider.GetRequiredService<IDispatcher>();

        switch (args)
        {
            case ["create-owner"]:
                var owner = new CreateFirstOwner(
                    Setting("Seed:OwnerEmail") ?? console.Ask("Email") ?? "",
                    Setting("Seed:OwnerName") ?? console.Ask("Full name") ?? "",
                    Setting("Seed:OwnerPassword") ?? console.AskSecret("Password") ?? "");
                return Report(
                    await dispatcher.SendAsync(owner, cancellationToken), "The Owner can sign in now.");

            case ["reset-password", "--email", var email]:
                var password = console.AskSecret("Temporary password") ?? "";
                return Report(
                    await dispatcher.SendAsync(new ResetPasswordFromServer(email, password), cancellationToken),
                    "Password reset. It must be changed at the next sign-in.");

            case ["disable-2fa", "--email", var email]:
                return Report(
                    await dispatcher.SendAsync(new DisableTwoFactorFromServer(email), cancellationToken),
                    "Two-factor sign-in is off. The next sign-in needs only the password.");

            case ["rebuild-search"]:
                var rebuilt = await dispatcher.RebuildSearchAsync(cancellationToken);
                return Report(
                    rebuilt.IsSuccess ? Result.Success() : rebuilt.Error,
                    rebuilt.IsSuccess ? $"Search words are ready for {rebuilt.Value} products." : "");

            case ["migrate"]:
                return await MigrateAsync(services, console, cancellationToken);

            case ["can-open"]:
                var obstacles = (await dispatcher.QueryAsync(new CheckOpening(), cancellationToken)).Value;
                console.Output.WriteLine(obstacles is [] ? "The shop can be opened." : "The shop cannot be opened yet:");
                foreach (var obstacle in obstacles)
                {
                    console.Output.WriteLine($"- {Obstacles[obstacle]}");
                }

                return obstacles is [] ? 0 : Failed;

            default:
                console.Output.WriteLine(Usage);
                return WrongUse;
        }

        string? Setting(string name) =>
            scope.ServiceProvider.GetRequiredService<IConfiguration>()[name] is { Length: > 0 } value ? value : null;

        int Report(Result result, string success)
        {
            if (result.IsSuccess)
            {
                console.Output.WriteLine(success);
                return 0;
            }

            console.Output.WriteLine($"{result.Error.Code}: {result.Error.Message}");
            foreach (var (field, messages) in result.Error.Fields ?? new Dictionary<string, string[]>())
            {
                console.Output.WriteLine($"  {field}: {string.Join(' ', messages)}");
            }

            return Failed;
        }
    }

    private static async Task<int> MigrateAsync(IServiceProvider services, AdminConsole console, CancellationToken cancellationToken)
    {
        await using var scope = services.CreateAsyncScope();
        var (applied, problem) = await scope.ServiceProvider.GetRequiredService<IShopTables>().UpdateAsync(cancellationToken);
        console.Output.WriteLine(problem
            ?? (applied is [] ? "The tables are up to date." : $"Applied: {string.Join(", ", applied)}"));
        return problem is null ? 0 : Failed;
    }
}
