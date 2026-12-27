using System.Globalization;
using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Reports;

/// <summary>T048 (015, US3, FR-004): the reports as files.</summary>
public sealed class ReportExportTests(SalesShop shop, Backing backing) : IClassFixture<SalesShop>
{
    private const string Year = "from=2025-12-16&to=2026-12-15";

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>The headings of each file, and which of its columns adds up to which figure of the screen.</summary>
    public static TheoryData<string, string, string[]> Files { get; } = new()
    {
        {
            "Sales", "من,إلى,الطلبات الجديدة,تم توصيلها,المبيعات (EGP),الخصم (EGP),رسوم التوصيل (EGP),المبلغ المحصّل (EGP)",
            ["", "", "placed", "delivered", "revenue", "discount", "deliveryFees", "collected"]
        },
        { "Categories", "القسم الرئيسي,القسم الفرعي,القطع,المبيعات (EGP)", ["", "", "pieces", "revenue"] },
        { "Products", "المنتج,القطع,المبيعات (EGP)", ["", "pieces", "revenue"] },
        { "Governorates", "المحافظة,الطلبات,المبيعات (EGP),رسوم التوصيل (EGP)", ["", "orders", "revenue", "deliveryFees"] },
        {
            "Coupons", "الكوبون,الطلبات,الخصم (EGP),شحن مجاني (EGP),المبيعات (EGP)", ["", "orders", "discount", "waivedDelivery", "revenue"]
        },
    };

    [Theory]
    [MemberData(nameof(Files))]
    public async Task A_file_has_all_rows_and_they_add_up_to_the_total_of_the_screen(string report, string heading, string[] figures)
    {
        var file = await ExportAsync(shop.Owner, new { report, period = "Custom", from = "2025-12-16", to = "2026-12-15" });

        Assert.Equal(heading, file[0]);
        var rows = file[1..].Select(line => line.Split(',')).ToList();
        Assert.NotEmpty(rows);
        var screen = await shop.Owner.ReportAsync(report.ToLowerInvariant(), $"?period=Custom&{Year}");
        var total = screen.GetProperty(report is "Products" ? "totals" : "total");
        foreach (var (figure, column) in figures.Select((figure, column) => (figure, column)).Where(one => one.figure.Length > 0))
        {
            // A row of totals would make this twice as much.
            Assert.Equal(total.Money(figure), rows.Sum(row => decimal.Parse(row[column], CultureInfo.InvariantCulture)));
        }
    }

    [Fact]
    public async Task The_rows_of_this_month()
    {
        var sales = await ExportAsync(shop.Owner, new { report = "Sales", period = "ThisMonth", groupBy = "Week" });
        Assert.Equal(3, sales.Length - 1);
        Assert.StartsWith("2026-12-01,2026-12-04,5,3,1150.00,1000.00,", sales[1], StringComparison.Ordinal);
        Assert.StartsWith("2026-12-12,2026-12-15,10,4,4600.00,400.00,", sales[3], StringComparison.Ordinal);

        // Dresses have a row of their own only for what is directly in them, or their sum would count the evening dresses twice.
        Assert.Equal(
            ["فساتين,,8,4900.00", "فساتين,سهرة,6,4700.00", "طرح,,1,200.00"],
            (await ExportAsync(shop.Owner, new { report = "Categories", period = "ThisMonth" }))[1..]);

        Assert.Equal(
            ["فستان سهرة,6,4700.00", "فستان سهرة,1,2000.00"],
            (await ExportAsync(shop.Owner, new { report = "Products", period = "ThisMonth" }))[1..3]);

        Assert.Equal(
            ["SALE20,1,300.00,0.00,1200.00", "VIP,2,1000.00,0.00,1000.00", "SHIPFREE,1,0.00,70.00,800.00", "MINUS100,1,100.00,0.00,300.00",
                "بدون كوبون,7,0.00,0.00,6500.00"],
            (await ExportAsync(shop.Owner, new { report = "Coupons", period = "ThisMonth" }))[1..]);

        var parcels = await ExportAsync(shop.Owner, new { report = "Governorates", period = "ThisMonth" });
        Assert.StartsWith("القاهرة,11,9000.00,", parcels[1], StringComparison.Ordinal);
        Assert.Equal("الجيزة,1,800.00,0.00", parcels[2]);
    }

