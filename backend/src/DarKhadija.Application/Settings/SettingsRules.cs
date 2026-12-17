using System.Linq.Expressions;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;

namespace DarKhadija.Application.Settings;

/// <summary>Checks shared by the settings commands. Each failure names the field she has to correct.</summary>
internal static class SettingsRules
{
    public static void OptionalEmail<T>(this IRuleBuilder<T, string?> rule) => rule
        .Must(value => string.IsNullOrWhiteSpace(value) || EmailAddress.Create(value).IsSuccess)
        .WithMessage("The email address is not valid.");

    public static void OptionalWebAddress<T>(this IRuleBuilder<T, string?> rule) => rule
        .Must(value => string.IsNullOrWhiteSpace(value) || WebAddress.Create(value).IsSuccess)
        .WithMessage("The address must be a full https address.");

    /// <summary>A picture that was uploaded here, or none.</summary>
    public static void OptionalPicture<T>(this IRuleBuilder<T, string?> rule, IFileStorage storage) => rule
        .Must(value => string.IsNullOrWhiteSpace(value) || (WebAddress.Create(value).IsSuccess && storage.Owns(value)))
        .WithMessage("The picture must be one that was uploaded here.");

    /// <summary>SQL Server's eight bytes as they were handed out, in hexadecimal.</summary>
    public static void RowVersion<T>(this IRuleBuilder<T, string> rule) => rule
        .Must(value => value is { Length: 16 } && value.All(char.IsAsciiHexDigit))
        .WithMessage("The version is not one that this API gave.");

    /// <summary>Both languages or neither, each within the limit.</summary>
    public static void OptionalText<T>(
        this AbstractValidator<T> validator,
        Expression<Func<T, string?>> ar, Expression<Func<T, string?>> en, int maxLength)
    {
        var (readAr, readEn) = (ar.Compile(), en.Compile());
        validator.RuleFor(ar).MaximumLength(maxLength);
        validator.RuleFor(en).MaximumLength(maxLength);
        validator.RuleFor(ar).NotEmpty().When(command => !string.IsNullOrWhiteSpace(readEn(command)));
        validator.RuleFor(en).NotEmpty().When(command => !string.IsNullOrWhiteSpace(readAr(command)));
    }

    /// <summary>Null for an empty field. Only for values a validator has accepted.</summary>
    public static LocalizedText? TextOrNull(string? ar, string? en, int maxLength) =>
        string.IsNullOrWhiteSpace(ar) && string.IsNullOrWhiteSpace(en) ? null : LocalizedText.Create(ar, en, maxLength).Value;

    /// <summary>Trimmed, or null for an empty field.</summary>
    public static string? TrimmedOrNull(string? input) => string.IsNullOrWhiteSpace(input) ? null : input.Trim();

    /// <inheritdoc cref="TextOrNull"/>
    public static T? ValueOrNull<T>(string? input, Func<string?, Result<T>> create)
        where T : class =>
        string.IsNullOrWhiteSpace(input) ? null : create(input).Value;
}
