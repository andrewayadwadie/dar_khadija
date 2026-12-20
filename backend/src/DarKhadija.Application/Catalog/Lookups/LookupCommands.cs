using System.Diagnostics;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog.Products;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Catalog.Lookups;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Catalog.Lookups;

/// <summary>Every item of one kind, in order, with the inactive ones. Sizes come group by group.</summary>
public sealed record ListLookups(string Kind) : IQuery<IReadOnlyList<LookupView>>;

/// <summary>Adds an item at the end of its list (of its group, for a size), active.</summary>
/// <param name="Slug">Made from the English name when empty.</param>
public sealed record CreateLookup(
    string Kind, string? NameAr, string? NameEn, string? Slug,
    string? Hex, int? MinAge, int? MaxAge, string? Code, SizeGroup? Group)
    : ICommand<LookupView>, ILookupFields, IPublicCatalogChange;

/// <summary>Replaces an item's fields. Turning it off keeps it on its products but stops offering it.</summary>
public sealed record UpdateLookup(
    string Kind, int Id, string? NameAr, string? NameEn, string? Slug, bool IsActive,
    string? Hex, int? MinAge, int? MaxAge, string? Code, SizeGroup? Group)
    : ICommand<LookupView>, ILookupFields, IPublicCatalogChange;

/// <summary>Puts the whole list in this order, or changes nothing when it does not name every item once.</summary>
public sealed record ReorderLookups(string Kind, IReadOnlyList<int> Ids) : ICommand<IReadOnlyList<LookupView>>, IPublicCatalogChange;

/// <summary>
/// Removes an item no product uses, deleted products included (FR-003). One in use is refused with the number
/// of products, so she can turn it off instead. Deleting a product type takes its size guide with it.
/// </summary>
public sealed record DeleteLookup(string Kind, int Id) : ICommand<Unit>, IPublicCatalogChange;

/// <summary>The fields shared by adding and changing, so both are checked the same way.</summary>
internal interface ILookupFields
{
    string Kind { get; }

    string? NameAr { get; }

    string? NameEn { get; }

    string? Slug { get; }

    string? Hex { get; }

    int? MinAge { get; }

    int? MaxAge { get; }

    string? Code { get; }

    SizeGroup? Group { get; }
}

/// <summary>
/// Each kind has its own fields; one of another kind is refused rather than ignored. An unknown kind is left
/// to the handler, which answers 404.
/// </summary>
internal abstract class LookupFieldsValidator<T> : AbstractValidator<T>
    where T : ILookupFields
{
    private const string NotHere = "This list has no such field.";

    protected LookupFieldsValidator()
    {
        When(item => LookupKinds.Is(item.Kind, LookupKind.Sizes), () =>
        {
            RuleFor(item => item.Code).NotEmpty().MaximumLength(Size.MaxCodeLength);
            RuleFor(item => item.Group).NotNull().IsInEnum();
            RuleFor(item => item.NameAr).Empty().WithMessage(NotHere);
            RuleFor(item => item.NameEn).Empty().WithMessage(NotHere);
            RuleFor(item => item.Slug).Empty().WithMessage(NotHere);
        });

        When(item => LookupKinds.IsKnown(item.Kind) && !LookupKinds.Is(item.Kind, LookupKind.Sizes), () =>
        {
            RuleFor(item => item.NameAr).NotEmpty().MaximumLength(CatalogLookup.MaxNameLength);
            RuleFor(item => item.NameEn).NotEmpty().MaximumLength(CatalogLookup.MaxNameLength);
            RuleFor(item => item.Slug)
                .Must(slug => string.IsNullOrWhiteSpace(slug) || Domain.ValueObjects.Slug.Create(slug.Trim()).IsSuccess)
                .WithMessage("Use lower-case Latin letters, digits and single hyphens, at most 200.");
            RuleFor(item => item.Code).Empty().WithMessage(NotHere);
            RuleFor(item => item.Group).Null().WithMessage(NotHere);
        });

        When(item => LookupKinds.Is(item.Kind, LookupKind.Colors), () =>
            RuleFor(item => item.Hex).NotEmpty().Matches(@"\A\s*#[0-9A-Fa-f]{6}\s*\z")
                .WithMessage("A swatch is # and six hexadecimal digits, such as #1A2B3C."));
        When(item => LookupKinds.IsKnown(item.Kind) && !LookupKinds.Is(item.Kind, LookupKind.Colors), () =>
            RuleFor(item => item.Hex).Empty().WithMessage(NotHere));

        When(item => LookupKinds.Is(item.Kind, LookupKind.AgeGroups), () =>
        {
            RuleFor(item => item.MinAge).InclusiveBetween(0, AgeGroup.OldestAge);
            RuleFor(item => item.MaxAge).InclusiveBetween(0, AgeGroup.OldestAge)
                .GreaterThanOrEqualTo(item => item.MinAge).When(item => item.MinAge is not null)
                .WithMessage("The oldest age comes after the youngest.");
        });
        When(item => LookupKinds.IsKnown(item.Kind) && !LookupKinds.Is(item.Kind, LookupKind.AgeGroups), () =>
        {
            RuleFor(item => item.MinAge).Null().WithMessage(NotHere);
            RuleFor(item => item.MaxAge).Null().WithMessage(NotHere);
        });
    }
}

