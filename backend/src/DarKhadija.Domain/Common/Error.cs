using System.Text.RegularExpressions;

namespace DarKhadija.Domain.Common;

/// <summary>An expected failure. <see cref="Code"/> is stable: the frontends translate it.</summary>
public sealed partial record Error
{
    public Error(string code, string message, ErrorType type)
    {
        if (!CodePattern().IsMatch(code))
        {
            throw new ArgumentException($"Error code '{code}' must be UPPER_SNAKE_CASE.", nameof(code));
        }

        Code = code;
        Message = message;
        Type = type;
    }

    public string Code { get; }

    /// <summary>English text for developers, never shown to shoppers.</summary>
    public string Message { get; }

    public ErrorType Type { get; }

    /// <summary>Messages per camelCase field name, for validation failures.</summary>
    public IReadOnlyDictionary<string, string[]>? Fields { get; init; }

    /// <summary>When a locked account may try again, in UTC. Only AUTH_LOCKED has it.</summary>
    public DateTime? LockoutEndsAt { get; init; }

    /// <summary>What is still needed, as stable keys such as "nameEn" or "image". Only PRODUCT_NOT_PUBLISHABLE has it.</summary>
    public IReadOnlyList<string>? Missing { get; init; }

    /// <summary>How many products still use what was to be deleted. Only LOOKUP_IN_USE has it.</summary>
    public int? ProductCount { get; init; }

    /// <summary>How long to wait before trying again. Only OTP_COOLDOWN, OTP_RATE_LIMITED, RATE_LIMITED and what the
    /// outbox has to leave alone for a while have it.</summary>
    public TimeSpan? RetryAfter { get; init; }

    /// <summary>How many tries a code still has. Only OTP_INVALID has it.</summary>
    public int? AttemptsLeft { get; init; }

    /// <summary>The pounds or pieces a bag still needs. Only COUPON_MIN_SUBTOTAL and COUPON_MIN_ITEMS have it.</summary>
    public decimal? Remaining { get; init; }

    [GeneratedRegex(@"\A[A-Z][A-Z0-9]*(_[A-Z0-9]+)*\z")]
    private static partial Regex CodePattern();
}
