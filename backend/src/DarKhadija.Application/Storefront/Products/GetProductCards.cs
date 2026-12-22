using System.Globalization;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;

namespace DarKhadija.Application.Storefront.Products;

/// <summary>
/// The cards of products the shopper chose, in her order (007 "Recently viewed"). <paramref name="Ids"/> is the raw
/// comma-separated list from the address: 1 to 12 positive whole numbers. Unknown and hidden products are left out.
/// </summary>
public sealed record GetProductCards(Language Language, string? Ids) : IQuery<IReadOnlyList<ProductCardView>>
{
    public const int MaxIds = 12;

    /// <summary>The ids in the asked order without repeats, or null when the list is not 1–12 positive numbers.</summary>
    internal static IReadOnlyList<int>? Parse(string? ids)
    {
        if (string.IsNullOrEmpty(ids))
        {
            return null;
        }

        var parts = ids.Split(',');
        if (parts.Length > MaxIds)
        {
            return null;
        }

        var result = new List<int>(parts.Length);
        foreach (var part in parts)
        {
            if (!int.TryParse(part, NumberStyles.None, CultureInfo.InvariantCulture, out var id) || id < 1)
            {
                return null;
            }

            if (!result.Contains(id))
            {
                result.Add(id);
            }
        }

        return result;
    }
}

internal sealed class GetProductCardsValidator : AbstractValidator<GetProductCards>
{
    public GetProductCardsValidator() =>
        RuleFor(query => query.Ids).Must(ids => GetProductCards.Parse(ids) is not null)
            .WithMessage("Give 1 to 12 product ids, separated by commas.");
}

/// <summary>
/// Not cached: every shopper's list is different, so a shared copy would rarely be read again, and caching
/// whatever list the address names would let anyone fill the cache.
/// </summary>
internal sealed class GetProductCardsHandler(IAppDbContext db, IClock clock)
    : IQueryHandler<GetProductCards, IReadOnlyList<ProductCardView>>
{
    public async Task<Result<IReadOnlyList<ProductCardView>>> HandleAsync(GetProductCards query, CancellationToken cancellationToken)
    {
        var ids = GetProductCards.Parse(query.Ids)!;
        return Result.Success(await ProductCard.ReadInOrderAsync(db, ids, query.Language, clock.UtcNow, cancellationToken));
    }
}
