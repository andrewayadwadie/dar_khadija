namespace DarKhadija.Domain.Auditing;

/// <summary>Stable names: the dashboard translates them.</summary>
public static class AuditActions
{
    public const string Created = nameof(Created);
    public const string Updated = nameof(Updated);
    public const string Deleted = nameof(Deleted);
    public const string ImageUploaded = nameof(ImageUploaded);
    public const string OrdersExported = nameof(OrdersExported);
    public const string CouponUsesExported = nameof(CouponUsesExported);
    public const string CouponCodesExported = nameof(CouponCodesExported);
    public const string CustomersExported = nameof(CustomersExported);
    public const string ReportExported = nameof(ReportExported);

    /// <summary>With her id and without the reason (015).</summary>
    public const string CustomerBlocked = nameof(CustomerBlocked);
    public const string CustomerUnblocked = nameof(CustomerUnblocked);

    /// <summary>A WhatsApp message about an order, with the order's id and the step it tells of (016).</summary>
    public const string OrderMessageResent = nameof(OrderMessageResent);

    public const string SignedIn = nameof(SignedIn);
    public const string SignInFailed = nameof(SignInFailed);
    public const string LockedOut = nameof(LockedOut);
    public const string SignedOut = nameof(SignedOut);
    public const string SignedOutEverywhere = nameof(SignedOutEverywhere);

    /// <summary>She ended one of her own sessions from the list on her profile (016). It names no device.</summary>
    public const string SessionEnded = nameof(SessionEnded);

    public const string PasswordChanged = nameof(PasswordChanged);
    public const string PasswordReset = nameof(PasswordReset);
    public const string TwoFactorTurnedOn = nameof(TwoFactorTurnedOn);
    public const string TwoFactorTurnedOff = nameof(TwoFactorTurnedOff);
    public const string RecoveryCodesReplaced = nameof(RecoveryCodesReplaced);
    public const string RecoveryCodeUsed = nameof(RecoveryCodeUsed);

    /// <summary>An old refresh token came back, so the session was ended.</summary>
    public const string SessionReused = nameof(SessionReused);
}
