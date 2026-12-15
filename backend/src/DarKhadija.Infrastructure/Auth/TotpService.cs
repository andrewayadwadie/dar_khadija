using System.Buffers.Binary;
using System.Security.Cryptography;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using OtpNet;
using QRCoder;

namespace DarKhadija.Infrastructure.Auth;

internal sealed class TotpService(AuthKeys keys, IClock clock) : ITotpService
{
    private const string Issuer = "Dar Khadija";

    private const int SecretLength = 20;

    private const int PixelsPerModule = 8;

    /// <summary>One step of 30 seconds before and after, for phones whose clock is slightly off.</summary>
    private static readonly VerificationWindow Window = new(previous: 1, future: 1);

    public NewTotpSecret CreateSecret(AdminUser admin)
    {
        var secret = RandomNumberGenerator.GetBytes(SecretLength);
        var key = Base32Encoding.ToString(secret);
        var address = new OtpUri(OtpType.Totp, key, admin.Email, Issuer).ToString();
        return new NewTotpSecret(Protect(admin.Id, secret), key, address, Draw(address));
    }

    public long? FindStep(AdminUser admin, string code) =>
        admin.TwoFactorSecretProtected is { } secret
        && new Totp(Unprotect(admin.Id, secret)).VerifyTotp(clock.UtcNow, code.Trim(), out var step, Window)
            ? step
            : null;

    private static string Draw(string address)
    {
        using var data = QRCodeGenerator.GenerateQrCode(address, QRCodeGenerator.ECCLevel.M);
        using var image = new PngByteQRCode(data);
        return $"data:image/png;base64,{Convert.ToBase64String(image.GetGraphic(PixelsPerModule))}";
    }

    /// <summary>AES-256-GCM: nonce, tag, then the encrypted secret. Bound to the admin, so it is useless in another row.</summary>
    private string Protect(int adminId, byte[] secret)
    {
        var nonceLength = AesGcm.NonceByteSizes.MaxSize;
        var tagLength = AesGcm.TagByteSizes.MaxSize;
        var result = new byte[nonceLength + tagLength + secret.Length];
        var nonce = result.AsSpan(0, nonceLength);
        RandomNumberGenerator.Fill(nonce);

        using var aes = new AesGcm(keys.TwoFactor, tagLength);
        aes.Encrypt(
            nonce, secret, result.AsSpan(nonceLength + tagLength), result.AsSpan(nonceLength, tagLength), Owner(adminId));
        return Convert.ToBase64String(result);
    }

    private byte[] Unprotect(int adminId, string value)
    {
        var nonceLength = AesGcm.NonceByteSizes.MaxSize;
        var tagLength = AesGcm.TagByteSizes.MaxSize;
        var bytes = Convert.FromBase64String(value).AsSpan();
        var secret = new byte[bytes.Length - nonceLength - tagLength];

        using var aes = new AesGcm(keys.TwoFactor, tagLength);
        aes.Decrypt(
            bytes[..nonceLength], bytes[(nonceLength + tagLength)..], bytes.Slice(nonceLength, tagLength), secret,
            Owner(adminId));
        return secret;
    }

    private static byte[] Owner(int adminId)
    {
        var bytes = new byte[sizeof(int)];
        BinaryPrimitives.WriteInt32BigEndian(bytes, adminId);
        return bytes;
    }
}
