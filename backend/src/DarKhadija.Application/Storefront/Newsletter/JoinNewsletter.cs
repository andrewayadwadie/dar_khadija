using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Newsletter;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;

namespace DarKhadija.Application.Storefront.Newsletter;

public sealed record JoinNewsletter(string? Phone, string Locale) : ICommand<Unit>;

internal sealed class JoinNewsletterValidator : AbstractValidator<JoinNewsletter>
{
    public JoinNewsletterValidator() =>
        RuleFor(command => command.Locale).Must(locale => locale is "ar" or "en")
            .WithMessage("Choose ar or en.");
}

internal sealed class JoinNewsletterHandler(INewsletterSubscriptions subscriptions, IClock clock)
    : ICommandHandler<JoinNewsletter, Unit>
{
    public async Task<Result<Unit>> HandleAsync(JoinNewsletter command, CancellationToken cancellationToken)
    {
        var locale = command.Locale == "en" ? Language.En : Language.Ar;
        var subscriber = NewsletterSubscriber.Join(command.Phone, locale, clock.UtcNow);
        if (subscriber.IsFailure)
        {
            return subscriber.Error;
        }

        await subscriptions.AddIfMissingAsync(subscriber.Value, cancellationToken);
        return new Unit();
    }
}