    [Fact]
    public async Task Cancellations_have_a_row_for_every_figure_and_reason_and_no_rates()
    {
        Assert.Equal(
            [
                "البيان,العدد,القيمة (EGP)", "الطلبات الجديدة,20,", "ما زالت مفتوحة,6,", "تم توصيلها,12,", "ملغية,1,", "مرتجعة بالكامل,1,",
                "قيمة القطع المرتجعة,,3200.00", "سبب الإلغاء: عدم الرد (المتجر),1,",
            ],
            await ExportAsync(shop.Owner, new { report = "Cancellations", period = "ThisMonth" }));
    }

    [Fact]
    public async Task Every_reason_has_its_own_words()
    {
        await using var small = await OrderSetup.StartAsync(backing);
        var (_, dress) = await small.Catalog.StockedAsync(8);
        var mona = await small.Api.CustomerAsync("01012345678");
        foreach (var reason in Enum.GetValues<CancelReason>())
        {
            await small.Api.SellAsync(new Sale(mona, small.Cairo, SalesShop.Cairo("2026-12-15 08:00"), OrderStatus.Cancelled, (dress, 1, 500))
            {
                CancelReason = reason,
            });
        }

        Assert.Equal(
            [
                "سبب الإلغاء: غيّرت رأيها (العميلة),1,", "سبب الإلغاء: قطع غير مناسبة (العميلة),1,", "سبب الإلغاء: عنوان غير صحيح (العميلة),1,",
                "سبب الإلغاء: التوصيل يستغرق وقتاً طويلاً (العميلة),1,", "سبب الإلغاء: سبب آخر (العميلة),1,", "سبب الإلغاء: عدم الرد (المتجر),1,",
                "سبب الإلغاء: طلبت العميلة الإلغاء (المتجر),1,", "سبب الإلغاء: نفاد المخزون (المتجر),1,", "سبب الإلغاء: طلب مشبوه (المتجر),1,",
                "سبب الإلغاء: سبب آخر (المتجر),1,",
            ],
            (await ExportAsync(small.Owner, new { report = "Cancellations", period = "Today" }))[7..]);
    }

    [Fact]
    public async Task The_audit_log_says_which_report_of_which_days_and_how_many_rows()
    {
        await using var small = await OrderSetup.StartAsync(backing);

        await ExportAsync(small.Owner, new { report = "Sales", period = "Last7", groupBy = "Week" });
        await ExportAsync(small.Owner, new { report = "Sales", period = "Custom", from = "2026-12-01", to = "2026-12-03" });
        await ExportAsync(small.Owner, new { report = "Coupons", period = "ThisMonth" });

        var entries = (await small.Api.AuditAsync()).Where(entry => entry.Action == "ReportExported").ToList();
        Assert.All(entries, entry =>
        {
            Assert.Equal(("Report", null), (entry.EntityType, entry.EntityId));
            Assert.NotNull(entry.AdminUserId);
        });
        Assert.Equal(
            [
                """{"report":{"new":"Sales"},"from":{"new":"2026-12-09"},"to":{"new":"2026-12-15"},"groupBy":{"new":"Week"},"count":{"new":2}}""",
                """{"report":{"new":"Sales"},"from":{"new":"2026-12-01"},"to":{"new":"2026-12-03"},"groupBy":{"new":"Day"},"count":{"new":3}}""",
                """{"report":{"new":"Coupons"},"from":{"new":"2026-12-01"},"to":{"new":"2026-12-15"},"count":{"new":0}}""",
            ],
            entries.Select(entry => entry.ChangesJson));
    }

