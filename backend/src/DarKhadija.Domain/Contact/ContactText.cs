using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;

namespace DarKhadija.Domain.Contact;

/// <summary>What she typed in the contact form, checked (014, FR-002). It is shown as text, never as HTML or a link.</summary>
public sealed record ContactText
{
    public const int MaxNameLength = 100;

    public const int MinMessageLength = 10;

    public const int MaxMessageLength = 2000;

    public const int MaxOrderNumberLength = 30;

    private ContactText(string name, string message, string? orderNumber) =>
        (Name, Message, OrderNumber) = (name, message, orderNumber);

    public string Name { get; }

    public string Message { get; }

    /// <summary>As the shop writes it when it is a whole number, otherwise as she typed it. The order may not exist.</summary>
    public string? OrderNumber { get; }

    public static Result<ContactText> Create(string? name, string? message, string? orderNumber)
    {
        var wrong = new Dictionary<string, string[]>();
        var oneLine = name?.Trim() ?? "";
        if (oneLine.Length is 0 or > MaxNameLength || oneLine.Any(char.IsControl))
        {
            wrong["name"] = [$"1 to {MaxNameLength} characters on one line."];
        }

        var text = PlainText.Create("message", message, MaxMessageLength);
        if (text.IsFailure || text.Value is not { Length: >= MinMessageLength })
        {
            wrong["message"] = [$"{MinMessageLength} to {MaxMessageLength} characters of plain text."];
        }

        var number = orderNumber?.Trim() ?? "";
        if (number.Length > MaxOrderNumberLength || number.Any(char.IsControl))
        {
            wrong["orderNumber"] = [$"At most {MaxOrderNumberLength} characters on one line."];
        }

        return wrong.Count > 0
            ? ContactErrors.Invalid(wrong)
            : new ContactText(oneLine, text.Value!, number.Length == 0 ? null : Orders.OrderNumber.Read(number) ?? number);
    }

    /// <summary>A record would print what she typed, and its text can end up in a log.</summary>
    public override string ToString() => nameof(ContactText);
}
