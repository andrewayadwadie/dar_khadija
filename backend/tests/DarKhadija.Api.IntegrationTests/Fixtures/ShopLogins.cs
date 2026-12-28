using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>
/// A database made as on the live server, by infra/sql/shop.sql: dk_owner may change its tables, dk_app only read and write.
/// Logins belong to the whole server, so only one test at a time may use them.
/// </summary>
internal sealed partial class ShopLogins(TestDatabase database) : IAsyncDisposable
{
    private const string OwnerPassword = "Aa1-owner-of-a-test";

    private const string AppPassword = "Aa1-app-of-a-test";

    public string Owner => As("dk_owner", OwnerPassword);

    public string App => As("dk_app", AppPassword);

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public static async Task<ShopLogins> CreateAsync(Backing backing)
    {
        var logins = new ShopLogins(backing.NewDatabase());
        await logins.RunScriptAsync();
        return logins;
    }

    /// <summary>What sqlcmd does with the script: names from its environment, one batch after the other.</summary>
    public async Task RunScriptAsync()
    {
        var name = new SqlConnectionStringBuilder(database.ConnectionString).InitialCatalog;
        var script = (await File.ReadAllTextAsync(FindScript(), Token))
            .Replace("$(SHOP_DATABASE)", name, StringComparison.Ordinal)
            .Replace("$(DK_OWNER_PASSWORD)", OwnerPassword, StringComparison.Ordinal)
            .Replace("$(DK_APP_PASSWORD)", AppPassword, StringComparison.Ordinal);
        Assert.DoesNotContain("$(", script.Replace("$(...)", "", StringComparison.Ordinal), StringComparison.Ordinal);

        await using var connection = new SqlConnection(
            new SqlConnectionStringBuilder(database.ConnectionString) { InitialCatalog = "master" }.ConnectionString);
        await connection.OpenAsync(Token);
        foreach (var batch in EndOfBatch().Split(script).Where(batch => !string.IsNullOrWhiteSpace(batch)))
        {
#pragma warning disable CA2100 // Our own file with the names above.
            await using var command = new SqlCommand(batch, connection);
#pragma warning restore CA2100
            await command.ExecuteNonQueryAsync(Token);
        }
    }

    public ValueTask DisposeAsync() => database.DisposeAsync();

    private static string FindScript()
    {
        for (var folder = new DirectoryInfo(AppContext.BaseDirectory); folder is not null; folder = folder.Parent)
        {
            if (Path.Combine(folder.FullName, "infra", "sql", "shop.sql") is var path && File.Exists(path))
            {
                return path;
            }
        }

        throw new FileNotFoundException("infra/sql/shop.sql is not above the folder of the tests.");
    }

    private string As(string login, string password) =>
        new SqlConnectionStringBuilder(database.ConnectionString) { UserID = login, Password = password }.ConnectionString;

    [GeneratedRegex(@"^GO\s*$", RegexOptions.Multiline)]
    private static partial Regex EndOfBatch();
}
