namespace DarKhadija.Application.Abstractions;

/// <summary>
/// Development data owned by one feature. It must check for existing rows by natural key,
/// so a second run changes nothing and rows edited by an admin are kept.
/// </summary>
public interface IDataSeeder
{
    /// <summary>Seeders run from lowest to highest.</summary>
    int Order { get; }

    Task SeedAsync(CancellationToken cancellationToken);
}
