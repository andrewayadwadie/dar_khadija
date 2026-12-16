using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;

namespace DarKhadija.Api.IntegrationTests.Admins;

public sealed class AdminUsersTests(Backing backing) : IAsyncLifetime
{
    private const string StaffEmail = "staff@example.com";

    private const string Temporary = "Temporary-Word-7";

    private AdminApi _api = null!;
    private Browser _owner = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task New_admin_is_listed_and_must_replace_the_temporary_password()
    {
        var created = (await CreateAsync(" Staff@Example.com ", "OrdersStaff")).Ok();

        Assert.Equal(StaffEmail, created.Text("email"));
        Assert.Equal("True", created.Text("mustChangePassword"));
        Assert.Equal(created.Body, (await _owner.GetAsync($"/users/{created.Text("id")}")).Ok().Body);
        var list = (await _owner.GetAsync("/users")).Ok();
        Assert.Equal("2", list.Text("total"));
        Assert.Equal("NewPassword", (await _api.NewBrowser().LoginAsync(StaffEmail, Temporary)).Text("step"));

        var entry = Assert.Single(await _api.AuditAsync(AuditActions.Created), item => item.AdminUserId is not null);
        Assert.Equal(created.Text("id"), entry.EntityId);
        Assert.Contains("\"new\":\"OrdersStaff\"", entry.ChangesJson);
        Assert.DoesNotContain("password", entry.ChangesJson, StringComparison.OrdinalIgnoreCase);
    }

    [Theory]
    [InlineData(AdminApi.OwnerEmail, Temporary, HttpStatusCode.Conflict, "ADMIN_EMAIL_TAKEN")]
    [InlineData("not-an-email", Temporary, HttpStatusCode.BadRequest, "VALIDATION_FAILED")]
    [InlineData("new@example.com", "short", HttpStatusCode.BadRequest, "PASSWORD_TOO_SHORT")]
    [InlineData("new@example.com", "1234567890", HttpStatusCode.BadRequest, "PASSWORD_TOO_COMMON")]
    public async Task Refuses_a_bad_new_admin(string email, string password, HttpStatusCode status, string code) =>
        (await CreateAsync(email, "Manager", password)).Refused(status, code);

