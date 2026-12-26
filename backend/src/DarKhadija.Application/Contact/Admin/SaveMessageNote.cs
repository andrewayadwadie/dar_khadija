using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Common;
using FluentValidation;

namespace DarKhadija.Application.Contact.Admin;

/// <summary>The body of PUT /messages/{id}/note.</summary>
/// <param name="Note">At most 500 characters. Empty takes it away.</param>
public sealed record SaveMessageNoteBody(string Version, string? Note = null)
{
    public SaveMessageNote ToCommand(int id) => new(id, Note, Version);
}

/// <summary>What the staff tell each other about a message (014, FR-004). She never sees it.</summary>
public sealed record SaveMessageNote(int Id, string? Note, string Version) : ICommand<AdminMessageView>;

/// <remarks>The note itself is checked where it is written, after its line ends were made alike.</remarks>
internal sealed class SaveMessageNoteValidator : AbstractValidator<SaveMessageNote>
{
    public SaveMessageNoteValidator() => RuleFor(command => command.Version).RowVersion();
}

internal sealed class SaveMessageNoteHandler(IAppDbContext db, IClock clock) : ICommandHandler<SaveMessageNote, AdminMessageView>
{
    public Task<Result<AdminMessageView>> HandleAsync(SaveMessageNote command, CancellationToken cancellationToken) =>
        db.ChangeMessageAsync(
            command.Id, command.Version, message => message.WriteNote(command.Note, clock.UtcNow), cancellationToken);
}
