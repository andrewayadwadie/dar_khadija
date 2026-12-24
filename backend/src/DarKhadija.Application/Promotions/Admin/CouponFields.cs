using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Promotions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Promotions.Admin;

/// <summary>What the coupon form sends. The rules about it are in <see cref="Coupon"/>, which names the field of each refusal.</summary>
public abstract record CouponFields
{
    /// <summary>For the staff.</summary>
    public required string? Name { get; init; }

    /// <summary>What shoppers read next to the code, in both languages or in neither, like the description.</summary>
    public string? TitleAr { get; init; }

    public string? TitleEn { get; init; }

    public string? DescriptionAr { get; init; }

    public string? DescriptionEn { get; init; }

    public required CouponType Type { get; init; }

    /// <summary>A whole percentage from 1 to 100, or whole pounds. None for free shipping.</summary>
    public decimal? Value { get; init; }

    /// <summary>Only for a percentage.</summary>
    public decimal? MaxDiscount { get; init; }

    public decimal? MinSubtotal { get; init; }

    public int? MinItems { get; init; }

    /// <summary>A moment with its offset, or UTC.</summary>
    public required DateTime StartsAt { get; init; }

    /// <summary>The same. Null: no end.</summary>
    public DateTime? EndsAt { get; init; }

    /// <summary>Null: any number.</summary>
    public int? UsageLimit { get; init; }

    /// <summary>Null: any number.</summary>
    public int? PerCustomerLimit { get; init; }

    public bool FirstOrderOnly { get; init; }

    public bool ExcludeSaleItems { get; init; }

    public required CouponScope Scope { get; init; }

    /// <summary>Used only with the scope Categories. Each takes its children with it.</summary>
    public IReadOnlyList<int>? CategoryIds { get; init; }

    /// <summary>Used only with the scope Products.</summary>
    public IReadOnlyList<int>? ProductIds { get; init; }

    public IReadOnlyList<int>? ExcludedProductIds { get; init; }

    public bool OnlyChosenCustomers { get; init; }

    /// <summary>Used only with <see cref="OnlyChosenCustomers"/>.</summary>
    public IReadOnlyList<int>? CustomerIds { get; init; }

    public bool IsActive { get; init; }

    internal CouponTerms ToTerms() => new()
    {
        Name = Name,
        TitleAr = TitleAr,
        TitleEn = TitleEn,
        DescriptionAr = DescriptionAr,
        DescriptionEn = DescriptionEn,
        Type = Type,
        Value = Value,
        MaxDiscount = MaxDiscount,
        MinSubtotal = MinSubtotal,
        MinItems = MinItems,
        StartsAt = StartsAt.AsUtc(),
        EndsAt = EndsAt?.AsUtc(),
        UsageLimit = UsageLimit,
        PerCustomerLimit = PerCustomerLimit,
        FirstOrderOnly = FirstOrderOnly,
        ExcludeSaleItems = ExcludeSaleItems,
        Scope = Scope,
        CategoryIds = CategoryIds ?? [],
        ProductIds = ProductIds ?? [],
        ExcludedProductIds = ExcludedProductIds ?? [],
        OnlyChosenCustomers = OnlyChosenCustomers,
        CustomerIds = CustomerIds ?? [],
        IsActive = IsActive,
    };
}

/// <summary>Only what the coupon itself cannot check.</summary>
internal abstract class CouponFieldsValidator<T> : AbstractValidator<T>
    where T : CouponFields
{
    protected CouponFieldsValidator() => RuleFor(command => command.StartsAt).NotEmpty().WithMessage("Say when it starts.");
}

/// <summary>What a coupon was limited to.</summary>
internal sealed record CouponChoices(
    IReadOnlyList<int> Categories, IReadOnlyList<int> Products, IReadOnlyList<int> ExcludedProducts, IReadOnlyList<int> Customers)
{
    public static readonly CouponChoices None = new([], [], [], []);

    /// <param name="coupon">With its customers.</param>
    public static CouponChoices Of(Coupon coupon) => new(
        coupon.CategoryIds, coupon.ProductIds, coupon.ExcludedProductIds, [.. coupon.Customers.Select(customer => customer.CustomerId)]);

    /// <summary>
    /// Everything that was added to <paramref name="before"/> exists and was not deleted. What was in it may stay: one
    /// that was deleted since counts for nothing.
    /// </summary>
    public async Task<Result> CheckAsync(IAppDbContext db, CouponChoices before, CancellationToken cancellationToken)
    {
        if (!await ExistAsync(db.Categories, Categories, before.Categories, cancellationToken))
        {
            return CatalogErrors.Invalid("categoryIds", "There is no such category.");
        }

        if (!await ExistAsync(db.Products, Products, before.Products, cancellationToken))
        {
            return CatalogErrors.Invalid("productIds", "There is no such product.");
        }

        if (!await ExistAsync(db.Products, ExcludedProducts, before.ExcludedProducts, cancellationToken))
        {
            return CatalogErrors.Invalid("excludedProductIds", "There is no such product.");
        }

        return await ExistAsync(db.Customers.Where(customer => customer.DeletedAt == null), Customers, before.Customers, cancellationToken)
            ? Result.Success()
            : CatalogErrors.Invalid("customerIds", "There is no such customer.");
    }

    private static async Task<bool> ExistAsync<T>(
        IQueryable<T> rows, IReadOnlyList<int> chosen, IReadOnlyList<int> before, CancellationToken cancellationToken)
        where T : Entity<int>
    {
        var added = chosen.Except(before).ToList();
        return added.Count == 0 || await rows.CountAsync(row => added.Contains(row.Id), cancellationToken) == added.Count;
    }
}
