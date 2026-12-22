using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Products;

/// <summary>
/// Approves one bag line before the browser saves it (007, FR-002a). <see cref="LineQuantity"/> is the line's
/// total after the add. Reads stock and the threshold straight from the database, never from a cache, and
/// answers with no stock count. 009 replaces it with the server cart.
/// </summary>
public sealed record ValidateProductAdd(int ProductId, int VariantId, int LineQuantity) : IQuery<Unit>;

internal sealed class ValidateProductAddValidator : AbstractValidator<ValidateProductAdd>
{
    public ValidateProductAddValidator()
    {
        RuleFor(query => query.ProductId).GreaterThan(0);
        RuleFor(query => query.VariantId).GreaterThan(0);
        RuleFor(query => query.LineQuantity).GreaterThan(0);
    }
}

internal sealed class ValidateProductAddHandler(IAppDbContext db) : IQueryHandler<ValidateProductAdd, Unit>
{
    public async Task<Result<Unit>> HandleAsync(ValidateProductAdd query, CancellationToken cancellationToken)
    {
        var product = await db.Products.AsNoTracking().VisibleToShoppers(db.Categories)
            .Where(product => product.Id == query.ProductId)
            .Select(product => new
            {
                Variant = product.Variants.FirstOrDefault(variant => variant.Id == query.VariantId),
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (product is null)
        {
            return CatalogErrors.ProductNotFound;
        }

        if (product.Variant is null)
        {
            return CatalogErrors.OutOfStock;
        }

        var threshold = await db.SiteSettings.Select(settings => settings.LowStockThreshold).SingleAsync(cancellationToken);
        var check = BagLineQuantity.Check(product.Variant, threshold, query.LineQuantity);
        return check.IsSuccess ? default(Unit) : check.Error;
    }
}
