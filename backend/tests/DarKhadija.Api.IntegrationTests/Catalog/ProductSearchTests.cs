using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using Microsoft.Extensions.DependencyInjection;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Catalog;

public sealed class ProductSearchTests(Backing backing)
{
    [Fact]
    public async Task The_top_bar_finds_the_same_pages_as_the_product_list_for_every_role_without_logging_the_text()
    {
        var logs = new LogCapture();
        await using var api = await AdminApi.StartAsync(backing, services: services => services.AddSingleton<ILogEventSink>(logs));
        var owner = await api.SignInAsOwnerAsync();
        var catalog = await CatalogSetup.StartAsync(owner);
        var first = await catalog.CreateAsync(catalog.Body("Princess") with { NameAr = "فستان الأميرة", Slug = "princess" });
        await catalog.CreateAsync(catalog.Body("Long dress") with { NameAr = "فستان طويل", Slug = "long" });
        var sku = first.GetProperty("variants")[0].GetProperty("sku").GetString()!;
        await api.AddAdminAsync("manager@example.com", AdminRole.Manager);
        await api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        var manager = await api.SignInAsync("manager@example.com");
        var staff = await api.SignInAsync("staff@example.com");

        foreach (var (q, page) in new[] { ("اميره", 1), ("فستان", 2), (sku, 1), ("princess", 1) })
        {
            var expected = (await owner.GetAsync($"/products?q={Uri.EscapeDataString(q)}&page={page}&pageSize=1")).Ok().Json;
            Assert.Single(expected.GetProperty("items").EnumerateArray());
            foreach (var browser in new[] { owner, manager, staff })
            {
                var result = (await browser.PostAsync("/products/search", new { q, page, pageSize = 1 })).Ok();
                Assert.True(JsonElement.DeepEquals(expected, result.Json));
                Assert.Equal("no-store", result.CacheControl);
            }
        }

        const string phone = "01019123456";
        (await staff.PostAsync("/products/search", new { q = phone })).Ok();
        (await staff.PostAsync("/products/search", new { q = phone, page = 0 })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await staff.PostAsync("/products/search", new { q = new string('a', 201) })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.DoesNotContain(logs.Everything(), line => line.Contains(phone, StringComparison.Ordinal));
    }
}
