using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>Reports about messages, written and signed as Meta does.</summary>
internal static class WhatsAppReports
{
    public const string Address = "/api/v1/webhooks/whatsapp";

    /// <summary>What <see cref="ApiFactory"/> gives the API as the secret it shares with Meta, and as the word for the set-up.</summary>
    public const string Secret = "test";

    /// <summary>Whom Meta says it wrote to. It is never read, and never logged.</summary>
    public const string Recipient = "201012345678";

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <param name="status">sent, delivered, read or failed.</param>
    /// <param name="code">Of the error, with "failed".</param>
    public static object Report(string? mark, string status, DateTime at, int? code = null, string id = "wamid.report") => new
    {
        id,
        status,
        timestamp = new DateTimeOffset(at).ToUnixTimeSeconds().ToString(CultureInfo.InvariantCulture),
        recipient_id = Recipient,
        biz_opaque_callback_data = mark,
        errors = code is null ? null : new[] { new { code, title = "Undeliverable", message = $"To {Recipient}" } },
    };

    /// <summary>One call of Meta, which may bring many reports.</summary>
    public static byte[] Call(params object?[] statuses) => JsonSerializer.SerializeToUtf8Bytes(new
    {
        @object = "whatsapp_business_account",
        entry = new[]
        {
            new
            {
                id = "1", changes = new[] { new { field = "messages", value = new { messaging_product = "whatsapp", statuses } } },
            },
        },
    });

    public static string Sign(byte[] body, string secret = Secret) =>
        $"sha256={Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), body))}";

    public static async Task<HttpStatusCode> PostAsync(HttpClient client, byte[] body, string? signature)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, Address) { Content = new ByteArrayContent(body) };
        request.Content.Headers.ContentType = new MediaTypeHeaderValue("application/json");
        if (signature is not null)
        {
            request.Headers.Add("X-Hub-Signature-256", signature);
        }

        using var response = await client.SendAsync(request, Token);
        return response.StatusCode;
    }

    /// <summary>Meta reports this about the message with that mark, now unless told otherwise.</summary>
    public static async Task ReportAsync(this AdminApi api, string? mark, string status, int? code = null, DateTime? at = null)
    {
        var body = Call(Report(mark, status, at ?? api.Clock.UtcNow, code));
        using var client = api.CreateShopperClient();
        Assert.Equal(HttpStatusCode.OK, await PostAsync(client, body, Sign(body)));
    }
}
