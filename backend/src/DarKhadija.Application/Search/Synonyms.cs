using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Search;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Search;

/// <param name="Words">As the admin wrote them.</param>
public sealed record SynonymGroupView(int Id, IReadOnlyList<string> Words)
{
    internal static SynonymGroupView Of(SynonymGroup group) =>
        new(group.Id, [.. group.Words.OrderBy(word => word.Id).Select(word => word.Word)]);
}

/// <summary>Every group of words that mean the same, the newest first.</summary>
public sealed record ListSynonymGroups : IQuery<IReadOnlyList<SynonymGroupView>>;

/// <summary>From now on a search for one of these words finds the others too (008 FR-013). No product is saved.</summary>
public sealed record CreateSynonymGroup(IReadOnlyList<string> Words) : ICommand<SynonymGroupView>, IPublicCatalogChange;

public sealed record UpdateSynonymGroup(int Id, IReadOnlyList<string> Words) : ICommand<SynonymGroupView>, IPublicCatalogChange;

public sealed record DeleteSynonymGroup(int Id) : ICommand<Unit>, IPublicCatalogChange;

internal sealed class ListSynonymGroupsHandler(IAppDbContext db) : IQueryHandler<ListSynonymGroups, IReadOnlyList<SynonymGroupView>>
{
    public async Task<Result<IReadOnlyList<SynonymGroupView>>> HandleAsync(ListSynonymGroups query, CancellationToken cancellationToken)
    {
        var groups = await db.SynonymGroups.AsNoTracking().OrderByDescending(group => group.Id).ToListAsync(cancellationToken);
        return Result.Success<IReadOnlyList<SynonymGroupView>>([.. groups.Select(SynonymGroupView.Of)]);
    }
}

internal sealed class CreateSynonymGroupHandler(IAppDbContext db) : ICommandHandler<CreateSynonymGroup, SynonymGroupView>
{
    public async Task<Result<SynonymGroupView>> HandleAsync(CreateSynonymGroup command, CancellationToken cancellationToken)
    {
        var group = SynonymGroup.Create(command.Words);
        if (group.IsFailure)
        {
            return group.Error;
        }

        if (await TakenAsync(db, group.Value, cancellationToken) is { } taken)
        {
            return SearchErrors.SynonymWordTaken(taken);
        }

        db.SynonymGroups.Add(group.Value);
        await db.SaveChangesAsync(cancellationToken);
        return SynonymGroupView.Of(group.Value);
    }

    /// <summary>The first word of this group that another group has, as it is written here.</summary>
    internal static async Task<string?> TakenAsync(IAppDbContext db, SynonymGroup group, CancellationToken cancellationToken)
    {
        var words = group.Words.Select(word => word.NormalizedWord).ToList();
        var taken = await db.SynonymGroups.AsNoTracking().Where(other => other.Id != group.Id)
            .SelectMany(other => other.Words).Where(word => words.Contains(word.NormalizedWord))
            .Select(word => word.NormalizedWord).ToListAsync(cancellationToken);
        return group.Words.FirstOrDefault(word => taken.Contains(word.NormalizedWord))?.Word;
    }
}

internal sealed class UpdateSynonymGroupHandler(IAppDbContext db) : ICommandHandler<UpdateSynonymGroup, SynonymGroupView>
{
    public async Task<Result<SynonymGroupView>> HandleAsync(UpdateSynonymGroup command, CancellationToken cancellationToken)
    {
        var group = await db.SynonymGroups.FirstOrDefaultAsync(found => found.Id == command.Id, cancellationToken);
        if (group is null)
        {
            return SearchErrors.SynonymGroupNotFound;
        }

        var changed = group.Change(command.Words);
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        if (await CreateSynonymGroupHandler.TakenAsync(db, group, cancellationToken) is { } taken)
        {
            return SearchErrors.SynonymWordTaken(taken);
        }

        await db.SaveChangesAsync(cancellationToken);
        return SynonymGroupView.Of(group);
    }
}

internal sealed class DeleteSynonymGroupHandler(IAppDbContext db) : ICommandHandler<DeleteSynonymGroup, Unit>
{
    public async Task<Result<Unit>> HandleAsync(DeleteSynonymGroup command, CancellationToken cancellationToken)
    {
        var group = await db.SynonymGroups.FirstOrDefaultAsync(found => found.Id == command.Id, cancellationToken);
        if (group is null)
        {
            return SearchErrors.SynonymGroupNotFound;
        }

        db.SynonymGroups.Remove(group);
        await db.SaveChangesAsync(cancellationToken);
        return default(Unit);
    }
}
