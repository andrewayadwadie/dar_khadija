using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Customers;

/// <summary>What a customer says about herself, checked (010, FR-003).</summary>
public sealed record CustomerDetails
{
    public const int MinNameLength = 2;

    public const int MaxNameLength = 100;

    public const int MinAge = 13;

    public const int MaxAge = 120;

    private CustomerDetails(string fullName, DateOnly dateOfBirth, Gender gender, EmailAddress? email) =>
        (FullName, DateOfBirth, Gender, Email) = (fullName, dateOfBirth, gender, email);

    public string FullName { get; }

    public DateOnly DateOfBirth { get; }

    public Gender Gender { get; }

    public EmailAddress? Email { get; }

    /// <param name="today">The date in Cairo.</param>
    public static Result<CustomerDetails> Create(
        string? fullName, DateOnly dateOfBirth, Gender gender, string? email, DateOnly today)
    {
        var wrong = new Dictionary<string, string[]>();
        var name = fullName?.Trim() ?? "";
        if (name.Length is < MinNameLength or > MaxNameLength || name.Any(char.IsControl))
        {
            wrong["fullName"] = [$"{MinNameLength} to {MaxNameLength} characters on one line."];
        }

        if (dateOfBirth > today || dateOfBirth.AddYears(MaxAge + 1) <= today)
        {
            wrong["dateOfBirth"] = [$"Not in the future and not over {MaxAge} years ago."];
        }

        if (!Enum.IsDefined(gender))
        {
            wrong["gender"] = ["Female or male."];
        }

        EmailAddress? address = null;
        if (!string.IsNullOrWhiteSpace(email))
        {
            var parsed = EmailAddress.Create(email);
            if (parsed.IsSuccess)
            {
                address = parsed.Value;
            }
            else
            {
                wrong["email"] = [parsed.Error.Message];
            }
        }

        if (wrong.Count > 0)
        {
            return CustomerErrors.Invalid(wrong);
        }

        return dateOfBirth.AddYears(MinAge) <= today
            ? new CustomerDetails(name, dateOfBirth, gender, address)
            : CustomerErrors.AgeTooYoung;
    }

    /// <summary>
    /// Whoever was born until this day is at least so old, for a query by age (015). Like above, somebody born on
    /// 29 February has her birthday on the 28th in other years.
    /// </summary>
    public static DateOnly LatestBirthday(int age, DateOnly today)
    {
        var day = today.AddYears(-age);
        return day.AddDays(1).AddYears(age) <= today ? day.AddDays(1) : day;
    }
}
