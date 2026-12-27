using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>
/// T010, T013: how customers are stored and who counts as signed in. There is no route yet, so the scheme is asked
/// directly; the routes are covered from SignInTests on.
/// </summary>
public sealed class CustomerAuthTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => _api = await AdminApi.StartAsync(backing);

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task A_customer_is_stored_as_she_registered()
    {
        var id = await AddCustomerAsync("01012345678");

        var customer = await FindAsync(id);

        Assert.Equal(("منى علي", "+201012345678", new DateOnly(1998, 4, 2)), (customer.FullName, customer.Phone!.Value, customer.DateOfBirth));
        Assert.Equal((Gender.Female, "mona@example.com", Language.Ar), (customer.Gender, customer.Email!.Value, customer.PreferredLocale));
        Assert.Equal(_api.Clock.UtcNow, customer.TermsAgreedAt);
        Assert.Empty(await _api.AuditAsync()); // The audit log is for admins.
    }

    [Fact]
    public async Task A_phone_belongs_to_one_customer_until_she_deletes_her_account()
    {
        var first = await AddCustomerAsync("01012345678");
        await Assert.ThrowsAsync<DbUpdateException>(() => AddCustomerAsync("01012345678"));

        await ChangeAsync(first, customer => customer.Delete(_api.Clock.UtcNow));
        await ChangeAsync(await AddCustomerAsync("01012345678"), customer => customer.Delete(_api.Clock.UtcNow));

        Assert.NotEqual(first, await AddCustomerAsync("01012345678"));
    }

    [Theory]
    [InlineData("FullName = NULL")]
    [InlineData("PhoneE164 = NULL")]
    [InlineData("DateOfBirth = NULL")]
    [InlineData("Gender = NULL")]
    [InlineData("DeletedAt = SYSUTCDATETIME()")]
    public async Task Personal_columns_are_empty_only_for_a_deleted_account(string change)
    {
        await AddCustomerAsync("01012345678");

        // One of the texts above, never user input.
#pragma warning disable EF1002
        var refused = await Assert.ThrowsAsync<SqlException>(() => _api.WithDbAsync(db =>
            db.Database.ExecuteSqlRawAsync($"UPDATE Customers SET {change}", Token)));
#pragma warning restore EF1002

        Assert.Contains("CK_Customers_Deleted", refused.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Her_cookie_signs_her_in()
    {
        var id = await AddCustomerAsync("01012345678");
        var (token, session) = await StartSessionAsync(id);

        var user = await AuthenticateAsync(CustomerTokens.Audience, cookie: token);

        Assert.True(user.Succeeded);
        var (who, whichSession) = Current<ICurrentCustomer, (int?, Guid?)>(user, current => (current.Id, current.SessionId));
        Assert.Equal((id, session), (who, whichSession));
        Assert.Null(Current<ICurrentAdmin, int?>(user, current => current.Id)); // Her number is not an admin's.
    }

    [Fact]
    public async Task Only_the_cookie_counts()
    {
        var (token, _) = await StartSessionAsync(await AddCustomerAsync("01012345678"));

        Assert.False((await AuthenticateAsync(CustomerTokens.Audience, header: token)).Succeeded);
    }

    [Fact]
    public async Task Tokens_of_the_dashboard_and_of_the_shop_never_open_the_other()
    {
        // The first admin and the first customer have the same number.
        var adminId = await _api.AddOwnerAsync();
        var admin = await _api.SignInAsync(AdminApi.OwnerEmail);
        var customerId = await AddCustomerAsync("01012345678");
        Assert.Equal(adminId, customerId);
        var (token, _) = await StartSessionAsync(customerId);

        Assert.False((await AuthenticateAsync(CustomerTokens.Audience, cookie: admin.AccessToken)).Succeeded);
        Assert.False((await AuthenticateAsync(AdminTokens.Audience, header: token)).Succeeded);

        var asAdmin = await AuthenticateAsync(AdminTokens.Audience, header: admin.AccessToken);
        Assert.Equal(adminId, Current<ICurrentAdmin, int?>(asAdmin, current => current.Id));
        Assert.Null(Current<ICurrentCustomer, int?>(asAdmin, current => current.Id));
    }

    [Fact]
    public async Task An_access_token_lives_15_minutes()
    {
        var (token, _) = await StartSessionAsync(await AddCustomerAsync("01012345678"));

        _api.Clock.Advance(TimeSpan.FromMinutes(15) - TimeSpan.FromSeconds(1));
        Assert.True((await AuthenticateAsync(CustomerTokens.Audience, cookie: token)).Succeeded);

        _api.Clock.Advance(TimeSpan.FromSeconds(1));
        Assert.False((await AuthenticateAsync(CustomerTokens.Audience, cookie: token)).Succeeded);
    }

    [Fact]
    public async Task Blocking_works_at_once()
    {
        await _api.AddOwnerAsync();
        await AssertEndsTheSessionAsync(db => db.BlockAsync(_api.Clock.UtcNow));
    }

    [Theory]
    [InlineData("UPDATE Customers SET DeletedAt = SYSUTCDATETIME(), FullName = NULL, SearchName = NULL, PhoneE164 = NULL, DateOfBirth = NULL, Gender = NULL, Email = NULL")]
    [InlineData("UPDATE CustomerRefreshTokens SET RevokedAt = SYSUTCDATETIME()")]
    [InlineData("DELETE CustomerRefreshTokens")]
    public Task Deleting_and_signing_out_work_at_once(string change) =>
        AssertEndsTheSessionAsync(db => db.Database.ExecuteSqlRawAsync(change, Token));

    [Fact]
    public async Task Without_a_session_she_is_told_that_it_ended()
    {
        await using var scope = _api.Services.CreateAsyncScope();
        var context = NewRequest(scope.ServiceProvider);
        using var body = new MemoryStream();
        context.Response.Body = body;

        await context.ChallengeAsync(CustomerTokens.Audience);

        Assert.Equal((int)HttpStatusCode.Unauthorized, context.Response.StatusCode);
        var problem = JsonSerializer.Deserialize<JsonElement>(body.ToArray());
        Assert.Equal("SESSION_ENDED", problem.GetProperty("code").GetString());
    }

    private static DefaultHttpContext NewRequest(IServiceProvider services) => new()
    {
        RequestServices = services,
        Request = { Path = "/api/v1/me" },
    };

    private async Task AssertEndsTheSessionAsync(Func<AppDbContext, Task<int>> change)
    {
        var (token, _) = await StartSessionAsync(await AddCustomerAsync("01012345678"));
        Assert.True((await AuthenticateAsync(CustomerTokens.Audience, cookie: token)).Succeeded);

        await _api.WithDbAsync(change);

        Assert.False((await AuthenticateAsync(CustomerTokens.Audience, cookie: token)).Succeeded);
    }

    private async Task<AuthenticateResult> AuthenticateAsync(string scheme, string? cookie = null, string? header = null)
    {
        await using var scope = _api.Services.CreateAsyncScope();
        var context = NewRequest(scope.ServiceProvider);
        if (cookie is not null)
        {
            context.Request.Headers.Cookie = $"dk_access={cookie}";
        }

        if (header is not null)
        {
            context.Request.Headers.Authorization = $"Bearer {header}";
        }

        return await context.AuthenticateAsync(scheme);
    }

    /// <summary>What the use cases of a request by this user are told.</summary>
    private TResult Current<TCurrent, TResult>(AuthenticateResult user, Func<TCurrent, TResult> read)
        where TCurrent : notnull
    {
        using var scope = _api.Services.CreateScope();
        var context = NewRequest(scope.ServiceProvider);
        context.User = user.Principal!;
        scope.ServiceProvider.GetRequiredService<IHttpContextAccessor>().HttpContext = context;
        return read(scope.ServiceProvider.GetRequiredService<TCurrent>());
    }

    private Task<int> AddCustomerAsync(string phone) => _api.SaveAsync(async db =>
    {
        var details = CustomerDetails.Create(
            "منى علي", new DateOnly(1998, 4, 2), Gender.Female, "mona@example.com", new DateOnly(2026, 12, 15)).Value;
        var customer = Customer.Register(
            PhoneNumber.CreateEgyptianMobile(phone).Value, details, Language.Ar, new Agreement(true, true), _api.Clock.UtcNow).Value;
        db.Customers.Add(customer);
        await db.SaveChangesAsync(Token);
        return customer.Id;
    });

    private Task<Customer> FindAsync(int id) =>
        _api.WithDbAsync(db => db.Customers.AsNoTracking().SingleAsync(customer => customer.Id == id, Token));

    private Task<int> ChangeAsync(int id, Action<Customer> change) => _api.SaveAsync(async db =>
    {
        change(await db.Customers.SingleAsync(customer => customer.Id == id, Token));
        return await db.SaveChangesAsync(Token);
    });

    private async Task<(string AccessToken, Guid SessionId)> StartSessionAsync(int customerId)
    {
        var tokens = _api.Services.GetRequiredService<ITokenService>();
        var session = await _api.SaveAsync(async db =>
        {
            var token = CustomerRefreshToken.StartSession(
                customerId, tokens.CreateRefreshToken().Hash, _api.Clock.UtcNow, "41.0.0.1", "Browser");
            db.CustomerRefreshTokens.Add(token);
            await db.SaveChangesAsync(Token);
            return token.FamilyId;
        });
        return (tokens.CreateCustomerToken(customerId, session).Value, session);
    }
}
