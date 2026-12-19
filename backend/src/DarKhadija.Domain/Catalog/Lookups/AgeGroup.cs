using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Catalog.Lookups;

/// <summary>السن: Women, Teens, Girls, Kids (ROADMAP decision 4), with an optional age range.</summary>
public sealed class AgeGroup : CatalogLookup
{
    public const int OldestAge = 99;

    private AgeGroup()
    {
    }

    private AgeGroup(LocalizedText name, Slug slug, int? minAge, int? maxAge, int displayOrder)
        : base(name, slug, displayOrder) => (MinAge, MaxAge) = (minAge, maxAge);

    public int? MinAge { get; private set; }

    public int? MaxAge { get; private set; }

    public static Result<AgeGroup> Create(LocalizedText name, Slug slug, int? minAge, int? maxAge, int displayOrder)
    {
        var range = CheckRange(minAge, maxAge);
        return range.IsFailure ? range.Error : new AgeGroup(name, slug, minAge, maxAge, displayOrder);
    }

    public Result Change(LocalizedText name, Slug slug, int? minAge, int? maxAge, bool isActive)
    {
        var range = CheckRange(minAge, maxAge);
        if (range.IsFailure)
        {
            return range;
        }

        Change(name, slug, isActive);
        (MinAge, MaxAge) = (minAge, maxAge);
        return Result.Success();
    }

    private static Result CheckRange(int? min, int? max)
    {
        var field = (min, max) switch
        {
            ( < 0 or > OldestAge, _) => "minAge",
            (_, < 0 or > OldestAge) => "maxAge",
            ({ } from, { } to) when from > to => "maxAge",
            _ => null,
        };
        return field is null
            ? Result.Success()
            : CatalogErrors.Invalid(field, $"Ages are 0 to {OldestAge}, the youngest first.");
    }
}