internal sealed class CreateLookupValidator : LookupFieldsValidator<CreateLookup>;

internal sealed class UpdateLookupValidator : LookupFieldsValidator<UpdateLookup>;

internal sealed class ReorderLookupsValidator : AbstractValidator<ReorderLookups>
{
    public ReorderLookupsValidator() => RuleFor(command => command.Ids).NotNull();
}

internal sealed class ListLookupsHandler(IAppDbContext db) : IQueryHandler<ListLookups, IReadOnlyList<LookupView>>
{
    public async Task<Result<IReadOnlyList<LookupView>>> HandleAsync(ListLookups query, CancellationToken cancellationToken) =>
        LookupKinds.TryParse(query.Kind, out var kind)
            ? Result.Success(await new LookupStore(db).ListAsync(kind, cancellationToken))
            : CatalogErrors.LookupKindNotFound;
}

internal sealed class CreateLookupHandler(IAppDbContext db) : ICommandHandler<CreateLookup, LookupView>
{
    public async Task<Result<LookupView>> HandleAsync(CreateLookup command, CancellationToken cancellationToken)
    {
        if (!LookupKinds.TryParse(command.Kind, out var kind))
        {
            return CatalogErrors.LookupKindNotFound;
        }

        var store = new LookupStore(db);
        if (kind == LookupKind.Sizes)
        {
            var group = command.Group!.Value;
            if (await store.SizeTakenAsync(group, command.Code, null, cancellationToken))
            {
                return CatalogErrors.SizeTaken;
            }

            var size = Size.Create(command.Code, group, await store.NextSizePlaceAsync(group, cancellationToken));
            if (size.IsFailure)
            {
                return size.Error;
            }

            db.Sizes.Add(size.Value);
            await db.SaveChangesAsync(cancellationToken);
            return LookupView.Of(size.Value);
        }

        var slug = await store.ChooseSlugAsync(kind, null, command, cancellationToken);
        if (slug.IsFailure)
        {
            return slug.Error;
        }

        var added = store.Add(kind, Name(command), slug.Value, await store.NextPlaceAsync(kind, cancellationToken), command);
        if (added.IsFailure)
        {
            return added.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return LookupView.Of(added.Value);
    }

    /// <summary>Only for fields the validator accepted.</summary>
    internal static LocalizedText Name(ILookupFields fields) =>
        LocalizedText.Create(fields.NameAr, fields.NameEn, CatalogLookup.MaxNameLength).Value;
}

internal sealed class UpdateLookupHandler(IAppDbContext db) : ICommandHandler<UpdateLookup, LookupView>
{
    public async Task<Result<LookupView>> HandleAsync(UpdateLookup command, CancellationToken cancellationToken)
    {
        if (!LookupKinds.TryParse(command.Kind, out var kind))
        {
            return CatalogErrors.LookupKindNotFound;
        }

        var store = new LookupStore(db);
        if (kind == LookupKind.Sizes)
        {
            var size = await db.Sizes.FirstOrDefaultAsync(size => size.Id == command.Id, cancellationToken);
            if (size is null)
            {
                return CatalogErrors.LookupNotFound;
            }

            if (await store.SizeTakenAsync(command.Group!.Value, command.Code, size.Id, cancellationToken))
            {
                return CatalogErrors.SizeTaken;
            }

            var resized = size.Change(command.Code, command.Group.Value, command.IsActive);
            if (resized.IsFailure)
            {
                return resized.Error;
            }

            await db.SaveChangesAsync(cancellationToken);
            return LookupView.Of(size, await store.ProductsUsingAsync(kind, size.Id, cancellationToken));
        }

        var lookup = await store.Named(kind).FirstOrDefaultAsync(lookup => lookup.Id == command.Id, cancellationToken);
        if (lookup is null)
        {
            return CatalogErrors.LookupNotFound;
        }

        var slug = await store.ChooseSlugAsync(kind, lookup.Id, command, cancellationToken);
        if (slug.IsFailure)
        {
            return slug.Error;
        }

        var name = CreateLookupHandler.Name(command);
        var changed = lookup switch
        {
            Color color => color.Change(name, slug.Value, command.Hex, command.IsActive),
            AgeGroup age => age.Change(name, slug.Value, command.MinAge, command.MaxAge, command.IsActive),
            _ => Change(lookup, name, slug.Value, command.IsActive),
        };
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        await db.SaveChangesAsync(cancellationToken);

        // Products are found by these names too; read again now that the new one is saved.
        if (kind switch
            {
                LookupKind.Tags => ProductSearch.WithTag(lookup.Id),
                LookupKind.Colors => ProductSearch.WithColor(lookup.Id),
                LookupKind.Materials => ProductSearch.WithMaterial(lookup.Id),
                _ => null,
            } is { } affected)
        {
            await ProductSearch.RefreshAsync(db, affected, cancellationToken);
            await db.SaveChangesAsync(cancellationToken);
        }

        return LookupView.Of(lookup, await store.ProductsUsingAsync(kind, lookup.Id, cancellationToken));
    }

