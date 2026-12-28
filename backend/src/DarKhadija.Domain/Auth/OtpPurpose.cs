namespace DarKhadija.Domain.Auth;

/// <summary>What a code allows. One sent for one purpose is worth nothing for another.</summary>
public enum OtpPurpose
{
    SignIn = 1,
    ChangePhone = 2,
    DeleteAccount = 3,

    /// <summary>A guest who wants to know when a size is back (016).</summary>
    BackInStock = 4,
}
