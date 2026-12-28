using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Auditing;

/// <summary>SC-003: every write leaves an entry. A new admin write route fails here until it has a row.</summary>
public sealed class WriteRoutesTests(Backing backing) : IAsyncLifetime
{
    private const string Temporary = "Temporary-Word-7";

    /// <summary>They change nothing an admin could ask about later.</summary>
    private static readonly string[] WithoutEntry =
    [
        "POST /auth/refresh", // The same session goes on.
        "POST /auth/2fa/setup", // Nothing is on until it is confirmed.
        "POST /orders/search", // A read: names and phones must not be in an address (011).
        "POST /products/search", // A read with the search text in the body (015).
        "POST /customers/search", // The same (012).
        "POST /messages/search", // The same (014).
        "POST /customers/list", // The same (015).
    ];

    private const string StaffNote = "Her neighbour opens the door";

    private static readonly object PopularAbaya = new { items = new[] { new { textAr = "عباية", textEn = "Abaya" } } };

    private static readonly PageBody Page = new("عنوان", "Title", "<p>نص</p>", "<p>Text</p>");

    private AdminApi _api = null!;
    private Browser _owner = null!;
    private Authenticator _ownerApp = null!;
    private int _people;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
        _ownerApp = await _api.TurnOnTwoFactorAsync(_owner);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Every_write_route_leaves_an_entry_without_secrets()
    {
        // Each prepares first and returns the one call that is checked, with the action it must leave.
        var calls = new Dictionary<string, (string Action, Func<Task<Func<Task<Answer>>>> Prepare)>
        {
            ["POST /auth/login"] = (AuditActions.SignedIn, async () =>
            {
                var person = await AddAsync();
                return () => _api.NewBrowser().LoginAsync(person.Email);
            }),
            ["POST /auth/2fa"] = (AuditActions.SignedIn, async () =>
            {
                var browser = _api.NewBrowser();
                var challengeToken = (await browser.LoginAsync(AdminApi.OwnerEmail)).Text("challengeToken");
                return () => browser.PostAsync("/auth/2fa", new { challengeToken, code = NextCode(_ownerApp) });
            }),
            ["POST /auth/password/first"] = (AuditActions.PasswordChanged, async () =>
            {
                var person = await AddAsync(mustChangePassword: true);
                var browser = _api.NewBrowser();
                var challengeToken = (await browser.LoginAsync(person.Email)).Text("challengeToken");
                return () => browser.PostAsync("/auth/password/first", new { challengeToken, newPassword = Temporary });
            }),
            ["POST /auth/logout"] = (AuditActions.SignedOut, async () =>
            {
                var browser = await _api.SignInAsync((await AddAsync()).Email);
                return () => browser.PostAsync("/auth/logout");
            }),
            ["POST /auth/logout-all"] = (AuditActions.SignedOutEverywhere, async () =>
            {
                var browser = await _api.SignInAsync((await AddAsync()).Email);
                return () => browser.PostAsync("/auth/logout-all");
            }),
            ["DELETE /auth/sessions/{id:guid}"] = (AuditActions.SessionEnded, async () =>
            {
                var (email, _) = await AddAsync();
                var other = await _api.SignInAsync(email);
                var id = (await other.GetAsync("/auth/sessions")).Ok().Json[0].GetProperty("id").GetGuid();
                var browser = await _api.SignInAsync(email);
                return () => browser.DeleteAsync($"/auth/sessions/{id}");
            }),
            ["PUT /auth/me"] = (AuditActions.Updated, async () =>
            {
                var browser = await _api.SignInAsync((await AddAsync()).Email);
                return () => browser.PutAsync("/auth/me", new { fullName = "منى" });
            }),
            ["PUT /auth/password"] = (AuditActions.PasswordChanged, async () =>
            {
                var browser = await _api.SignInAsync((await AddAsync()).Email);
                return () => browser.PutAsync(
                    "/auth/password", new { currentPassword = AdminApi.Password, newPassword = Temporary });
            }),
            ["POST /auth/2fa/confirm"] = (AuditActions.TwoFactorTurnedOn, async () =>
            {
                var browser = await _api.SignInAsync((await AddAsync()).Email);
                var key = (await browser.PostAsync("/auth/2fa/setup", new { })).Text("key")!;
                return () => browser.PostAsync("/auth/2fa/confirm", new { code = new Authenticator(key, _api.Clock).Code() });
            }),
            ["POST /auth/2fa/disable"] = (AuditActions.TwoFactorTurnedOff, async () =>
            {
                var browser = await _api.SignInAsync((await AddAsync()).Email);
                var app = await _api.TurnOnTwoFactorAsync(browser);
                return () => browser.PostAsync("/auth/2fa/disable", new { code = app.Code() });
            }),
            ["POST /auth/2fa/recovery-codes"] = (AuditActions.RecoveryCodesReplaced, () => Task.FromResult(
                () => _owner.PostAsync("/auth/2fa/recovery-codes", new { code = NextCode(_ownerApp) }))),
            ["POST /users"] = (AuditActions.Created, () => Task.FromResult(() => _owner.PostAsync("/users",
                new { email = "created@example.com", fullName = "New", role = "Manager", temporaryPassword = Temporary }))),
            ["PUT /users/{id:int}"] = (AuditActions.Updated, async () =>
            {
                var person = await AddAsync();
                return () => _owner.PutAsync($"/users/{person.Id}", new { fullName = "New", role = "Manager" });
            }),
            ["PATCH /users/{id:int}/active"] = (AuditActions.Updated, async () =>
            {
                var person = await AddAsync();
                return () => _owner.PatchAsync($"/users/{person.Id}/active", new { isActive = false });
            }),
            ["POST /users/{id:int}/reset-password"] = (AuditActions.PasswordReset, async () =>
            {
                var person = await AddAsync();
                return () => _owner.PostAsync($"/users/{person.Id}/reset-password", new { temporaryPassword = Temporary });
            }),
            ["DELETE /users/{id:int}/2fa"] = (AuditActions.TwoFactorTurnedOff, async () =>
            {
                var person = await AddAsync();
                await _api.TurnOnTwoFactorAsync(await _api.SignInAsync(person.Email));
                return () => _owner.DeleteAsync($"/users/{person.Id}/2fa");
            }),

            ["PUT /settings/contact"] = (AuditActions.Updated, () => Task.FromResult(() => _owner.PutAsync("/settings/contact",
                new ContactBody(BrandEmail: "hello@example.com")))),
            ["PUT /settings/shipping"] = (AuditActions.Updated, async () =>
            {
                var ids = (await _owner.GetAsync("/governorates")).Json.EnumerateArray().Select(row => row.GetProperty("id").GetInt32());
                return () => _owner.PutAsync("/settings/shipping", new ShippingBody(LowStockThreshold: 6)
                {
                    Governorates = [.. ids.Select(id => new GovernorateBody(id))],
                });
            }),
            ["PUT /settings/announcement"] = (AuditActions.Updated, () => Task.FromResult(() => _owner.PutAsync(
                "/settings/announcement", new AnnouncementBody("شحن مجاني", "Free shipping", "/shipping", true)))),
            ["PUT /home-sections"] = (AuditActions.Updated, async () =>
            {
                var sections = (await _owner.GetAsync("/home-sections")).Json.GetProperty("sections").EnumerateArray()
                    .Select(row => new HomeSectionBody(
                        row.GetProperty("id").GetInt32(), false, row.GetProperty("version").GetString()!,
                        ItemCount: row.GetProperty("itemCount") is { ValueKind: JsonValueKind.Number } count ? count.GetInt32() : null));
                return () => _owner.PutAsync("/home-sections", new HomeSectionsBody([.. sections]));
            }),
            ["PUT /settings/seo"] = (AuditActions.Updated, () => Task.FromResult(() => _owner.PutAsync("/settings/seo",
                new SeoBody(TitleAr: "دار خديجة", TitleEn: "Dar Khadija")))),
            ["PUT /pages/{key}/draft"] = (AuditActions.Updated, async () =>
            {
                var version = (await _owner.GetAsync("/pages/about")).Text("version");
                return () => _owner.PutAsync("/pages/about/draft", Page with { Version = version });
            }),
            ["POST /pages/{key}/publish"] = (AuditActions.Updated, async () =>
            {
                var version = (await _owner.GetAsync("/pages/terms")).Text("version");
                version = (await _owner.PutAsync("/pages/terms/draft", Page with { Version = version })).Text("version");
                return () => _owner.PostAsync("/pages/terms/publish", new { version });
            }),
            ["POST /lookups/{kind}"] = (AuditActions.Created, () => Task.FromResult(
                () => _owner.PostAsync("/lookups/tags", new LookupBody("جديد", "New in")))),
            ["PUT /lookups/{kind}/{id:int}"] = (AuditActions.Updated, async () =>
            {
                var fit = (await _owner.GetAsync("/lookups/fits")).Json[0];
                return () => _owner.PutAsync($"/lookups/fits/{fit.GetProperty("id").GetInt32()}", new LookupBody("عادية", "Classic"));
            }),
            ["PUT /lookups/{kind}/order"] = (AuditActions.Updated, async () =>
            {
                var ids = (await _owner.GetAsync("/lookups/seasons")).Json.EnumerateArray().Select(row => row.GetProperty("id").GetInt32());
                return () => _owner.PutAsync("/lookups/seasons/order", new LookupOrderBody([.. ids.Reverse()]));
            }),
            ["DELETE /lookups/{kind}/{id:int}"] = (AuditActions.Deleted, async () =>
            {
                var id = (await _owner.PostAsync("/lookups/tags", new LookupBody("مؤقت", "Passing"))).Json.GetProperty("id").GetInt32();
                return () => _owner.DeleteAsync($"/lookups/tags/{id}");
            }),
            ["POST /size-guides"] = (AuditActions.Created, async () =>
            {
                var catalog = await CatalogAsync();
                return () => _owner.PostAsync("/size-guides", Catalog.SizeGuidesTests.Guide(catalog.CategoryId));
            }),
            ["PUT /size-guides/{id:int}"] = (AuditActions.Updated, async () =>
            {
                var catalog = await CatalogAsync();
                var id = (await _owner.PostAsync("/size-guides", Catalog.SizeGuidesTests.Guide(catalog.CategoryId))).Ok().Json.GetProperty("id").GetInt32();
                return () => _owner.PutAsync($"/size-guides/{id}", Catalog.SizeGuidesTests.Guide(catalog.CategoryId, titleEn: "Changed"));
            }),
            ["DELETE /size-guides/{id:int}"] = (AuditActions.Deleted, async () =>
            {
                var catalog = await CatalogAsync();
                var id = (await _owner.PostAsync("/size-guides", Catalog.SizeGuidesTests.Guide(catalog.CategoryId))).Ok().Json.GetProperty("id").GetInt32();
                return () => _owner.DeleteAsync($"/size-guides/{id}");
            }),
            ["POST /categories"] = (AuditActions.Created, () => Task.FromResult(
                () => _owner.PostAsync("/categories", new CategoryBody("فساتين", "Dresses")))),
            ["PUT /categories/{id:int}"] = (AuditActions.Updated, async () =>
            {
                var id = (await _owner.PostAsync("/categories", new CategoryBody("عبايات", "Abayas"))).Json.GetProperty("id").GetInt32();
                return () => _owner.PutAsync($"/categories/{id}", new CategoryBody("عبايات", "Abayas", IsActive: false));
            }),
            ["PUT /categories/order"] = (AuditActions.Updated, async () =>
            {
                var ids = (await _owner.GetAsync("/categories")).Json.EnumerateArray().Select(row => row.GetProperty("id").GetInt32()).ToList();
                return () => _owner.PutAsync("/categories/order", ids.Select((id, index) => new CategoryOrderItem(id, null, ids.Count - index)));
            }),
            ["DELETE /categories/{id:int}"] = (AuditActions.Deleted, async () =>
            {
                var id = (await _owner.PostAsync("/categories", new CategoryBody("مؤقت", "Temporary"))).Json.GetProperty("id").GetInt32();
                return () => _owner.DeleteAsync($"/categories/{id}");
            }),
            ["POST /products"] = (AuditActions.Created, async () =>
            {
                var catalog = await CatalogAsync();
                return () => _owner.PostAsync("/products", catalog.Body("New dress"));
            }),
            ["PUT /products/{id:int}"] = (AuditActions.Updated, async () =>
            {
                var (catalog, product) = await ProductAsync();
                return () => _owner.PutAsync($"/products/{CatalogSetup.Id(product)}", catalog.Body() with { Price = 999, RowVersion = CatalogSetup.Version(product) });
            }),
            ["DELETE /products/{id:int}"] = (AuditActions.Deleted, async () =>
            {
                var (_, product) = await ProductAsync();
                return () => _owner.DeleteAsync($"/products/{CatalogSetup.Id(product)}");
            }),
            ["POST /products/{id:int}/publish"] = (AuditActions.Updated, async () =>
            {
                var catalog = await CatalogAsync();
                var product = await catalog.CreateWithPictureAsync(catalog.Body("To publish"));
                return () => _owner.PostAsync($"/products/{CatalogSetup.Id(product)}/publish");
            }),
            ["POST /products/{id:int}/duplicate"] = (AuditActions.Created, async () =>
            {
                var (_, product) = await ProductAsync();
                return () => _owner.PostAsync($"/products/{CatalogSetup.Id(product)}/duplicate");
            }),
            ["POST /products/bulk"] = (AuditActions.Updated, async () =>
            {
                var (_, product) = await ProductAsync();
                return () => _owner.PostAsync("/products/bulk", new { ids = new[] { CatalogSetup.Id(product) }, action = "Deactivate" });
            }),
            ["POST /products/{id:int}/archive"] = (AuditActions.Updated, async () =>
            {
                var (_, product) = await ProductAsync();
                return () => _owner.PostAsync($"/products/{CatalogSetup.Id(product)}/archive");
            }),
            ["PUT /products/{id:int}/variants"] = (AuditActions.Updated, async () =>
            {
                var (_, product) = await ProductAsync();
                return () => _owner.PutAsync($"/products/{CatalogSetup.Id(product)}/variants", new VariantsBody(CatalogSetup.Version(product), [], [], [new(null, null, 3)]));
            }),
            ["POST /variants/{id:int}/stock-adjust"] = (AuditActions.Updated, async () =>
            {
                var (_, product) = await ProductAsync();
                var variant = CatalogSetup.Id(product.GetProperty("variants")[0]);
                return () => _owner.PostAsync($"/variants/{variant}/stock-adjust", new { change = 4, reason = "Restock", note = "Delivery" });
            }),
            ["POST /products/{id:int}/images"] = (AuditActions.Created, async () =>
            {
                var (_, product) = await ProductAsync();
                return () => _owner.UploadManyAsync($"/products/{CatalogSetup.Id(product)}/images", ("a.png", Pictures.Png(20, 10), "image/png"));
            }),
            ["PUT /products/{id:int}/images/order"] = (AuditActions.Updated, async () =>
            {
                var (_, product) = await ProductAsync();
                var pictured = (await _owner.UploadManyAsync(
                    $"/products/{CatalogSetup.Id(product)}/images", ("a.png", Pictures.Png(20, 10), "image/png"), ("b.png", Pictures.Png(20, 10), "image/png"))).Ok().Json;
                var ids = pictured.GetProperty("images").EnumerateArray().Select(CatalogSetup.Id).Reverse().ToList();
                return () => _owner.PutAsync($"/products/{CatalogSetup.Id(product)}/images/order", new ImageOrderBody(CatalogSetup.Version(pictured), ids));
            }),
            ["PATCH /products/{id:int}/images/{imageId:int}"] = (AuditActions.Updated, async () =>
            {
                var (catalog, _) = await ProductAsync();
                var product = await catalog.CreateWithPictureAsync(catalog.Body("Described"));
                var image = CatalogSetup.Id(product.GetProperty("images")[0]);
                return () => _owner.PatchAsync($"/products/{CatalogSetup.Id(product)}/images/{image}", new ImageDescriptionBody("فستان", "Dress", null));
            }),
            ["DELETE /products/{id:int}/images/{imageId:int}"] = (AuditActions.Deleted, async () =>
            {
                var (catalog, _) = await ProductAsync();
                var product = await catalog.CreateWithPictureAsync(catalog.Body("Unpictured"));
                var image = CatalogSetup.Id(product.GetProperty("images")[0]);
                return () => _owner.DeleteAsync($"/products/{CatalogSetup.Id(product)}/images/{image}");
            }),
            ["PUT /categories/{id:int}/products/order"] = (AuditActions.Updated, async () =>
            {
                var catalog = await CatalogAsync();
                var first = CatalogSetup.Id(await catalog.CreateAsync(catalog.Body("First") with { Slug = "order-first" }));
                var second = CatalogSetup.Id(await catalog.CreateAsync(catalog.Body("Second") with { Slug = "order-second" }));
                return () => _owner.PutAsync($"/categories/{catalog.CategoryId}/products/order", new { ids = new[] { second, first } });
            }),
            ["PATCH /products/{id:int}/best-seller"] = (AuditActions.Updated, async () =>
            {
                var (_, product) = await ProductAsync();
                return () => _owner.PatchAsync($"/products/{CatalogSetup.Id(product)}/best-seller", new { isBestSeller = true });
            }),
            ["PUT /best-sellers/order"] = (AuditActions.Updated, async () =>
            {
                var (catalog, _) = await ProductAsync();
                foreach (var name in (string[])["Best one", "Best two"])
                {
                    var id = CatalogSetup.Id(await catalog.CreateAsync(catalog.Body(name) with { Slug = name.Replace(' ', '-').ToLowerInvariant() }));
                    (await _owner.PatchAsync($"/products/{id}/best-seller", new { isBestSeller = true })).Ok();
                }

                var all = (await _owner.GetAsync("/best-sellers/order")).Json.EnumerateArray().Select(CatalogSetup.Id).Reverse();
                return () => _owner.PutAsync("/best-sellers/order", new { ids = all.ToArray() });
            }),
            ["PUT /popular-searches"] = (AuditActions.Created, () => Task.FromResult(
                () => _owner.PutAsync("/popular-searches", PopularAbaya))),
            ["POST /coupons"] = (AuditActions.Created, () => Task.FromResult(
                () => _owner.PostAsync("/coupons", new CouponBody(_api.Clock.UtcNow)))),
            ["PUT /coupons/{id:int}"] = (AuditActions.Updated, async () =>
            {
                var (id, version) = await CouponAsync();
                return () => _owner.PutAsync(
                    $"/coupons/{id}", new CouponBody(_api.Clock.UtcNow) { Code = $"NEW-{id}", Name = "Renamed", Version = version });
            }),
            ["PATCH /coupons/{id:int}/active"] = (AuditActions.Updated, async () =>
            {
                var (id, version) = await CouponAsync();
                return () => _owner.PatchAsync($"/coupons/{id}/active", new { isActive = false, version });
            }),
            ["DELETE /coupons/{id:int}"] = (AuditActions.Deleted, async () =>
            {
                var (id, _) = await CouponAsync();
                return () => _owner.DeleteAsync($"/coupons/{id}");
            }),
            ["POST /coupons/{id:int}/uses/export"] = (AuditActions.CouponUsesExported, async () =>
            {
                var (id, _) = await CouponAsync();
                return () => _owner.PostAsync($"/coupons/{id}/uses/export");
            }),
            ["POST /coupons/{id:int}/codes/export"] = (AuditActions.CouponCodesExported, async () =>
            {
                var (id, _) = await CouponAsync(isBatch: true);
                return () => _owner.PostAsync($"/coupons/{id}/codes/export");
            }),
            ["POST /reviews/status"] = (AuditActions.Updated, async () =>
            {
                var (id, version) = await ReviewAsync();
                return () => _owner.PostAsync("/reviews/status", new { reviews = new[] { new { id, version } }, status = "Approved" });
            }),
            ["PUT /reviews/{id:int}/featured"] = (AuditActions.Updated, async () =>
            {
                var (id, version) = await ReviewAsync(ReviewStatus.Approved);
                return () => _owner.PutAsync($"/reviews/{id}/featured", new { isFeatured = true, version });
            }),
            ["PUT /reviews/{id:int}/note"] = (AuditActions.Updated, async () =>
            {
                var (id, version) = await ReviewAsync();
                return () => _owner.PutAsync($"/reviews/{id}/note", new { note = StaffNote, version });
            }),
            ["POST /messages/{id:int}/read"] = (AuditActions.Updated, async () =>
            {
                var (id, _) = await MessageAsync();
                return () => _owner.PostAsync($"/messages/{id}/read");
            }),
            ["POST /messages/{id:int}/take"] = (AuditActions.Updated, async () =>
            {
                var (id, _) = await MessageAsync();
                return () => _owner.PostAsync($"/messages/{id}/take");
            }),
            ["PUT /messages/{id:int}/status"] = (AuditActions.Updated, async () =>
            {
                var (id, version) = await MessageAsync();
                return () => _owner.PutAsync($"/messages/{id}/status", new { status = "Spam", version });
            }),
            ["PUT /messages/{id:int}/note"] = (AuditActions.Updated, async () =>
            {
                var (id, version) = await MessageAsync();
                return () => _owner.PutAsync($"/messages/{id}/note", new { note = StaffNote, version });
            }),
            ["POST /search-synonyms"] = (AuditActions.Created, () => Task.FromResult(
                () => _owner.PostAsync("/search-synonyms", GroupOf("عباية", "abaya")))),
            ["PUT /search-synonyms/{id:int}"] = (AuditActions.Created, async () =>
            {
                var group = CatalogSetup.Id((await _owner.PostAsync("/search-synonyms", GroupOf("فستان", "dress"))).Ok().Json);
                return () => _owner.PutAsync($"/search-synonyms/{group}", GroupOf("فستان", "gown"));
            }),
            ["DELETE /search-synonyms/{id:int}"] = (AuditActions.Deleted, async () =>
            {
                var group = CatalogSetup.Id((await _owner.PostAsync("/search-synonyms", GroupOf("شنطة", "bag"))).Ok().Json);
                return () => _owner.DeleteAsync($"/search-synonyms/{group}");
            }),
            ["POST /uploads/images"] = (AuditActions.ImageUploaded, () => Task.FromResult(
                () => _owner.UploadAsync("/uploads/images", Pictures.Png(20, 10), "a.png", "image/png"))),

            ["PATCH /orders/{id:int}/status"] = (AuditActions.Updated, async () =>
            {
                var (id, version) = await OrderAsync();
                return () => _owner.PatchAsync($"/orders/{id}/status", new { status = "Confirmed", note = StaffNote, version });
            }),
            ["POST /orders/{id:int}/returns"] = (AuditActions.Updated, async () =>
            {
                var (id, version) = await OrderAsync(OrderStatus.Confirmed, OrderStatus.Preparing, OrderStatus.Shipped);
                var itemId = CatalogSetup.Id((await _owner.GetAsync($"/orders/{id}")).Ok().Json.GetProperty("items")[0]);
                return () => _owner.PostAsync(
                    $"/orders/{id}/returns", new { lines = new[] { new { itemId, restock = true } }, note = StaffNote, version });
            }),
            ["PUT /orders/{id:int}/delivery"] = (AuditActions.Updated, async () =>
            {
                var (id, version) = await OrderAsync();
                var order = (await _owner.GetAsync($"/orders/{id}")).Ok().Json;
                return () => _owner.PutAsync($"/orders/{id}/delivery", new
                {
                    recipientName = "Corrected Recipient",
                    recipientPhone = "01155555555",
                    address = new
                    {
                        governorateId = order.GetProperty("delivery").GetProperty("governorateId").GetInt32(),
                        city = "Corrected City",
                        street = "Corrected Street",
                        building = "9",
                    },
                    seenTotal = order.GetProperty("total").GetDecimal(),
                    version,
                });
            }),
            ["PUT /orders/{id:int}/note"] = (AuditActions.Updated, async () =>
            {
                var (id, version) = await OrderAsync();
                return () => _owner.PutAsync($"/orders/{id}/note", new { note = StaffNote, version });
            }),
            ["POST /orders/{id:int}/notifications/{type}/resend"] = (AuditActions.OrderMessageResent, async () =>
            {
                var (id, _) = await OrderAsync();
                await _api.SaveAsync(async db =>
                {
                    db.OrderNotifications.Add(OrderNotification.For(id, OrderNotificationType.Placed, _api.Clock.UtcNow));
                    await db.SaveChangesAsync();
                    return await db.OrderNotifications.ExecuteUpdateAsync(set => set
                        .SetProperty(row => row.State, NotificationState.Failed).SetProperty(row => row.Failure, NotificationFailure.NoWhatsApp));
                });
                return () => _owner.PostAsync($"/orders/{id}/notifications/Placed/resend");
            }),
            ["POST /orders/export"] = (AuditActions.OrdersExported, () => Task.FromResult(
                () => _owner.PostAsync("/orders/export", new { }))),
            ["POST /customers/{id:int}/block"] = (AuditActions.CustomerBlocked, async () =>
            {
                var id = await _api.CustomerAsync("01012345671");
                return () => _owner.PostAsync($"/customers/{id}/block", new { reason = StaffNote });
            }),
            ["POST /customers/{id:int}/unblock"] = (AuditActions.CustomerUnblocked, async () =>
            {
                var id = await _api.CustomerAsync("01012345672");
                (await _owner.PostAsync($"/customers/{id}/block", new { reason = StaffNote })).Ok();
                return () => _owner.PostAsync($"/customers/{id}/unblock");
            }),
            ["POST /customers/export"] = (AuditActions.CustomersExported, () => Task.FromResult(
                () => _owner.PostAsync("/customers/export", new { }))),
            ["POST /reports/export"] = (AuditActions.ReportExported, () => Task.FromResult(
                () => _owner.PostAsync("/reports/export", new { report = "Sales", period = "Today" }))),

            // Last, because it changes how everyone signs in.
            ["PUT /security-settings"] = (AuditActions.Created, () => Task.FromResult(
                () => _owner.PutAsync("/security-settings", new { requireTwoFactorForAdmins = true }))),
        };
        Assert.Equal(
            AdminRoutes.Of(_api).Where(route => !route.StartsWith("GET ", StringComparison.Ordinal)),
            calls.Keys.Concat(WithoutEntry).Order(StringComparer.Ordinal));

        foreach (var (route, (action, prepare)) in calls)
        {
            (await _owner.RefreshAsync()).Ok(); // The clock moves a little with every code.
            var call = await prepare();
            var before = (await _api.AuditAsync()).Count;

            var answer = await call();
            Assert.True((int)answer.Status is 200 or 201 or 204, $"{route}: {(int)answer.Status} {answer.Body}");

            var added = (await _api.AuditAsync())[before..];
            Assert.True(added.Exists(entry => entry.Action == action && entry.AdminUserId is not null), $"{route}: no {action}");
        }

        string[] secrets =
        [
            AdminApi.Password, Temporary, "passwordHash", "twoFactorSecret", "recoveryCode", .. _ownerApp.RecoveryCodes,
            StaffNote, "Ordering Customer", "Ordered Street", "Corrected", "20105555", "1155555555", // Of an order (011).
            "Reviewed in private", // Of a review (013).
            "Writing Shopper", "Written in private", "1255555555", // Of a contact message (014).
        ];
        Assert.All((await _api.AuditAsync()).Where(entry => entry.ChangesJson is not null), entry => Assert.All(secrets,
            secret => Assert.DoesNotContain(secret, entry.ChangesJson, StringComparison.OrdinalIgnoreCase)));
    }

