using DarKhadija.Domain.Auth;
using FluentValidation;

namespace DarKhadija.Application.Customers.Auth;

/// <summary>A command that gives back a code that was sent.</summary>
internal interface ICodeAnswer
{
    string ChallengeId { get; }

    string Code { get; }
}

internal abstract class CodeAnswerValidator<TCommand> : AbstractValidator<TCommand>
    where TCommand : ICodeAnswer
{
    protected CodeAnswerValidator()
    {
        RuleFor(command => command.ChallengeId).NotEmpty().MaximumLength(128);
        RuleFor(command => command.Code).Must(OtpPolicy.IsCode).WithMessage($"Enter {OtpPolicy.CodeLength} digits.");
    }
}
