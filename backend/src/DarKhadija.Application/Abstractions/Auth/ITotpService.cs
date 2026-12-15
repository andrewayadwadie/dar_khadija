using DarKhadija.Domain.Admins;

namespace DarKhadija.Application.Abstractions.Auth;

/// <summary>Codes from an authenticator app.</summary>
public interface ITotpService
{
    NewTotpSecret CreateSecret(AdminUser admin);

    /// <summary>The time step the code belongs to, or null when it is wrong. One step of clock difference is accepted.</summary>
    long? FindStep(AdminUser admin, string code);
}

/// <param name="Protected">Encrypted, for the database.</param>
/// <param name="Key">To type into the app by hand.</param>
/// <param name="Address">The otpauth address inside the QR image.</param>
/// <param name="QrImage">A PNG as a data address.</param>
public sealed record NewTotpSecret(string Protected, string Key, string Address, string QrImage);
