using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Settings.Governorates;

public sealed record GovernorateView(
    int Id, string NameAr, string NameEn, decimal? ShippingFee, int? DeliveryDaysMin, int? DeliveryDaysMax,
    bool IsActive, int DisplayOrder)
{
    internal static GovernorateView Of(Governorate governorate) => new(
        governorate.Id, governorate.Name.Ar, governorate.Name.En, governorate.ShippingFee?.Amount,
        governorate.DeliveryDaysMin, governorate.DeliveryDaysMax, governorate.IsActive, governorate.DisplayOrder);
}

/// <summary>A governorate shoppers can choose at checkout, in one language.</summary>
/// <param name="ShippingFee">Before the free-shipping threshold; zero means free delivery.</param>
public sealed record PublicGovernorate(int Id, string Name, decimal ShippingFee, int DeliveryDaysMin, int DeliveryDaysMax);

/// <summary>All 27, in order, with the inactive ones.</summary>
public sealed record ListGovernorates : IQuery<IReadOnlyList<GovernorateView>>;

/// <summary>The active governorates, in the order she set.</summary>
public sealed record ListPublicGovernorates(Language Language) : IQuery<IReadOnlyList<PublicGovernorate>>;

internal static class GovernorateQueries
{
    public static IQueryable<Governorate> ServingShoppers(this IQueryable<Governorate> governorates) =>
        governorates.Where(governorate => governorate.IsActive);

    public static IOrderedQueryable<Governorate> InOrder(this IQueryable<Governorate> governorates) =>
        governorates.OrderBy(governorate => governorate.DisplayOrder).ThenBy(governorate => governorate.Id);

    public static async Task<IReadOnlyList<GovernorateView>> ListGovernoratesAsync(
        this IAppDbContext db, CancellationToken cancellationToken) =>
        [.. (await db.Governorates.AsNoTracking().InOrder().ToListAsync(cancellationToken)).Select(GovernorateView.Of)];
}

internal sealed class ListGovernoratesHandler(IAppDbContext db)
    : IQueryHandler<ListGovernorates, IReadOnlyList<GovernorateView>>
{
    public async Task<Result<IReadOnlyList<GovernorateView>>> HandleAsync(
        ListGovernorates query, CancellationToken cancellationToken) =>
        Result.Success(await db.ListGovernoratesAsync(cancellationToken));
}

/// <summary>Cached with the other public settings, so every shipping save clears it.</summary>
internal sealed class ListPublicGovernoratesHandler(IAppDbContext db, ICacheService cache)
    : IQueryHandler<ListPublicGovernorates, IReadOnlyList<PublicGovernorate>>
{
    private static readonly TimeSpan Expiration = TimeSpan.FromHours(1);

    public async Task<Result<IReadOnlyList<PublicGovernorate>>> HandleAsync(
        ListPublicGovernorates query, CancellationToken cancellationToken) =>
        Result.Success(await cache.GetOrCreateAsync(
            query.Language == Language.En ? "governorates:public:en" : "governorates:public:ar",
            token => ReadAsync(query.Language, token),
            [CacheTags.Settings],
            Expiration,
            cancellationToken));

    private async Task<IReadOnlyList<PublicGovernorate>> ReadAsync(Language language, CancellationToken cancellationToken)
    {
        var active = await db.Governorates.AsNoTracking().ServingShoppers()
            .InOrder().ToListAsync(cancellationToken);

        // An active governorate always has a fee and delivery days (Governorate.Change).
        return
        [
            .. active.Select(governorate => new PublicGovernorate(
                governorate.Id, governorate.Name.In(language), governorate.ShippingFee!.Amount,
                governorate.DeliveryDaysMin!.Value, governorate.DeliveryDaysMax!.Value)),
        ];
    }
}
