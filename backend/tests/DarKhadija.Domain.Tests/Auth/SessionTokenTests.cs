using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Customers;

namespace DarKhadija.Domain.Tests.Auth;

/// <summary>T003: admins and customers share one rotation rule and differ only in how long a session lasts.</summary>
public class SessionTokenTests
{
    private static readonly DateTime Now = new(2026, 12, 23, 9, 0, 0, DateTimeKind.Utc);

    private readonly CustomerRefreshToken _first = CustomerRefreshToken.StartSession(7, "first", Now, "10.0.0.1", "Browser");

    [Fact]
    public void An_admins_session_lasts_7_days_without_use_and_30_in_all()
    {
        var token = RefreshToken.StartSession(1, "admin", Now, null, null);

        Assert.Equal(Now.AddDays(7), token.ExpiresAt);
        Assert.Equal(Now.AddDays(30), token.SessionExpiresAt);
    }

    [Fact]
    public void A_customers_session_lasts_30_days_without_a_visit()
    {
        Assert.Equal(RefreshTokenState.Valid, _first.StateAt(Now.AddDays(30).AddSeconds(-1)));
        Assert.Equal(RefreshTokenState.Ended, _first.StateAt(Now.AddDays(30)));
    }

    [Fact]
    public void Each_visit_starts_the_30_days_again()
    {
        var next = _first.Replace("second", Now.AddDays(29), "10.0.0.2", "Other");

        Assert.Equal((_first.FamilyId, 7), (next.FamilyId, next.CustomerId));
        Assert.Equal(("second", "10.0.0.2", "Other"), (next.TokenHash, next.CreatedByIp, next.UserAgent));
        Assert.Equal(Now.AddDays(59), next.ExpiresAt);
        Assert.Equal(RefreshTokenState.Valid, next.StateAt(Now.AddDays(40)));
    }

    [Fact]
    public void Visits_never_carry_a_session_past_one_year()
    {
        var token = _first;
        for (var day = 20; day < 365; day += 20)
        {
            token = token.Replace($"day {day}", Now.AddDays(day), null, null);
        }

        Assert.Equal(Now.AddDays(365), token.ExpiresAt);
        Assert.Equal(RefreshTokenState.Ended, token.StateAt(Now.AddDays(365)));
    }

    [Fact]
    public void A_replaced_token_is_accepted_for_30_seconds_and_then_counts_as_reuse()
    {
        _first.Replace("second", Now, null, null);
        _first.Replace("third", Now.AddSeconds(20), null, null); // A second tab does not start the 30 seconds again.

        Assert.Equal(RevokeReason.Replaced, _first.RevokeReason);
        Assert.Equal("second", _first.ReplacedByTokenHash);
        Assert.Equal(RefreshTokenState.JustReplaced, _first.StateAt(Now.AddSeconds(29)));
        Assert.Equal(RefreshTokenState.Reused, _first.StateAt(Now.AddSeconds(30)));
    }
}