    [Fact]
    public async Task Unknown_role_is_refused() =>
        (await CreateAsync("new@example.com", "Queen")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

    [Fact]
    public async Task Editing_records_the_old_and_the_new_value()
    {
        var id = await _api.AddAdminAsync(StaffEmail, AdminRole.OrdersStaff);

        var answer = (await _owner.PutAsync($"/users/{id}", new { fullName = " نور ", role = "Manager" })).Ok();

        Assert.Equal("نور", answer.Text("fullName"));
        var entry = Assert.Single(await _api.AuditAsync(AuditActions.Updated));
        Assert.Equal(
            """{"fullName":{"old":"Name of staff@example.com","new":"نور"},"role":{"old":"OrdersStaff","new":"Manager"}}""",
            entry.ChangesJson);
        Assert.Equal(_owner.Ip, entry.Ip);
    }

    [Fact]
    public async Task Deactivating_ends_her_sessions_and_reactivating_lets_her_back()
    {
        var id = await _api.AddAdminAsync(StaffEmail, AdminRole.OrdersStaff);
        var staff = await _api.SignInAsync(StaffEmail);

        (await _owner.PatchAsync($"/users/{id}/active", new { isActive = false })).Ok();
        (await staff.GetAsync("/auth/me")).Refused(HttpStatusCode.Unauthorized, "UNAUTHORIZED");
        (await _api.NewBrowser().LoginAsync(StaffEmail)).Refused(HttpStatusCode.Unauthorized, "AUTH_INVALID_CREDENTIALS");

        (await _owner.PatchAsync($"/users/{id}/active", new { isActive = true })).Ok();
        (await staff.GetAsync("/auth/me")).Refused(HttpStatusCode.Unauthorized, "UNAUTHORIZED");
        await _api.SignInAsync(StaffEmail);
    }

    [Fact]
    public async Task Password_reset_ends_sessions_and_a_lockout()
    {
        var id = await _api.AddAdminAsync(StaffEmail, AdminRole.OrdersStaff);
        var staff = await _api.SignInAsync(StaffEmail);
        for (var attempt = 0; attempt < AdminUser.MaxFailedAttempts; attempt++)
        {
            await _api.NewBrowser().LoginAsync(StaffEmail, "Wrong-Password-1");
        }

        (await _owner.PostAsync($"/users/{id}/reset-password", new { temporaryPassword = Temporary })).Ok();

        (await staff.GetAsync("/auth/me")).Refused(HttpStatusCode.Unauthorized, "UNAUTHORIZED");
        (await _api.NewBrowser().LoginAsync(StaffEmail)).Refused(HttpStatusCode.Unauthorized, "AUTH_INVALID_CREDENTIALS");
        Assert.Equal("NewPassword", (await _api.NewBrowser().LoginAsync(StaffEmail, Temporary)).Text("step"));
        var entry = Assert.Single(await _api.AuditAsync(AuditActions.PasswordReset));
        Assert.Equal((AuditCategory.Security, null), (entry.Category, entry.ChangesJson));
    }

    [Fact]
    public async Task Password_date_follows_every_new_password()
    {
        var created = _api.Clock.UtcNow;
        var id = (await CreateAsync(StaffEmail, "OrdersStaff")).Ok().Text("id");
        Assert.Equal(created, (await _api.FindAdminAsync(StaffEmail)).PasswordChangedAt);

        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var browser = _api.NewBrowser();
        var login = await browser.LoginAsync(StaffEmail, Temporary);
        (await browser.ContinueAsync("/auth/password/first",
            new { challengeToken = login.Text("challengeToken"), newPassword = "Chosen-By-Her-8" })).Ok();
        Assert.Equal("2026-12-15T08:31:00Z", (await browser.GetAsync("/auth/me")).Text("passwordChangedAt"));

        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        (await _owner.PostAsync($"/users/{id}/reset-password", new { temporaryPassword = Temporary })).Ok();
        Assert.Equal(created.AddMinutes(2), (await _api.FindAdminAsync(StaffEmail)).PasswordChangedAt);
        await _api.AssertNoProfileDatesInAuditAsync();
    }

    [Fact]
    public async Task Weak_temporary_password_changes_nothing()
    {
        var id = await _api.AddAdminAsync(StaffEmail, AdminRole.OrdersStaff);

        (await _owner.PostAsync($"/users/{id}/reset-password", new { temporaryPassword = "short" }))
            .Refused(HttpStatusCode.BadRequest, "PASSWORD_TOO_SHORT");

        await _api.SignInAsync(StaffEmail);
    }

    [Fact]
    public async Task Owner_uses_her_profile_for_her_own_password()
    {
        var id = (await _api.FindAdminAsync(AdminApi.OwnerEmail)).Id;

        (await _owner.PostAsync($"/users/{id}/reset-password", new { temporaryPassword = Temporary }))
            .Refused(HttpStatusCode.Conflict, "ADMIN_OWN_ACCOUNT");
    }

    [Fact]
    public async Task Last_active_owner_stays()
    {
        var id = (await _api.FindAdminAsync(AdminApi.OwnerEmail)).Id;

        (await _owner.PatchAsync($"/users/{id}/active", new { isActive = false }))
            .Refused(HttpStatusCode.Conflict, "ADMIN_LAST_OWNER");
        (await _owner.PutAsync($"/users/{id}", new { fullName = "Owner", role = "Manager" }))
            .Refused(HttpStatusCode.Conflict, "ADMIN_LAST_OWNER");
        (await _owner.PutAsync($"/users/{id}", new { fullName = "New name", role = "Owner" })).Ok();
    }

    [Fact]
    public async Task Two_owners_cannot_remove_each_other_at_the_same_moment()
    {
        var first = (await _api.FindAdminAsync(AdminApi.OwnerEmail)).Id;
        var second = await _api.AddAdminAsync("second@example.com", AdminRole.Owner);
        var other = await _api.SignInAsync("second@example.com");

        var answers = await Task.WhenAll(
            _owner.PatchAsync($"/users/{second}/active", new { isActive = false }),
            other.PutAsync($"/users/{first}", new { fullName = "Owner", role = "Manager" }));

        Assert.Single(answers, answer => answer.Status == HttpStatusCode.OK);
        var left = await _api.WithDbAsync(db => Task.FromResult(
            db.AdminUsers.Count(admin => admin.Role == AdminRole.Owner && admin.IsActive)));
        Assert.Equal(1, left);
    }

    [Fact]
    public async Task Same_email_twice_at_the_same_moment_creates_one()
    {
        var answers = await Task.WhenAll(CreateAsync(StaffEmail, "Manager"), CreateAsync(StaffEmail, "Manager"));

        Assert.Single(answers, answer => answer.Status == HttpStatusCode.OK);
        Assert.Single(answers, answer => answer.Status == HttpStatusCode.Conflict);
    }

    [Theory]
    [InlineData("GET", "/users/999")]
    [InlineData("PUT", "/users/999")]
    [InlineData("PATCH", "/users/999/active")]
    [InlineData("POST", "/users/999/reset-password")]
    [InlineData("DELETE", "/users/999/2fa")]
    public async Task Unknown_admin_is_not_found(string method, string path) =>
        (await _owner.SendAsync(new HttpMethod(method), path, path switch
        {
            "/users/999" when method == "PUT" => new { fullName = "Nobody", role = "Manager" },
            "/users/999/active" => new { isActive = true },
            "/users/999/reset-password" => new { temporaryPassword = Temporary },
            _ => null,
        })).Refused(HttpStatusCode.NotFound, "ADMIN_NOT_FOUND");

    [Fact]
    public async Task List_is_paged()
    {
        await _api.AddAdminAsync("a@example.com", AdminRole.Manager);
        await _api.AddAdminAsync("b@example.com", AdminRole.Manager);

        var page = (await _owner.GetAsync("/users?page=2&pageSize=2")).Ok();

        Assert.Equal(1, page.Json.GetProperty("items").GetArrayLength());
        Assert.Equal("3", page.Text("total"));
        (await _owner.GetAsync("/users?pageSize=101")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _owner.GetAsync("/users?page=0")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    private Task<Answer> CreateAsync(string email, string role, string password = Temporary) =>
        _owner.PostAsync("/users", new { email, fullName = "New admin", role, temporaryPassword = password });
}
