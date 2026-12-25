using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Common;
using FluentValidation;

namespace DarKhadija.Application.Reviews.Admin;

/// <summary>The body of PUT /reviews/{id}/note.</summary>
/// <param name="Note">At most 500 characters. Empty takes it away.</param>
public sealed record SaveReviewNoteBody(string Version, string? Note = null)
{
    public SaveReviewNote ToCommand(int id) => new(id, Note, Version);
}

/// <summary>What the staff tell each other about a review (013, US2). She never sees it, and the shop does not change.</summary>
public sealed record SaveReviewNote(int Id, string? Note, string Version) : ICommand<AdminReviewView>;

/// <remarks>The note itself is checked where it is written, after its line ends were made alike.</remarks>
internal sealed class SaveReviewNoteValidator : AbstractValidator<SaveReviewNote>
{
    public SaveReviewNoteValidator() => RuleFor(command => command.Version).RowVersion();
}

internal sealed class SaveReviewNoteHandler(IAppDbContext db, ReviewDesk desk) : ICommandHandler<SaveReviewNote, AdminReviewView>
{
    public async Task<Result<AdminReviewView>> HandleAsync(SaveReviewNote command, CancellationToken cancellationToken)
    {
        var changed = await desk.ChangeOneAsync(
            db, command.Id, command.Version, review => review.WriteNote(command.Note), cancellationToken);
        return changed.IsFailure ? changed.Error : changed.Value.View;
    }
}