    private static Result Change(CatalogLookup lookup, LocalizedText name, Slug slug, bool isActive)
    {
        lookup.Change(name, slug, isActive);
        return Result.Success();
    }
}

internal sealed class ReorderLookupsHandler(IAppDbContext db) : ICommandHandler<ReorderLookups, IReadOnlyList<LookupView>>
{
    public async Task<Result<IReadOnlyList<LookupView>>> HandleAsync(ReorderLookups command, CancellationToken cancellationToken)
    {
        if (!LookupKinds.TryParse(command.Kind, out var kind))
        {
            return CatalogErrors.LookupKindNotFound;
        }

        var positions = command.Ids.Select((id, index) => new ItemPosition(id, index + 1)).ToList();
        Result ordered;
        if (kind == LookupKind.Sizes)
        {
            // One group at a time: the group of the first size named.
            var first = command.Ids.Count == 0 ? null : await db.Sizes.FirstOrDefaultAsync(size => size.Id == command.Ids[0], cancellationToken);
            var group = first is null ? [] : await db.Sizes.Where(size => size.Group == first.Group).ToListAsync(cancellationToken);
            ordered = DisplayOrder.Apply(group, positions);
        }
        else
        {
            ordered = DisplayOrder.Apply(await new LookupStore(db).Named(kind).ToListAsync(cancellationToken), positions);
        }

        if (ordered.IsFailure)
        {
            return ordered.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return Result.Success(await new LookupStore(db).ListAsync(kind, cancellationToken));
    }
}

internal sealed class DeleteLookupHandler(IAppDbContext db) : ICommandHandler<DeleteLookup, Unit>
{
    public async Task<Result<Unit>> HandleAsync(DeleteLookup command, CancellationToken cancellationToken)
    {
        if (!LookupKinds.TryParse(command.Kind, out var kind))
        {
            return CatalogErrors.LookupKindNotFound;
        }

        var store = new LookupStore(db);
        var exists = kind == LookupKind.Sizes
            ? await db.Sizes.AnyAsync(size => size.Id == command.Id, cancellationToken)
            : await store.Named(kind).AnyAsync(lookup => lookup.Id == command.Id, cancellationToken);
        if (!exists)
        {
            return CatalogErrors.LookupNotFound;
        }

        var products = await store.ProductsUsingAsync(kind, command.Id, cancellationToken);
        if (products > 0)
        {
            return CatalogErrors.LookupInUse(products);
        }

        if (kind == LookupKind.ProductTypes)
        {
            db.SizeGuides.RemoveRange(await db.SizeGuides.Where(guide => guide.ProductTypeId == command.Id).ToListAsync(cancellationToken));
        }

        await store.RemoveAsync(kind, command.Id, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        return default(Unit);
    }
}

/// <summary>The one place that knows which table holds which kind.</summary>
internal sealed class LookupStore(IAppDbContext db)
{
    public IQueryable<CatalogLookup> Named(LookupKind kind) => kind switch
    {
        LookupKind.ProductTypes => db.ProductTypes,
        LookupKind.AgeGroups => db.AgeGroups,
        LookupKind.Colors => db.Colors,
        LookupKind.Tags => db.Tags,
        LookupKind.Materials => db.Materials,
        LookupKind.Occasions => db.Occasions,
        LookupKind.Seasons => db.Seasons,
        LookupKind.Fits => db.Fits,
        _ => throw new UnreachableException($"{kind} has no names."),
    };

