using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>Calls /api/v1/admin, keeps cookies like a browser and the access token like the dashboard.</summary>
public sealed class Browser(HttpClient client, string ip)
{
    public const string AddressHeader = "X-Test-Address";

    public const string RefreshCookie = "dk_admin_refresh";

    public const string MarkerCookie = "dk_admin_session";

    public Dictionary<string, string> Cookies { get; } = [];

    public string? AccessToken { get; set; }

    public string Ip => ip;

    public string UserAgent { get; set; } = "TestBrowser/1.0";

    public async Task<Answer> LoginAsync(string email, string password = AdminApi.Password) =>
        Keep(await PostAsync("/auth/login", new { email, password }));

    /// <summary>The next step of signing in.</summary>
    public async Task<Answer> ContinueAsync(string path, object body) => Keep(await PostAsync(path, body));

    public async Task<Answer> RefreshAsync() => Keep(await PostAsync("/auth/refresh"));

    public Task<Answer> GetAsync(string path) => SendAsync(HttpMethod.Get, path);

    public Task<Answer> PostAsync(string path, object? body = null) => SendAsync(HttpMethod.Post, path, body);

    public Task<Answer> PutAsync(string path, object body) => SendAsync(HttpMethod.Put, path, body);

    public Task<Answer> PatchAsync(string path, object body) => SendAsync(HttpMethod.Patch, path, body);

    public Task<Answer> DeleteAsync(string path) => SendAsync(HttpMethod.Delete, path);

    /// <summary>Sends a file as a browser's form does. Its name and type are only claims.</summary>
    public async Task<Answer> UploadAsync(string path, byte[] file, string name, string contentType)
    {
        var part = new ByteArrayContent(file);
        part.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        using var form = new MultipartFormDataContent { { part, "file", name } };
        return await SendAsync(HttpMethod.Post, path, form);
    }

    /// <summary>Several files in one form, each as a "files" field.</summary>
    public async Task<Answer> UploadManyAsync(string path, params (string Name, byte[] File, string ContentType)[] files)
    {
        using var form = new MultipartFormDataContent();
        foreach (var (name, file, contentType) in files)
        {
            var part = new ByteArrayContent(file);
            part.Headers.ContentType = new MediaTypeHeaderValue(contentType);
            form.Add(part, "files", name);
        }

        return await SendAsync(HttpMethod.Post, path, form);
    }

    public async Task<Answer> SendAsync(HttpMethod method, string path, object? body = null)
    {
        using var request = new HttpRequestMessage(method, "/api/v1/admin" + path);
        request.Headers.Add(AddressHeader, ip);
        request.Headers.UserAgent.ParseAdd(UserAgent);
        if (AccessToken is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", AccessToken);
        }

        if (Cookies.Count > 0)
        {
            request.Headers.Add("Cookie", string.Join("; ", Cookies.Select(cookie => $"{cookie.Key}={cookie.Value}")));
        }

        if (body is not null)
        {
            request.Content = body as HttpContent ?? JsonContent.Create(body);
        }

        using var response = await client.SendAsync(request, TestContext.Current.CancellationToken);
        var text = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
        string[] setCookies = response.Headers.TryGetValues("Set-Cookie", out var values) ? [.. values] : [];
        foreach (var cookie in setCookies)
        {
            var (name, value) = cookie.Split(';')[0].Split('=', 2) is [var left, var right] ? (left, right) : ("", "");
            if (value.Length == 0)
            {
                Cookies.Remove(name);
            }
            else
            {
                Cookies[name] = value;
            }
        }

        return new Answer(
            response.StatusCode,
            text.Length == 0 || response.Content.Headers.ContentType?.MediaType == "text/csv"
                ? default
                : JsonSerializer.Deserialize<JsonElement>(text), text, setCookies,
            response.Headers.CacheControl?.ToString());
    }

    private Answer Keep(Answer answer)
    {
        if (answer.Text("accessToken") is { Length: > 0 } token)
        {
            AccessToken = token;
        }

        return answer;
    }
}
