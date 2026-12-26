using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Contact;

/// <summary>The body of POST /contact.</summary>
/// <param name="SendKey">Made by the browser for one text. The same key never makes a second message.</param>
/// <param name="Name">1 to 100 characters on one line.</param>
/// <param name="Phone">An Egyptian mobile as she writes it, or any other number with its country code.</param>
/// <param name="Message">10 to 2,000 characters of plain text.</param>
/// <param name="OrderNumber">At most 30 characters. Nobody is told whether there is such an order.</param>
public sealed record SendContactMessageBody(
    Guid SendKey, string Name, string Phone, ContactMessageType Type, string Message, string? OrderNumber = null)
{
    public SendContactMessage ToCommand(Language language) => new(SendKey, Name, Phone, Type, Message, OrderNumber, language);

    /// <summary>A record would print what she typed, and its text can end up in a log.</summary>
    public override string ToString() => nameof(SendContactMessageBody);
}

/// <summary>
/// Saves what a shopper wrote on the contact page and promises the brand its email (014, FR-003). Without a transaction
/// around it, because a repeated one would count a try twice.
/// </summary>
/// <param name="Language">Of the page. The staff answer in it.</param>
public sealed record SendContactMessage(
    Guid SendKey, string Name, string Phone, ContactMessageType Type, string Message, string? OrderNumber, Language Language)
    : ICommand<Unit>, IWithoutTransaction
{
    public override string ToString() => nameof(SendContactMessage);
}

/// <summary>The brand should hear about this message.</summary>
public sealed record ContactMessageReceived(int MessageId) : IOutboxEvent
{
    public static string Type => "contact.message-received";
}

internal sealed class SendContactMessageValidator : AbstractValidator<SendContactMessage>
{
    public SendContactMessageValidator()
    {
        RuleFor(command => command.SendKey).NotEmpty();
        RuleFor(command => command.Type).IsInEnum();
    }
}

internal sealed class SendContactMessageHandler(
    IAppDbContext db, IShopper shopper, ICurrentCustomer caller, IContactLimits limits, ICustomerLocks customers, IOutbox outbox,
    IClock clock)
    : ICommandHandler<SendContactMessage, Unit>
{
    public async Task<Result<Unit>> HandleAsync(SendContactMessage command, CancellationToken cancellationToken)
    {
        // What is refused for its text costs no try.
        var text = ContactText.Create(command.Name, command.Message, command.OrderNumber);
        if (text.IsFailure)
        {
            return text.Error;
        }

        var phone = PhoneNumber.Create(command.Phone);
        if (phone.IsFailure)
        {
            return phone.Error;
        }

        if (await IsSavedAsync(command.SendKey, cancellationToken))
        {
            return new Unit(); // The answer was lost, and she sends it again.
        }

        var her = shopper.Current ?? ShopperId.NewGuest();
        if (await limits.CountAsync(her, phone.Value, caller.Ip ?? "unknown", cancellationToken) is { } wait)
        {
            return ContactErrors.TooManySent(wait);
        }

        try
        {
            var saved = await db.ExecuteInTransactionAsync(
                token => SaveAsync(command, her, text.Value, phone.Value, token), cancellationToken);
            if (saved.IsSuccess)
            {
                shopper.Keep(her); // Or the limit per visitor would count nothing.
            }

            return saved;
        }
        catch (DbUpdateException)
        {
            // Two sendings of one text at the same moment: the other one has the key.
            if (await IsSavedAsync(command.SendKey, cancellationToken))
            {
                return new Unit();
            }

            throw;
        }
    }

    private Task<bool> IsSavedAsync(Guid sendKey, CancellationToken cancellationToken) =>
        db.ContactMessages.AnyAsync(message => message.SendKey == sendKey, cancellationToken);

    private async Task<Result<Unit>> SaveAsync(
        SendContactMessage command, ShopperId her, ContactText text, PhoneNumber phone, CancellationToken cancellationToken)
    {
        if (her.CustomerId is { } id && await customers.LockAsync(id, cancellationToken) is not { MaySignIn: true })
        {
            return CustomerErrors.SessionEnded;
        }

        var hasBrandEmail = await db.SiteSettings.AnyAsync(settings => settings.BrandEmail != null, cancellationToken);

        // Nobody has checked yet whether a person sent it; that comes with the check itself.
        var message = ContactMessage.Send(
            command.SendKey, her.CustomerId, text, phone, command.Type, command.Language, isChecked: false, hasBrandEmail, clock.UtcNow);
        db.ContactMessages.Add(message);
        await db.SaveChangesAsync(cancellationToken); // The promise needs its id.
        if (hasBrandEmail)
        {
            outbox.Add(new ContactMessageReceived(message.Id));
            await db.SaveChangesAsync(cancellationToken);
        }

        return new Unit();
    }
}
