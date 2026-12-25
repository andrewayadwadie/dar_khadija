using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Orders;

/// <summary>A note on an order: several lines of plain text.</summary>
internal static class OrderNote
{
    /// <summary>Trimmed, or null when nothing was typed.</summary>
    /// <param name="field">The name a refusal carries.</param>
    public static Result<string?> Create(string field, string? typed, int maxLength) => PlainText.Create(field, typed, maxLength);
}
