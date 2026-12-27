namespace DarKhadija.Domain.Auth;

/// <summary>The rules of the codes sent over WhatsApp (010, FR-002 and FR-002a).</summary>
public static class OtpPolicy
{
    public const int CodeLength = 6;

    public const int MaxTries = 5;

    public const int SendsPerPhone = 5;

    /// <summary>Generous, because everyone on one mobile network may share an address.</summary>
    public const int SendsPerAddress = 30;

    /// <summary>The usual hourly cap of the whole shop. The server configuration may set another.</summary>
    public const int SendsPerShop = 300;

    public static readonly TimeSpan CodeLifetime = TimeSpan.FromMinutes(5);

    public static readonly TimeSpan ResendAfter = TimeSpan.FromSeconds(60);

    /// <summary>The time in which the three numbers of sends are counted.</summary>
    public static readonly TimeSpan SendWindow = TimeSpan.FromHours(1);

    /// <summary>How long she has to complete her profile after a correct code.</summary>
    public static readonly TimeSpan RegistrationLifetime = TimeSpan.FromMinutes(15);

    /// <summary>How long a guest may ask for more alerts with the number she confirmed (016, FR-002).</summary>
    public static readonly TimeSpan ProvenPhoneLifetime = TimeSpan.FromHours(24);

    public static int TriesLeft(int wrongTries) => Math.Max(0, MaxTries - wrongTries);

    /// <summary>
    /// The last third is kept for phones that have an account, so an attack with invented numbers cannot lock
    /// customers out.
    /// </summary>
    public static int ShopLimit(int sendsPerShop, bool forCustomer) =>
        forCustomer ? sendsPerShop : sendsPerShop - (sendsPerShop / 3);

    public static bool IsCode(string? text) => text is { Length: CodeLength } && text.All(char.IsAsciiDigit);
}
