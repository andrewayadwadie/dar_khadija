using System.Globalization;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Notifications;

/// <summary>What Meta takes a template for. It decides about the price, and whether she can switch it off.</summary>
public enum TemplateCategory
{
    Utility,
    Marketing,
}

/// <summary>A text that Meta has to approve, with places such as {{1}} for its values.</summary>
/// <param name="Values">How many places both texts have.</param>
/// <param name="Subject">What the email of the test mailbox calls it.</param>
/// <param name="ButtonPath">A page of the storefront without its language. The button's own value stands at its end.</param>
public sealed record WhatsAppTemplate(
    string Name, TemplateCategory Category, int Values, string TextAr, string TextEn, string ButtonAr, string ButtonEn, string ButtonPath,
    string Subject);

/// <summary>A template with its values, ready to be sent to a number.</summary>
public sealed record WhatsAppMessage(WhatsAppTemplate Template, Language Language, IReadOnlyList<string> Values, string ButtonValue)
{
    /// <summary>As she reads it, without the closing line.</summary>
    public string Text => Values.Select((value, index) => (value, index)).Aggregate(
        Language == Language.En ? Template.TextEn : Template.TextAr,
        (text, place) => text.Replace(string.Create(CultureInfo.InvariantCulture, $"{{{{{place.index + 1}}}}}"), place.value, StringComparison.Ordinal));

    public string ButtonText => Language == Language.En ? Template.ButtonEn : Template.ButtonAr;

    public string ButtonPath => Template.ButtonPath + ButtonValue;

    /// <summary>A record would print all of it, and its text can end up in a log.</summary>
    public override string ToString() => $"{nameof(WhatsAppMessage)} {Template.Name}";
}

/// <summary>
/// Every WhatsApp text of the shop (016). The Owner sends the same words to Meta from docs/design/016/README.md, and a test
/// compares the two: a text that Meta has approved is changed only together with a new approval.
/// </summary>
public static class WhatsAppTexts
{
    /// <summary>Under every message. Meta calls it the footer.</summary>
    public const string ClosingAr = "لا نقرأ الردود هنا. تواصلي معنا من موقعنا.";

    public const string ClosingEn = "We don’t read replies here. Contact us on our website.";

    /// <summary>For the old number of an account (010). Its template is named in the settings.</summary>
    public const string PhoneChangedAr =
        "تغيّر رقم الهاتف في حسابكِ على دار خديجة، ولم يعد هذا الرقم مرتبطاً به. إن لم يكن هذا بطلب منكِ، فتواصلي معنا من موقعنا في أقرب وقت.";

    public const string PhoneChangedEn =
        "The phone number of your Dar Khadija account was changed, and this number no longer belongs to it. If you didn’t ask for this, contact us on our website as soon as you can.";

    private static readonly WhatsAppTemplate Placed = AboutOrder(
        "dk_order_placed", 2, "وصلنا الطلب",
        "وصلنا طلبكِ رقم {{1}} في دار خديجة. المبلغ المطلوب نقداً عند الاستلام {{2}}. سنخبركِ هنا حين نؤكده.",
        "We received your order {{1}} at Dar Khadija. Amount to pay in cash on delivery: {{2}}. We’ll message you here when we confirm it.");

    private static readonly WhatsAppTemplate PlacedWithCoupon = AboutOrder(
        "dk_order_placed_coupon", 3, Placed.Subject,
        "وصلنا طلبكِ رقم {{1}} في دار خديجة. المبلغ المطلوب نقداً عند الاستلام {{2}}، بعد خصم {{3}} بالكوبون. سنخبركِ هنا حين نؤكده.",
        "We received your order {{1}} at Dar Khadija. Amount to pay in cash on delivery: {{2}}, after {{3}} off with your coupon. We’ll message you here when we confirm it.");

    private static readonly WhatsAppTemplate Confirmed = AboutOrder(
        "dk_order_confirmed", 1, "تأكيد الطلب",
        "أكدنا طلبكِ رقم {{1}} من دار خديجة، وسنبدأ تجهيزه. سنخبركِ هنا حين يخرج للتوصيل.",
        "Your order {{1}} from Dar Khadija is confirmed, and we’ll start preparing it. We’ll message you here when it is out for delivery.");

