namespace DarKhadija.Domain.Auth;

/// <summary>What a code allows. One sent for one purpose is worth nothing for another.</summary>
public enum OtpPurpose
{
    SignIn = 1,
    ChangePhone = 2,
    DeleteAccount = 3,
}
