using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Catalog.Lookups;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Catalog.SizeGuides;

/// <summary>A column header in both languages.</summary>
public sealed record SizeGuideHeader(string? HeaderAr, string? HeaderEn);

public sealed record SizeGuideView(
    int Id, int? CategoryId, int? ProductTypeId, string TitleAr, string TitleEn,
    IReadOnlyList<SizeGuideHeader> Columns, IReadOnlyList<IReadOnlyList<string>> Rows, string? NotesAr, string? NotesEn)
{
    internal static SizeGuideView Of(SizeGuide guide) => new(
        guide.Id, guide.CategoryId, guide.ProductTypeId, guide.Title.Ar, guide.Title.En,
        [.. guide.Table.Columns.Select(column => new SizeGuideHeader(column.HeaderAr, column.HeaderEn))],
        guide.Table.Rows, guide.NotesAr, guide.NotesEn);
}

/// <summary>The form: a category or a product type, a title, the table and notes in both languages.</summary>
public sealed record SizeGuideBody(
    int? CategoryId, int? ProductTypeId, string? TitleAr, string? TitleEn,
    IReadOnlyList<SizeGuideHeader>? Columns, IReadOnlyList<IReadOnlyList<string?>>? Rows, string? NotesAr = null, string? NotesEn = null)
{
    public CreateSizeGuide ToCreate() => new(CategoryId, ProductTypeId, TitleAr, TitleEn, Columns, Rows, NotesAr, NotesEn);

    public UpdateSizeGuide ToUpdate(int id) => new(id, CategoryId, ProductTypeId, TitleAr, TitleEn, Columns, Rows, NotesAr, NotesEn);
}

/// <summary>Every guide, the dashboard's list.</summary>
public sealed record ListSizeGuides : IQuery<IReadOnlyList<SizeGuideView>>;

public sealed record GetSizeGuide(int Id) : IQuery<SizeGuideView>;

/// <summary>
/// The guide a product shows (used by 007): its category's, else the parent category's, else its type's.
/// </summary>
public sealed record FindSizeGuide(int? CategoryId, int? ProductTypeId) : IQuery<SizeGuideView>;

public sealed record CreateSizeGuide(
    int? CategoryId, int? ProductTypeId, string? TitleAr, string? TitleEn,
    IReadOnlyList<SizeGuideHeader>? Columns, IReadOnlyList<IReadOnlyList<string?>>? Rows, string? NotesAr, string? NotesEn)
    : ICommand<SizeGuideView>, ISizeGuideFields, IPublicCatalogChange;

public sealed record UpdateSizeGuide(
    int Id, int? CategoryId, int? ProductTypeId, string? TitleAr, string? TitleEn,
    IReadOnlyList<SizeGuideHeader>? Columns, IReadOnlyList<IReadOnlyList<string?>>? Rows, string? NotesAr, string? NotesEn)
    : ICommand<SizeGuideView>, ISizeGuideFields, IPublicCatalogChange;

public sealed record DeleteSizeGuide(int Id) : ICommand<Unit>, IPublicCatalogChange;

internal interface ISizeGuideFields
{
    int? CategoryId { get; }

    int? ProductTypeId { get; }

    string? TitleAr { get; }

    string? TitleEn { get; }

    IReadOnlyList<SizeGuideHeader>? Columns { get; }

    IReadOnlyList<IReadOnlyList<string?>>? Rows { get; }

    string? NotesAr { get; }

    string? NotesEn { get; }
}

/// <summary>Titles and notes here; the table's shape is the domain's rule (SizeGuideTable).</summary>
internal abstract class SizeGuideFieldsValidator<T> : AbstractValidator<T>
    where T : ISizeGuideFields
{
    protected SizeGuideFieldsValidator()
    {
        RuleFor(guide => guide.TitleAr).NotEmpty().MaximumLength(SizeGuide.MaxTitleLength);
        RuleFor(guide => guide.TitleEn).NotEmpty().MaximumLength(SizeGuide.MaxTitleLength);
        RuleFor(guide => guide.NotesAr).MaximumLength(SizeGuide.MaxNotesLength);
        RuleFor(guide => guide.NotesEn).MaximumLength(SizeGuide.MaxNotesLength);
        RuleFor(guide => guide.Columns).NotNull();
        RuleFor(guide => guide.Rows).NotNull();
    }
}

internal sealed class CreateSizeGuideValidator : SizeGuideFieldsValidator<CreateSizeGuide>;

internal sealed class UpdateSizeGuideValidator : SizeGuideFieldsValidator<UpdateSizeGuide>;

internal sealed class ListSizeGuidesHandler(IAppDbContext db) : IQueryHandler<ListSizeGuides, IReadOnlyList<SizeGuideView>>
{
    public async Task<Result<IReadOnlyList<SizeGuideView>>> HandleAsync(ListSizeGuides query, CancellationToken cancellationToken)
    {
        var guides = await db.SizeGuides.AsNoTracking().OrderBy(guide => guide.Id).ToListAsync(cancellationToken);
        return Result.Success<IReadOnlyList<SizeGuideView>>([.. guides.Select(SizeGuideView.Of)]);
    }
}

internal sealed class GetSizeGuideHandler(IAppDbContext db) : IQueryHandler<GetSizeGuide, SizeGuideView>
{
    public async Task<Result<SizeGuideView>> HandleAsync(GetSizeGuide query, CancellationToken cancellationToken) =>
        await db.SizeGuides.AsNoTracking().FirstOrDefaultAsync(guide => guide.Id == query.Id, cancellationToken) is { } guide
            ? SizeGuideView.Of(guide)
            : CatalogErrors.SizeGuideNotFound;
}

