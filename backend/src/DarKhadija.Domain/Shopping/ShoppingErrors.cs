using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Shopping;

public static class ShoppingErrors
{
    public static readonly Error LineFull = new(
        "CART_LIMIT_QUANTITY", "One line cannot hold that many pieces.", ErrorType.Conflict);

    public static readonly Error CartFull = new(
        "CART_LIMIT_LINES", "The bag cannot hold another line.", ErrorType.Conflict);

    public static readonly Error FavoritesFull = new(
        "FAVORITES_LIMIT", "The favourites cannot hold another product.", ErrorType.Conflict);

    public static readonly Error LineNotFound = new("CART_LINE_NOT_FOUND", "The bag has no such line.", ErrorType.NotFound);

    /// <summary>Other calls kept changing the same line while this one was being saved.</summary>
    public static readonly Error LineBusy = new(
        "CONCURRENCY_CONFLICT", "This line is being changed elsewhere. Try again.", ErrorType.Conflict);
}