    [Fact]
    public async Task A_name_never_becomes_a_formula_and_more_than_ten_thousand_rows_are_refused()
    {
        await using var small = await OrderSetup.StartAsync(backing);
        var (product, dress) = await small.Catalog.StockedAsync(8);
        var mona = await small.Api.CustomerAsync("01012345678");
        var order = await small.Api.SellAsync(new Sale(
            mona, small.Cairo, SalesShop.Cairo("2026-12-14 09:00"), OrderStatus.Delivered, (dress, 1, 500))
        {
            DeliveredAt = SalesShop.Cairo("2026-12-15 09:00"),
        });
        await small.Api.SaveAsync(db => db.Database.ExecuteSqlAsync($"UPDATE Products SET NameAr = N'=1+1' WHERE Id = {product}", Token));
        var body = new { report = "Products", period = "Today" };
        Assert.Equal(["'=1+1,1,500.00"], (await ExportAsync(small.Owner, body))[1..]);

        // 10,000 more products in the same order, each with one piece of 1 EGP.
        await small.Api.SaveAsync(db => db.Database.ExecuteSqlAsync($"""
            INSERT INTO Products
                (AgeGroupId, CategoryId, CreatedAt, DisplayOrder, IsBestSeller, IsDeleted, NameAr, NameEn, Price, ProductTypeId, Revision,
                SearchNameAr, SearchNameEn, SearchText, Slug, SoldCount, Status, UpdatedAt)
            SELECT AgeGroupId, CategoryId, CreatedAt, DisplayOrder, IsBestSeller, 1, N'صف', 'Row', Price, ProductTypeId, Revision,
                SearchNameAr, SearchNameEn, SearchText, CONCAT('row-', numbers.value), SoldCount, Status, UpdatedAt
            FROM Products CROSS JOIN GENERATE_SERIES(1, 10000) numbers WHERE Products.Id = {product};
            INSERT INTO OrderItems (Discount, LineTotal, OrderId, ProductId, ProductNameAr, ProductNameEn, Quantity, Restocked, Sku, UnitPrice, VariantId)
            SELECT 0, 1, {order}, Id, N'صف', 'Row', 1, 0, 'ROW', 1, {dress} FROM Products WHERE Slug LIKE 'row-%';
            """, Token));

        var refused = await small.Owner.PostAsync("/reports/export", body);
        refused.Refused(HttpStatusCode.Conflict, "EXPORT_TOO_LARGE");
        Assert.Single(await small.Api.AuditAsync(), entry => entry.Action == "ReportExported");

        // The screen still has them all, 50 at a time.
        var last = await small.Owner.ReportAsync("products", "?page=201");
        Assert.Single(last.Rows("items"));
        Assert.Equal((10_001, 10_001, 10_500m), (
            last.Int("total"), last.GetProperty("totals").Int("pieces"), last.GetProperty("totals").Money("revenue")));
        Assert.Equal(50, (await small.Owner.ReportAsync("products", "?page=2")).Rows("items").Count);

        // Exactly ten thousand are still a file.
        await small.Api.SaveAsync(db => db.Database.ExecuteSqlAsync(
            $"DELETE FROM OrderItems WHERE Id = (SELECT MAX(Id) FROM OrderItems)", Token));
        Assert.Equal(10_001, (await ExportAsync(small.Owner, body)).Length);
    }

    [Fact]
    public async Task Order_staff_get_no_report_and_no_file()
    {
        await using var small = await OrderSetup.StartAsync(backing);
        await small.Api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        await small.Api.AddAdminAsync("manager@example.com", AdminRole.Manager);
        var staff = await small.Api.SignInAsync("staff@example.com");
        var manager = await small.Api.SignInAsync("manager@example.com");

        foreach (var report in new[] { "Sales", "Categories", "Products", "Governorates", "Coupons", "Cancellations" })
        {
            (await staff.GetAsync($"/reports/{report.ToLowerInvariant()}")).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
            (await staff.PostAsync("/reports/export", new { report, period = "Today" })).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
            await manager.ReportAsync(report.ToLowerInvariant());
            await ExportAsync(manager, new { report, period = "Today" });
        }
    }

    [Fact]
    public async Task What_is_no_report_or_has_no_days_is_refused()
    {
        foreach (var body in new object[]
        {
            new { period = "Today" },
            new { report = "Profit", period = "Today" },
            new { report = "Sales", period = "Custom", from = "2026-12-01" },
            new { report = "Sales", period = "Today", from = "2026-12-01", to = "2026-12-02" },
            new { report = "Sales", period = "Today", groupBy = "Year" },
            new { report = "Products", period = "Today", groupBy = "Week" },
        })
        {
            var refused = await shop.Owner.PostAsync("/reports/export", body);
            Assert.True(refused.Status is HttpStatusCode.BadRequest, $"{JsonSerializer.Serialize(body)}: {(int)refused.Status} {refused.Body}");
        }
    }

    private static async Task<string[]> ExportAsync(Browser admin, object body)
    {
        var file = (await admin.PostAsync("/reports/export", body)).Ok();
        Assert.Equal("no-store", file.CacheControl);
        return file.Body.TrimStart('\uFEFF').TrimEnd().Split("\r\n");
    }
}
