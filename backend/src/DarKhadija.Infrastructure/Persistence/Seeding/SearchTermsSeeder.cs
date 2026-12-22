using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog.Products;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Persistence.Seeding;

/// <summary>
/// Gives products saved before 008 their search words on a development machine. In production the command
/// "admin rebuild-search" does this. Every product has at least its category's words, so one without any is old.
/// </summary>
internal sealed class SearchTermsSeeder(IAppDbContext db, IDispatcher dispatcher) : IDataSeeder
{
    public int Order => 10;

    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        if (await db.Products.AnyAsync(product => !db.ProductSearchTerms.Any(term => term.ProductId == product.Id), cancellationToken))
        {
            await dispatcher.RebuildSearchAsync(cancellationToken);
        }
    }
}
