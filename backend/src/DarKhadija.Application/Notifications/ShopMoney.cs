using System.Globalization;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Notifications;

/// <summary>
/// Pounds as the shop writes them (formatMoney of the frontend's i18n package): piastres only when there are some, and in
/// Arabic with Arabic digits. Written out, because servers bring different language data.
/// </summary>
public static class ShopMoney
{
    public static string Write(decimal amount, Language language)
    {
        var digits = amount.ToString(amount == decimal.Truncate(amount) ? "#,0" : "#,0.00", CultureInfo.InvariantCulture);
        return language == Language.En ? $"{digits} EGP" : $"{string.Concat(digits.Select(ToArabic))} ج.م";
    }

    private static char ToArabic(char sign) => sign switch
    {
        ',' => '٬',
        '.' => '٫',
        >= '0' and <= '9' => (char)(sign - '0' + '٠'),
        _ => sign,
    };
}
