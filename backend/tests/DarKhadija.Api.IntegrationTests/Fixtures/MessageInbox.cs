using System.Text.Json;
using DarKhadija.Domain.Contact;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>The contact messages as the staff see and change them (014, US2). Like the dashboard, it sends the version that it read.</summary>
internal sealed class MessageInbox(Browser admin)
{
    /// <param name="filter">The body of the search, such as <c>new { status = "New", q = "mona" }</c>.</param>
    public Task<Answer> SearchAsync(object filter) => admin.PostAsync("/messages/search", filter);

    public async Task<List<JsonElement>> ItemsAsync(object? filter = null) =>
        [.. (await SearchAsync(filter ?? new { })).Ok().Json.GetProperty("items").EnumerateArray()];

    /// <summary>The names of the found messages, the newest first.</summary>
    public async Task<string[]> NamesAsync(object? filter = null) =>
        [.. (await ItemsAsync(filter)).Select(message => message.GetProperty("name").GetString()!)];

    public Task<Answer> CountAsync() => admin.GetAsync("/messages/counts");

    public Task<Answer> OpenAsync(int id) => admin.GetAsync($"/messages/{id}");

    /// <summary>As it is now, whatever its status is.</summary>
    public async Task<JsonElement> OneAsync(int id) => (await OpenAsync(id)).Ok().Json;

    /// <summary>What the dashboard sends when it shows a message.</summary>
    public Task<Answer> ReadAsync(int id) => admin.PostAsync($"/messages/{id}/read");

    /// <summary>"Reply on WhatsApp".</summary>
    public Task<Answer> TakeAsync(int id) => admin.PostAsync($"/messages/{id}/take");

    public Task<Answer> SetStatusAsync(JsonElement message, ContactMessageStatus status) =>
        admin.PutAsync($"/messages/{CatalogSetup.Id(message)}/status", new { status = $"{status}", version = VersionOf(message) });

    public Task<Answer> NoteAsync(JsonElement message, string? note) =>
        admin.PutAsync($"/messages/{CatalogSetup.Id(message)}/note", new { note, version = VersionOf(message) });

    public static string VersionOf(JsonElement message) => message.GetProperty("version").GetString()!;
}