    private static readonly WhatsAppTemplate Shipped = AboutOrder(
        "dk_order_shipped", 1, "خرج للتوصيل",
        "خرج طلبكِ رقم {{1}} من دار خديجة للتوصيل. تجدين المبلغ المطلوب عند الاستلام في صفحة الطلب.",
        "Your order {{1}} from Dar Khadija is out for delivery. You’ll find the amount to pay on the order page.");

    private static readonly WhatsAppTemplate Delivered = AboutOrder(
        "dk_order_delivered", 1, "تم التوصيل",
        "تم توصيل طلبكِ رقم {{1}} من دار خديجة. إن وجدتِ مشكلة في أي قطعة، فتواصلي معنا من صفحة الطلب.",
        "Your order {{1}} from Dar Khadija was delivered. If anything is wrong with a piece, contact us from the order page.");

    private static readonly WhatsAppTemplate Cancelled = AboutOrder(
        "dk_order_cancelled", 1, "أُلغي الطلب",
        "أُلغي طلبكِ رقم {{1}} من دار خديجة، ولا تدفعين شيئاً. إن لم تتوقعي ذلك، فتواصلي معنا من صفحة الطلب.",
        "Your order {{1}} from Dar Khadija is cancelled, and you pay nothing. If you didn’t expect this, contact us from the order page.");

    private static readonly WhatsAppTemplate BackAgain = new(
        "dk_back_in_stock", TemplateCategory.Marketing, 2,
        "المنتج الذي انتظرتِه متوفر من جديد في دار خديجة: {{1}}. اللون والمقاس: {{2}}. قد تنفد الكمية مرة أخرى، ولا نحجز قطعة لكِ. هذا هو التنبيه الوحيد الذي طلبتِه.",
        "The item you waited for is back at Dar Khadija: {{1}}. Colour and size: {{2}}. It may sell out again, and we don’t hold one for you. This is the only alert you asked for.",
        "افتحي المنتج", "View item", "/p/", "متوفر من جديد");

    public static IReadOnlyList<WhatsAppTemplate> All { get; } =
        [Placed, PlacedWithCoupon, Confirmed, Shipped, Delivered, Cancelled, BackAgain];

    /// <param name="amount">What she pays when the order arrives.</param>
    /// <param name="discount">What her coupon took off, also off the delivery; 0 without one.</param>
    public static WhatsAppMessage ForOrder(
        OrderNotificationType type, string orderNumber, decimal amount, decimal discount, Language language) => type switch
        {
            OrderNotificationType.Placed when discount > 0 => new(
                PlacedWithCoupon, language, [orderNumber, ShopMoney.Write(amount, language), ShopMoney.Write(discount, language)], orderNumber),
            OrderNotificationType.Placed => new(Placed, language, [orderNumber, ShopMoney.Write(amount, language)], orderNumber),
            OrderNotificationType.Confirmed => new(Confirmed, language, [orderNumber], orderNumber),
            OrderNotificationType.Shipped => new(Shipped, language, [orderNumber], orderNumber),
            OrderNotificationType.Delivered => new(Delivered, language, [orderNumber], orderNumber),
            OrderNotificationType.Cancelled => new(Cancelled, language, [orderNumber], orderNumber),
            _ => throw new ArgumentOutOfRangeException(nameof(type), type, "It has no words yet."),
        };

    /// <summary>
    /// Colour and size as an alert names them. WhatsApp takes no empty value, so a product without either has words too.
    /// </summary>
    public static string Choice(string? color, string? size, Language language)
    {
        var chosen = string.Join(language == Language.En ? ", " : "، ", new[] { color, size }.Where(value => !string.IsNullOrWhiteSpace(value)));
        return chosen.Length > 0 ? chosen : language == Language.En ? "One size" : "مقاس واحد";
    }

    /// <param name="choice">From <see cref="Choice"/>, such as "Black, M".</param>
    /// <param name="page">The product's slug, with colour and size chosen.</param>
    public static WhatsAppMessage BackInStock(string product, string choice, string page, Language language) =>
        new(BackAgain, language, [product, choice], page);

    private static WhatsAppTemplate AboutOrder(string name, int values, string subject, string textAr, string textEn) => new(
        name, TemplateCategory.Utility, values, textAr, textEn, "افتحي الطلب", "Open order", "/account/orders/", subject);
}
