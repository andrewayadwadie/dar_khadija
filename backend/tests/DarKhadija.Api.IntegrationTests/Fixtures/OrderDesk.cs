using System.Text.Json;
using DarKhadija.Domain.Orders;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>One order as the staff see and change it (011, US3). Like the dashboard, it sends the version it saw last.</summary>
internal sealed class OrderDesk(Browser admin, int id)
{
    public int Id => id;

    /// <summary>The order after the last read or change that worked.</summary>
    public JsonElement Shown { get; private set; }

    public string Version => Shown.GetProperty("version").GetString()!;

    public string? Status => Shown.GetProperty("status").GetString();

    public decimal AmountToCollect => Shown.GetProperty("amountToCollect").GetDecimal();

    public static async Task<OrderDesk> OpenAsync(OrderSetup shop, string number, Browser? admin = null)
    {
        var id = (await shop.OrdersAsync()).Single(order => order.Number == number).Id;
        var desk = new OrderDesk(admin ?? shop.Owner, id);
        (await desk.ReadAsync()).Ok();
        return desk;
    }

    public async Task<Answer> ReadAsync() => Keep(await admin.GetAsync($"/orders/{id}"));

    public async Task<Answer> MoveAsync(OrderStatus status, CancelReason? cancelReason = null, string? note = null, string? version = null) =>
        Keep(await admin.PatchAsync($"/orders/{id}/status", new
        {
            status = $"{status}",
            cancelReason = cancelReason?.ToString(),
            note,
            version = version ?? Version,
        }));

    /// <summary>All the steps to a status that is not an end by itself, beginning with <paramref name="from"/>.</summary>
    public async Task ReachAsync(OrderStatus status, OrderStatus from = OrderStatus.Confirmed)
    {
        for (var step = from; step <= status; step++)
        {
            (await MoveAsync(step)).Ok();
        }
    }

    public async Task<Answer> ReturnAsync((int Item, bool Restock)[] lines, string? note = null, string? version = null) =>
        Keep(await admin.PostAsync($"/orders/{id}/returns", new
        {
            lines = lines.Select(line => new { itemId = line.Item, restock = line.Restock }),
            note,
            version = version ?? Version,
        }));

    public Task<Answer> QuoteAsync(int governorateId) => admin.GetAsync($"/orders/{id}/delivery-quote?governorateId={governorateId}");

    public async Task<Answer> CorrectAsync(
        object address, decimal seenTotal, string recipientName = "Mona Registers", string recipientPhone = "01012345678",
        string? version = null) => Keep(await admin.PutAsync(
            $"/orders/{id}/delivery", new { recipientName, recipientPhone, address, seenTotal, version = version ?? Version }));

    public async Task<Answer> NoteAsync(string? note, string? version = null) =>
        Keep(await admin.PutAsync($"/orders/{id}/note", new { note, version = version ?? Version }));

    /// <summary>Sends a WhatsApp message about it again (016).</summary>
    public Task<Answer> ResendAsync(string type, Browser? by = null) => (by ?? admin).PostAsync($"/orders/{id}/notifications/{type}/resend");

    /// <summary>The id of the line that holds this variant.</summary>
    public async Task<int> ItemAsync(OrderSetup shop, int variant) =>
        (await shop.OrdersAsync()).Single(order => order.Id == id).Items.Single(item => item.VariantId == variant).Id;

    private Answer Keep(Answer answer)
    {
        if (answer.Status is System.Net.HttpStatusCode.OK)
        {
            Shown = answer.Json;
        }

        return answer;
    }
}