internal sealed class FindSizeGuideHandler(IAppDbContext db) : IQueryHandler<FindSizeGuide, SizeGuideView>
{
    public async Task<Result<SizeGuideView>> HandleAsync(FindSizeGuide query, CancellationToken cancellationToken)
    {
        var parentId = query.CategoryId is null
            ? null
            : await db.Categories.Where(category => category.Id == query.CategoryId)
                .Select(category => category.ParentId).FirstOrDefaultAsync(cancellationToken);
        var found = await db.FindProductSizeGuideAsync(query.CategoryId, parentId, query.ProductTypeId, cancellationToken);
        return found is null ? CatalogErrors.SizeGuideNotFound : SizeGuideView.Of(found);
    }
}

internal static class SizeGuideQueries
{
    public static Task<SizeGuide?> FindProductSizeGuideAsync(
        this IAppDbContext db, int? categoryId, int? parentId, int? productTypeId, CancellationToken cancellationToken) =>
        db.SizeGuides.AsNoTracking()
            .Where(guide => (guide.CategoryId != null && (guide.CategoryId == categoryId || guide.CategoryId == parentId))
                || (guide.ProductTypeId != null && guide.ProductTypeId == productTypeId))
            .OrderBy(guide => guide.CategoryId != null && guide.CategoryId == categoryId ? 0
                : guide.CategoryId != null && guide.CategoryId == parentId ? 1 : 2)
            .FirstOrDefaultAsync(cancellationToken);
}

internal sealed class CreateSizeGuideHandler(IAppDbContext db) : ICommandHandler<CreateSizeGuide, SizeGuideView>
{
    public async Task<Result<SizeGuideView>> HandleAsync(CreateSizeGuide command, CancellationToken cancellationToken)
    {
        var parts = await new SizeGuideStore(db).PartsAsync(null, command, cancellationToken);
        if (parts.IsFailure)
        {
            return parts.Error;
        }

        var (target, title, table) = parts.Value;
        var guide = SizeGuide.Create(target, title, table, command.NotesAr, command.NotesEn);
        db.SizeGuides.Add(guide);
        await db.SaveChangesAsync(cancellationToken);
        return SizeGuideView.Of(guide);
    }
}

internal sealed class UpdateSizeGuideHandler(IAppDbContext db) : ICommandHandler<UpdateSizeGuide, SizeGuideView>
{
    public async Task<Result<SizeGuideView>> HandleAsync(UpdateSizeGuide command, CancellationToken cancellationToken)
    {
        var guide = await db.SizeGuides.FirstOrDefaultAsync(found => found.Id == command.Id, cancellationToken);
        if (guide is null)
        {
            return CatalogErrors.SizeGuideNotFound;
        }

        var parts = await new SizeGuideStore(db).PartsAsync(guide.Id, command, cancellationToken);
        if (parts.IsFailure)
        {
            return parts.Error;
        }

        var (target, title, table) = parts.Value;
        guide.Change(target, title, table, command.NotesAr, command.NotesEn);
        await db.SaveChangesAsync(cancellationToken);
        return SizeGuideView.Of(guide);
    }
}

internal sealed class DeleteSizeGuideHandler(IAppDbContext db) : ICommandHandler<DeleteSizeGuide, Unit>
{
    public async Task<Result<Unit>> HandleAsync(DeleteSizeGuide command, CancellationToken cancellationToken)
    {
        var guide = await db.SizeGuides.FirstOrDefaultAsync(found => found.Id == command.Id, cancellationToken);
        if (guide is null)
        {
            return CatalogErrors.SizeGuideNotFound;
        }

        db.SizeGuides.Remove(guide);
        await db.SaveChangesAsync(cancellationToken);
        return default(Unit);
    }
}

/// <summary>Checks shared by adding and changing a guide.</summary>
internal sealed class SizeGuideStore(IAppDbContext db)
{
    public async Task<Result<(SizeGuideTarget Target, LocalizedText Title, SizeGuideTable Table)>> PartsAsync(
        int? exceptId, ISizeGuideFields fields, CancellationToken cancellationToken)
    {
        var target = SizeGuideTarget.Create(fields.CategoryId, fields.ProductTypeId);
        if (target.IsFailure)
        {
            return target.Error;
        }

        var table = SizeGuideTable.Create(
            [.. fields.Columns!.Select(column => new SizeGuideColumn(column?.HeaderAr ?? "", column?.HeaderEn ?? ""))], fields.Rows);
        if (table.IsFailure)
        {
            return table.Error;
        }

        if (fields.CategoryId is { } categoryId && !await db.Categories.AnyAsync(category => category.Id == categoryId, cancellationToken))
        {
            return CatalogErrors.Invalid("categoryId", "There is no such category.");
        }

        if (fields.ProductTypeId is { } typeId && !await db.ProductTypes.AnyAsync(type => type.Id == typeId, cancellationToken))
        {
            return CatalogErrors.Invalid("productTypeId", "There is no such product type.");
        }

        if (await db.SizeGuides.AnyAsync(
                guide => guide.Id != exceptId
                    && ((fields.CategoryId != null && guide.CategoryId == fields.CategoryId)
                        || (fields.ProductTypeId != null && guide.ProductTypeId == fields.ProductTypeId)),
                cancellationToken))
        {
            return CatalogErrors.SizeGuideTaken;
        }

        var title = LocalizedText.Create(fields.TitleAr, fields.TitleEn, SizeGuide.MaxTitleLength).Value; // Checked by the validator.
        return (target.Value, title, table.Value);
    }
}