    public async Task<IReadOnlyList<LookupView>> ListAsync(LookupKind kind, CancellationToken cancellationToken)
    {
        if (kind == LookupKind.Sizes)
        {
            var sizes = await db.Sizes.AsNoTracking()
                .OrderBy(size => size.Group).ThenBy(size => size.DisplayOrder).ThenBy(size => size.Id)
                .ToListAsync(cancellationToken);
            var sizeCounts = await CountsAsync(kind, sizes.Select(size => size.Id), cancellationToken);
            return [.. sizes.Select(size => LookupView.Of(size, sizeCounts[size.Id]))];
        }

        var named = await Named(kind).AsNoTracking()
            .OrderBy(lookup => lookup.DisplayOrder).ThenBy(lookup => lookup.Id)
            .ToListAsync(cancellationToken);
        var counts = await CountsAsync(kind, named.Select(lookup => lookup.Id), cancellationToken);
        return [.. named.Select(lookup => LookupView.Of(lookup, counts[lookup.Id]))];
    }

    /// <summary>
    /// How many products hold each item. Lists are short (tens of items), so one count each keeps the rule in
    /// one place, ProductsUsingAsync, rather than a second copy for a grouped query.
    /// </summary>
    private async Task<Dictionary<int, int>> CountsAsync(LookupKind kind, IEnumerable<int> ids, CancellationToken cancellationToken)
    {
        var counts = new Dictionary<int, int>();
        foreach (var id in ids)
        {
            counts[id] = await ProductsUsingAsync(kind, id, cancellationToken);
        }

        return counts;
    }

    /// <summary>
    /// The products that hold the item, deleted ones included: they still point to it, and deleting it would
    /// take it from them if they were brought back.
    /// </summary>
    public Task<int> ProductsUsingAsync(LookupKind kind, int id, CancellationToken cancellationToken)
    {
        var products = db.Products.IgnoreQueryFilters();
        var using_ = kind switch
        {
            LookupKind.ProductTypes => products.Where(product => product.ProductTypeId == id),
            LookupKind.AgeGroups => products.Where(product => product.AgeGroupId == id),
            LookupKind.Materials => products.Where(product => product.MaterialId == id),
            LookupKind.Fits => products.Where(product => product.FitId == id),
            LookupKind.Seasons => products.Where(product => product.SeasonId == id),
            LookupKind.Tags => products.Where(ProductSearch.WithTag(id)),
            LookupKind.Occasions => products.Where(product =>
                EF.Property<IEnumerable<ProductOccasion>>(product, "_occasions").Any(occasion => occasion.OccasionId == id)),
            LookupKind.Colors => products.Where(product =>
                product.Variants.Any(variant => variant.ColorId == id) || product.Images.Any(image => image.ColorId == id)),
            LookupKind.Sizes => products.Where(product => product.Variants.Any(variant => variant.SizeId == id)),
            _ => throw new UnreachableException($"{kind} is on no products."),
        };
        return using_.CountAsync(cancellationToken);
    }

