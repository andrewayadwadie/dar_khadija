namespace DarKhadija.Application.Abstractions;

/// <summary>
/// The tables of the live shop (016). "admin migrate" brings them up to date before a release starts, with a login that may
/// change them; the API's own may not.
/// </summary>
public interface IShopTables
{
    Task<TablesUpdate> UpdateAsync(CancellationToken cancellationToken);
}

/// <param name="Applied">The names of the migrations that were missing. Empty when one of them failed.</param>
/// <param name="Problem">
/// Which one failed and with which error of SQL Server, never its text: that can hold a value out of a table. Null when all
/// went well. Those before it are applied.
/// </param>
public sealed record TablesUpdate(IReadOnlyList<string> Applied, string? Problem);