    private async Task<CatalogSetup> CatalogAsync() => await CatalogSetup.StartAsync(_owner, $"Section {++_people}");

    private async Task<(CatalogSetup Catalog, JsonElement Product)> ProductAsync()
    {
        var catalog = await CatalogAsync();
        return (catalog, await catalog.CreateAsync(catalog.Body($"Dress {++_people}")));
    }

    private async Task<(int Id, string Version)> CouponAsync(bool isBatch = false)
    {
        var body = new CouponBody(_api.Clock.UtcNow);
        var created = (await _owner.PostAsync("/coupons", isBatch
            ? body with { Code = null, CodePrefix = "RMD", CodesCount = 2 }
            : body with { Code = $"CODE-{++_people}" })).Created();
        return (CatalogSetup.Id(created.Json), created.Text("version")!);
    }

    /// <summary>A guest's review with a comment.</summary>
    private async Task<(int Id, string Version)> ReviewAsync(ReviewStatus status = ReviewStatus.Pending)
    {
        var (_, product) = await ProductAsync();
        return await _api.SaveAsync(async db =>
        {
            var author = ReviewAuthor.Guest(GuestKey.Of(ShopperId.NewGuest()), ++_people);
            var review = Review.Send(CatalogSetup.Id(product), author, 5, ReviewComment.Create("Reviewed in private").Value, _api.Clock.UtcNow);
            if (status is not ReviewStatus.Pending)
            {
                Assert.True(review.Decide(status, await db.AdminUsers.Select(found => found.Id).FirstAsync(), _api.Clock.UtcNow).IsSuccess);
            }

            db.Reviews.Add(review);
            await db.SaveChangesAsync();
            return (review.Id, Convert.ToHexString(review.RowVersion));
        });
    }

