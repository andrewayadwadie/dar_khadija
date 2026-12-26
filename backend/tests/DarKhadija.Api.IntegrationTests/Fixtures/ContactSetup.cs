using System.Collections.Concurrent;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>In place of the mail server: remembers what it was given.</summary>
internal sealed class FakeEmailSender : IEmailSender
{
    private readonly ConcurrentQueue<EmailMessage> _sent = new();

    public IReadOnlyList<EmailMessage> Sent => [.. _sent];

    /// <summary>The mail server is down.</summary>
    public bool Fails { get; set; }

    /// <summary>What happens elsewhere while the email is on its way.</summary>
    public Func<Task>? Meanwhile { get; set; }

    public async Task<Result<Unit>> SendAsync(EmailMessage message, CancellationToken cancellationToken)
    {
        if (Meanwhile is { } happen)
        {
            await happen();
        }

        if (Fails)
        {
            return EmailErrors.NotSent;
        }

        _sent.Enqueue(message);
        return new Unit();
    }
}

/// <summary>In place of Cloudflare: the token itself says what comes out. Without one the check could not run.</summary>
internal sealed class FakeHumanVerifier : IHumanVerifier
{
    public const string Person = "token-of-a-person";

    public const string Bot = "token-of-a-bot";

    private int _asked;

    public int Asked => _asked;

    public Task<HumanCheck> CheckAsync(string? token, CancellationToken cancellationToken)
    {
        Interlocked.Increment(ref _asked);
        return Task.FromResult(token switch
        {
            null => HumanCheck.Unavailable,
            Person => HumanCheck.Passed,
            _ => HumanCheck.Failed,
        });
    }
}

/// <summary>What the tests of 014 send, and what they read from the database.</summary>
internal static class ContactSetup
{
    public const string Brand = "brand@example.com";

    public const string Phone = "01555555555";

    public const string Text = "Do you have the evening dress in a larger size?";

    /// <summary>Limits that a test which is not about them never reaches.</summary>
    public static readonly Dictionary<string, string> NoLimits = new()
    {
        ["Contact:SendsPerVisitorPerHour"] = "10000",
        ["Contact:SendsPerPhonePerHour"] = "10000",
        ["Contact:SendsPerAddressPerHour"] = "10000",
        ["Contact:UncheckedPerVisitorPerHour"] = "10000",
        ["Contact:UncheckedPerAddressPerHour"] = "10000",
    };

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>Sends the contact form. Each call is another message, unless it gets the key of an earlier one.</summary>
    public static Task<Answer> WriteAsync(
        this Shopper shopper, string? name = "Zeinab Shaker", string? phone = Phone, string? type = "Inquiry",
        string? orderNumber = null, string? message = Text, Guid? sendKey = null, string lang = "en",
        string? token = FakeHumanVerifier.Person, string? subject = null) =>
        shopper.SendAsync(HttpMethod.Post, $"/contact?lang={lang}", new
        {
            sendKey = sendKey ?? Guid.NewGuid(), name, phone, type, orderNumber, message, token, subject,
        });

    /// <summary>Every message with its email, the oldest first.</summary>
    public static Task<List<ContactMessage>> MessagesAsync(this AdminApi api) => api.WithDbAsync(db => db.ContactMessages.AsNoTracking()
        .Include(message => message.Email).OrderBy(message => message.Id).ToListAsync(Token));

    /// <summary>As the contact tab of the settings does. Null takes it out.</summary>
    public static Task SetBrandEmailAsync(this AdminApi api, string? email = Brand)
    {
        var address = email is null ? null : EmailAddress.Create(email).Value;
        return api.SaveAsync(db => db.SiteSettings.ExecuteUpdateAsync(set => set.SetProperty(row => row.BrandEmail, address), Token));
    }

    /// <summary>What an admin does to a message, without its route.</summary>
    public static Task HandleAsync(this AdminApi api, int id, Action<ContactMessage, int> change) => api.SaveAsync(async db =>
    {
        var admin = await db.AdminUsers.Select(found => found.Id).FirstAsync(Token);
        change(await db.ContactMessages.SingleAsync(message => message.Id == id, Token), admin);
        return await db.SaveChangesAsync(Token);
    });
}