    public async Task RemoveAsync(LookupKind kind, int id, CancellationToken cancellationToken)
    {
        switch (kind)
        {
            case LookupKind.Sizes:
                db.Sizes.Remove(await db.Sizes.SingleAsync(size => size.Id == id, cancellationToken));
                break;
            case LookupKind.ProductTypes:
                db.ProductTypes.Remove(await db.ProductTypes.SingleAsync(found => found.Id == id, cancellationToken));
                break;
            case LookupKind.AgeGroups:
                db.AgeGroups.Remove(await db.AgeGroups.SingleAsync(found => found.Id == id, cancellationToken));
                break;
            case LookupKind.Colors:
                db.Colors.Remove(await db.Colors.SingleAsync(found => found.Id == id, cancellationToken));
                break;
            case LookupKind.Tags:
                db.Tags.Remove(await db.Tags.SingleAsync(found => found.Id == id, cancellationToken));
                break;
            case LookupKind.Materials:
                db.Materials.Remove(await db.Materials.SingleAsync(found => found.Id == id, cancellationToken));
                break;
            case LookupKind.Occasions:
                db.Occasions.Remove(await db.Occasions.SingleAsync(found => found.Id == id, cancellationToken));
                break;
            case LookupKind.Seasons:
                db.Seasons.Remove(await db.Seasons.SingleAsync(found => found.Id == id, cancellationToken));
                break;
            case LookupKind.Fits:
                db.Fits.Remove(await db.Fits.SingleAsync(found => found.Id == id, cancellationToken));
                break;
            default:
                throw new UnreachableException($"{kind} has no table.");
        }
    }

    public async Task<int> NextPlaceAsync(LookupKind kind, CancellationToken cancellationToken) =>
        (await Named(kind).MaxAsync(lookup => (int?)lookup.DisplayOrder, cancellationToken) ?? 0) + 1;

    public async Task<int> NextSizePlaceAsync(SizeGroup group, CancellationToken cancellationToken) =>
        (await db.Sizes.Where(size => size.Group == group).MaxAsync(size => (int?)size.DisplayOrder, cancellationToken) ?? 0) + 1;

    public Task<bool> SizeTakenAsync(SizeGroup group, string? code, int? exceptId, CancellationToken cancellationToken)
    {
        var normalized = Size.Normalize(code);
        return db.Sizes.AnyAsync(size => size.Group == group && size.Code == normalized && size.Id != exceptId, cancellationToken);
    }

    /// <summary>Unique within the kind; keeping its own slug is not taking another's.</summary>
    public Task<Result<Slug>> ChooseSlugAsync(
        LookupKind kind, int? exceptId, ILookupFields fields, CancellationToken cancellationToken) =>
        Slugs.ChooseAsync(fields.Slug, fields.NameEn, fields.NameAr, (candidates, token) => Named(kind)
            .Where(lookup => lookup.Id != exceptId && candidates.Contains(lookup.Slug))
            .Select(lookup => lookup.Slug)
            .ToListAsync(token), cancellationToken);

    public Result<CatalogLookup> Add(LookupKind kind, LocalizedText name, Slug slug, int place, ILookupFields fields)
    {
        switch (kind)
        {
            case LookupKind.Colors:
                var color = Color.Create(name, slug, fields.Hex, place);
                if (color.IsFailure)
                {
                    return color.Error;
                }

                db.Colors.Add(color.Value);
                return color.Value;
            case LookupKind.AgeGroups:
                var age = AgeGroup.Create(name, slug, fields.MinAge, fields.MaxAge, place);
                if (age.IsFailure)
                {
                    return age.Error;
                }

                db.AgeGroups.Add(age.Value);
                return age.Value;
            case LookupKind.ProductTypes:
                return Added(db.ProductTypes, new ProductType(name, slug, place));
            case LookupKind.Tags:
                return Added(db.Tags, new Tag(name, slug, place));
            case LookupKind.Materials:
                return Added(db.Materials, new Material(name, slug, place));
            case LookupKind.Occasions:
                return Added(db.Occasions, new Occasion(name, slug, place));
            case LookupKind.Seasons:
                return Added(db.Seasons, new Season(name, slug, place));
            case LookupKind.Fits:
                return Added(db.Fits, new Fit(name, slug, place));
            default:
                throw new UnreachableException($"{kind} has no names.");
        }
    }

    private static Result<CatalogLookup> Added<T>(DbSet<T> set, T lookup)
        where T : CatalogLookup
    {
        set.Add(lookup);
        return lookup;
    }
}
