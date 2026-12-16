using FluentValidation;

namespace DarKhadija.Application.Admins;

/// <summary>Limits shared by the commands and the database columns.</summary>
public static class AdminRules
{
    public const int MaxEmailLength = 256;

    public const int MaxNameLength = 100;

    internal static void ValidEmail<T>(this IRuleBuilder<T, string> rule) =>
        rule.NotEmpty().MaximumLength(MaxEmailLength).EmailAddress();

    internal static void ValidName<T>(this IRuleBuilder<T, string> rule) =>
        rule.NotEmpty().MaximumLength(MaxNameLength);
}