    /// <summary>A guest's message from the contact page.</summary>
    private Task<(int Id, string Version)> MessageAsync() => _api.SaveAsync(async db =>
    {
        var message = ContactMessage.Send(
            Guid.NewGuid(), null, ContactText.Create("Writing Shopper", "Written in private", null).Value,
            PhoneNumber.Create("01255555555").Value, ContactMessageType.Inquiry, Language.Ar, isChecked: true, hasBrandEmail: false,
            _api.Clock.UtcNow);
        db.ContactMessages.Add(message);
        await db.SaveChangesAsync();
        return (message.Id, Convert.ToHexString(message.RowVersion));
    });

    /// <summary>An order as a customer placed it, then taken through these steps.</summary>
    private async Task<(int Id, string Version)> OrderAsync(params OrderStatus[] steps)
    {
        var (_, variant) = await (await CatalogAsync()).StockedAsync(4);
        var phone = PhoneNumber.CreateEgyptianMobile($"0105555{++_people:0000}").Value;
        return await _api.SaveAsync(async db =>
        {
            var now = _api.Clock.UtcNow;
            var details = CustomerDetails.Create("Ordering Customer", new DateOnly(1995, 5, 1), Gender.Female, null, DateOnly.FromDateTime(now)).Value;
            var customer = Customer.Register(phone, details, Language.Ar, new Agreement(IsNeeded: false, IsGiven: false), now).Value;
            db.Customers.Add(customer);
            await db.SaveChangesAsync();

            var cairo = await db.Governorates.AsNoTracking().OrderBy(found => found.DisplayOrder).FirstAsync();
            Assert.True(cairo.Change(Money.Create(50).Value, 1, 3, isActive: true).IsSuccess);
            var sold = await db.ProductVariants.SingleAsync(found => found.Id == variant);
            var bag = CartPricing.Price(
                [new CartLine(variant, 1, 1, now)], new Dictionary<int, CartOffer> { [variant] = new(sold, 1200, true) }, threshold: 5);
            var address = AddressDetails.Create(null, cairo.Id, "Cairo", null, "Ordered Street", "1", null, null, null, null).Value;
            var name = LocalizedText.Create("فستان", "Dress", 200).Value;
            var order = Order.Place(
                new OrderRequest($"DK-261215-{_people:0000}", Guid.NewGuid(), null, Language.Ar), customer,
                DeliveryDetails.Create("Ordering Customer", phone.Value, customer, address, cairo.Name).Value,
                CheckoutQuote.For(bag, cairo, freeShippingThreshold: null).Value,
                new Dictionary<int, OrderedProduct> { [variant] = new(sold.ProductId, "DK-1", name, null, null, null, null, null) }, now).Value;
            db.Orders.Add(order);
            await db.SaveChangesAsync();
            var admin = await db.AdminUsers.Select(found => found.Id).FirstAsync();
            Assert.All(steps, step => Assert.True(order.ChangeStatus(step, OrderActor.Admin(admin), now).IsSuccess));
            await db.SaveChangesAsync();
            return (order.Id, Convert.ToHexString(order.RowVersion));
        });
    }

    /// <summary>A code works once, so each use needs a later one.</summary>
    private string NextCode(Authenticator app)
    {
        _api.Clock.Advance(TimeSpan.FromSeconds(30));
        return app.Code();
    }

    private async Task<(string Email, int Id)> AddAsync(bool mustChangePassword = false)
    {
        var email = $"person{++_people}@example.com";
        return (email, await _api.AddAdminAsync(email, AdminRole.OrdersStaff, mustChangePassword));
    }

    private static object GroupOf(params string[] words) => new { words };
}
