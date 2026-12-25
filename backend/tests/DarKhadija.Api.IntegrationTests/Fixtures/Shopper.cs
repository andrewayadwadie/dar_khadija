using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Caching.StackExchangeRedis;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using StackExchange.Redis;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>Calls /api/v1 as a shopper's browser does and keeps her cookies, those of a guest and of a session.</summary>
internal sealed class Shopper(AdminApi api, string ip = "10.1.0.1", string? forwardedFor = null)
{
    public const string Cookie = "guest_id";

    /// <summary>What the cookie holds; null for a shopper nobody knows yet.</summary>
    public string? GuestId { get; set; }

    /// <summary>The three dk_ cookies while she is signed in, whatever their path.</summary>
    public Dictionary<string, string> SessionCookies { get; } = [];

    public RedisKey CartKey => Key(api, $"guest:{GuestId}:cart");

    public RedisKey FavoritesKey => Key(api, $"guest:{GuestId}:fav");

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public static IDatabase Redis(AdminApi api) => api.Services.GetRequiredService<IConnectionMultiplexer>().GetDatabase();

    public static RedisKey Key(AdminApi api, string name) =>
        api.Services.GetRequiredService<IOptions<RedisCacheOptions>>().Value.InstanceName + name;

    /// <summary>A guest who already has these favourites, saved in this order, without calling the API.</summary>
    public async Task KeepFavoritesAsync(IEnumerable<int> products)
    {
        GuestId ??= Guid.NewGuid().ToString("N");
        await Redis(api).SortedSetAddAsync(
            FavoritesKey, [.. products.Select((product, index) => new SortedSetEntry(product, index))]);
    }

    public Task<Answer> AddAsync(int variantId, int quantity = 1) => SendAsync(HttpMethod.Post, "/cart/items", new { variantId, quantity });

    /// <summary>What "Buy now" sends (011): the line gets at least this many pieces.</summary>
    public Task<Answer> AddAtLeastAsync(int variantId, int quantity = 1) =>
        SendAsync(HttpMethod.Post, "/cart/items", new { variantId, quantity, atLeast = true });

    public Task<Answer> BagAsync(string lang = "en") => SendAsync(HttpMethod.Get, $"/cart?lang={lang}");

    public Task<Answer> ChangeAsync(int variantId, int quantity, decimal? unitPrice = null) =>
        SendAsync(HttpMethod.Patch, $"/cart/items/{variantId}?lang=en", new { quantity, unitPrice });

    /// <summary>She closes a bag that showed these lines.</summary>
    public Task<Answer> SeenAsync(params (int VariantId, decimal UnitPrice, int Quantity)[] lines) =>
        SendAsync(HttpMethod.Post, "/cart/seen", new
        {
            lines = lines.Select(line => new { variantId = line.VariantId, unitPrice = line.UnitPrice, quantity = line.Quantity }),
        });

    public Task<Answer> RemoveAsync(int variantId) => SendAsync(HttpMethod.Delete, $"/cart/items/{variantId}?lang=en");

    public Task<Answer> ApplyCouponAsync(string? code, string lang = "en") =>
        SendAsync(HttpMethod.Post, $"/cart/coupon?lang={lang}", new { code });

    public Task<Answer> RemoveCouponAsync() => SendAsync(HttpMethod.Delete, "/cart/coupon?lang=en");

    public Task<Answer> SaveFavoriteAsync(int product) => SendAsync(HttpMethod.Put, $"/favorites/{product}");

    public Task<Answer> RemoveFavoriteAsync(int product) => SendAsync(HttpMethod.Delete, $"/favorites/{product}");

    /// <summary>Rates a product, or changes what she sent before (013).</summary>
    public Task<Answer> RateAsync(int product, int rating, string? comment = null, string lang = "en") =>
        SendAsync(HttpMethod.Put, $"/products/{product}/my-review?lang={lang}", new { rating, comment });

    public Task<Answer> MyReviewAsync(int product, string lang = "en") =>
        SendAsync(HttpMethod.Get, $"/products/{product}/my-review?lang={lang}");

    public Task<Answer> DeleteReviewAsync(int product) => SendAsync(HttpMethod.Delete, $"/products/{product}/my-review");

    public Task<Answer> ImportAsync(int[] favorites, params (int VariantId, int Quantity)[] cart) =>
        SendAsync(HttpMethod.Post, "/shopper/import", new
        {
            favorites,
            cart = cart.Select(line => new { variantId = line.VariantId, quantity = line.Quantity }),
        });

    public async Task<int[]> FavoritesAsync() => Favorites((await SendAsync(HttpMethod.Get, "/shopper")).Ok());

    public async Task<(int VariantId, int Quantity)[]> CartAsync() => Cart((await SendAsync(HttpMethod.Get, "/shopper")).Ok());

    public static int[] Favorites(Answer state) =>
        [.. state.Json.GetProperty("favorites").EnumerateArray().Select(id => id.GetInt32())];

    public static (int VariantId, int Quantity)[] Cart(Answer state) => [.. state.Json.GetProperty("cart").EnumerateArray()
        .Select(line => (line.GetProperty("variantId").GetInt32(), line.GetProperty("quantity").GetInt32()))];

    public async Task<Answer> SendAsync(HttpMethod method, string path, object? body = null)
    {
        using var client = api.CreateShopperClient(ip);
        using var request = new HttpRequestMessage(method, "/api/v1" + path);
        if (forwardedFor is not null)
        {
            request.Headers.Add("X-Forwarded-For", forwardedFor);
        }

        var cookies = new Dictionary<string, string>(SessionCookies);
        if (GuestId is not null)
        {
            cookies[Cookie] = GuestId;
        }

        if (cookies.Count > 0)
        {
            request.Headers.Add("Cookie", string.Join("; ", cookies.Select(c => $"{c.Key}={c.Value}")));
        }

        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }

        using var response = await client.SendAsync(request, Token);
        var text = await response.Content.ReadAsStringAsync(Token);
        string[] setCookies = response.Headers.TryGetValues("Set-Cookie", out var values) ? [.. values] : [];
        if (setCookies.FirstOrDefault(cookie => cookie.StartsWith(Cookie + "=", StringComparison.Ordinal)) is { } mine)
        {
            GuestId = ValueOf(mine) is { Length: > 0 } id ? id : null;
        }

        foreach (var cookie in setCookies.Where(cookie => cookie.StartsWith("dk_", StringComparison.Ordinal)))
        {
            SessionCookies.Remove(cookie.Split('=')[0]);
            if (ValueOf(cookie) is { Length: > 0 } value)
            {
                SessionCookies[cookie.Split('=')[0]] = value;
            }
        }

        return new Answer(
            response.StatusCode, text.Length == 0 ? default : JsonSerializer.Deserialize<JsonElement>(text), text, setCookies,
            response.Headers.CacheControl?.ToString(), response.Headers.RetryAfter?.Delta);
    }

    /// <summary>Empty when the cookie is deleted.</summary>
    private static string ValueOf(string setCookie) => setCookie.Split(';')[0].Split('=', 2)[1];
}
