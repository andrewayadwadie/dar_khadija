namespace DarKhadija.Api.Middleware;

/// <summary>The body of every error response (RFC 9457 plus code and traceId). See contracts/errors.md.</summary>
internal sealed record Problem
{
    public string Type { get; init; } = "about:blank";

    public required string Title { get; init; }

    public required int Status { get; init; }

    public string? Detail { get; init; }

    public string? Instance { get; init; }

    /// <summary>Stable and machine-readable; the frontends translate it.</summary>
    public required string Code { get; init; }

    /// <summary>The correlation id, also sent as X-Correlation-Id.</summary>
    public required string TraceId { get; init; }

    /// <summary>Validation messages by camelCase field name.</summary>
    public IReadOnlyDictionary<string, string[]>? Errors { get; init; }

    /// <summary>Only with AUTH_LOCKED: when she can try again, in UTC and whole seconds.</summary>
    public DateTime? LockoutEndsAt { get; init; }

    /// <summary>Only with PRODUCT_NOT_PUBLISHABLE: what publishing still needs, as stable keys.</summary>
    public IReadOnlyList<string>? Missing { get; init; }

    /// <summary>Only with LOOKUP_IN_USE: how many products use the item, deleted ones included.</summary>
    public int? ProductCount { get; init; }

    /// <summary>Only with a 429: how long to wait before trying again, as in the Retry-After header.</summary>
    public int? RetryAfterSeconds { get; init; }

    /// <summary>Only with OTP_INVALID: how many tries the code still has.</summary>
    public int? AttemptsLeft { get; init; }

    /// <summary>Only with COUPON_MIN_SUBTOTAL and COUPON_MIN_ITEMS: the pounds or pieces the bag still needs.</summary>
    public decimal? Remaining { get; init; }
}
