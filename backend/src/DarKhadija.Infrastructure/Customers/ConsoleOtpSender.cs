using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Infrastructure.Customers;

/// <summary>Development only: nothing is sent. It writes to the console and never to the log.</summary>
internal sealed class ConsoleOtpSender : IOtpSender
{
    public Task<Result<Unit>> SendCodeAsync(
        PhoneNumber phone, string code, Language language, CancellationToken cancellationToken) =>
        WriteAsync($"WhatsApp to {phone}: the code is {code}", cancellationToken);

    public Task<Result<Unit>> SendPhoneChangedAsync(
        PhoneNumber oldPhone, Language language, CancellationToken cancellationToken) =>
        WriteAsync($"WhatsApp to {oldPhone}: your account now uses another number", cancellationToken);

    private static async Task<Result<Unit>> WriteAsync(string text, CancellationToken cancellationToken)
    {
        await Console.Out.WriteLineAsync(text.AsMemory(), cancellationToken);
        return new Unit();
    }
}
