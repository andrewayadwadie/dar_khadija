using DarKhadija.Domain.Promotions;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>The body of POST /coupons and PUT /coupons/{id}: 20% off everything from <paramref name="StartsAt"/> on, unless it says otherwise.</summary>
public sealed record CouponBody(DateTime StartsAt)
{
    public string? Code { get; init; } = "EID20";

    public string? Name { get; init; } = "Eid offer";

    public string? TitleAr { get; init; }

    public string? TitleEn { get; init; }

    public string? DescriptionAr { get; init; }

    public string? DescriptionEn { get; init; }

    public string Type { get; init; } = "Percentage";

    public decimal? Value { get; init; } = 20;

    public decimal? MaxDiscount { get; init; }

    public decimal? MinSubtotal { get; init; }

    public int? MinItems { get; init; }

    public DateTime? EndsAt { get; init; }

    public int? UsageLimit { get; init; }

    public int? PerCustomerLimit { get; init; }

    public bool FirstOrderOnly { get; init; }

    public bool ExcludeSaleItems { get; init; }

    public string Scope { get; init; } = "All";

    public IReadOnlyList<int>? CategoryIds { get; init; }

    public IReadOnlyList<int>? ProductIds { get; init; }

    public IReadOnlyList<int>? ExcludedProductIds { get; init; }

    public bool OnlyChosenCustomers { get; init; }

    public IReadOnlyList<int>? CustomerIds { get; init; }

    public bool IsActive { get; init; } = true;

    /// <summary>For a batch, with <see cref="CodesCount"/> and without <see cref="Code"/>.</summary>
    public string? CodePrefix { get; init; }

    public int? CodesCount { get; init; }

    /// <summary>Only for a change.</summary>
    public string? Version { get; init; }
}

/// <summary>Coupons straight in the database, also those that no route makes.</summary>
internal static class CouponSetup
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>20% off everything since yesterday, for everybody and as often as they like.</summary>
    public static CouponTerms Terms(this AdminApi api) => new()
    {
        Name = "Eid offer",
        Type = CouponType.Percentage,
        Value = 20,
        StartsAt = api.Clock.UtcNow.AddDays(-1),
        Scope = CouponScope.All,
        IsActive = true,
    };

    public static Task<int> SaveCouponAsync(this AdminApi api, CouponTerms terms, string code) =>
        api.SaveCouponAsync(Coupon.Create(terms, code, api.Clock.UtcNow).Value);

    public static Task<int> SaveCouponAsync(this AdminApi api, Coupon coupon) => api.SaveAsync(async db =>
    {
        db.Coupons.Add(coupon);
        await db.SaveChangesAsync(Token);
        return coupon.Id;
    });
}
