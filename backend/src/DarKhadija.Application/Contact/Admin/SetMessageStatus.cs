using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Contact;
using FluentValidation;

namespace DarKhadija.Application.Contact.Admin;

/// <summary>The body of PUT /messages/{id}/status.</summary>
public sealed record SetMessageStatusBody(ContactMessageStatus Status, string Version)
{
    public SetMessageStatus ToCommand(int id) => new(id, Status, Version);
}

/// <summary>How far the staff are with a message, set by hand (014, FR-004). Spam can only become New again (FR-009).</summary>
public sealed record SetMessageStatus(int Id, ContactMessageStatus Status, string Version) : ICommand<AdminMessageView>;

internal sealed class SetMessageStatusValidator : AbstractValidator<SetMessageStatus>
{
    public SetMessageStatusValidator()
    {
        RuleFor(command => command.Status).IsInEnum();
        RuleFor(command => command.Version).RowVersion();
    }
}

internal sealed class SetMessageStatusHandler(IAppDbContext db, ICurrentAdmin admin, IClock clock)
    : ICommandHandler<SetMessageStatus, AdminMessageView>
{
    public Task<Result<AdminMessageView>> HandleAsync(SetMessageStatus command, CancellationToken cancellationToken) =>
        db.ChangeMessageAsync(
            command.Id, command.Version, message => message.SetStatus(command.Status, admin.WhoHandles(), clock.UtcNow), cancellationToken);
}
