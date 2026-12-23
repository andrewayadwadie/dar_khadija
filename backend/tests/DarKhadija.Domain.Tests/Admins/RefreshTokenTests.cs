using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auth;

namespace DarKhadija.Domain.Tests.Admins;

public class RefreshTokenTests
{
    private static readonly DateTime Now = new(2026, 12, 16, 9, 0, 0, DateTimeKind.Utc);

    private readonly RefreshToken _first = RefreshToken.StartSession(7, "first", Now, "10.0.0.1", "Browser");

    [Fact]
    public void Lives_seven_days_without_use()
    {
        Assert.Equal(RefreshTokenState.Valid, _first.StateAt(Now.AddDays(7).AddSeconds(-1)));
        Assert.Equal(RefreshTokenState.Ended, _first.StateAt(Now.AddDays(7)));
    }

    [Fact]
    public void Replacement_continues_the_same_session()
    {
        var next = _first.Replace("second", Now.AddDays(2), null, null);

        Assert.Equal((_first.FamilyId, 7), (next.FamilyId, next.AdminUserId));
        Assert.Equal(Now.AddDays(9), next.ExpiresAt);
        Assert.Equal(RefreshTokenState.Valid, next.StateAt(Now.AddDays(2)));
    }

    [Fact]
    public void Daily_use_never_goes_beyond_30_days()
    {
        var token = _first;
        for (var day = 1; day < 30; day++)
        {
            token = token.Replace($"day {day}", Now.AddDays(day), null, null);
        }

        Assert.Equal(Now.AddDays(30), token.ExpiresAt);
        Assert.Equal(RefreshTokenState.Ended, token.StateAt(Now.AddDays(30)));
    }

    [Fact]
    public void Replaced_token_is_accepted_for_30_seconds_then_counts_as_reuse()
    {
        _first.Replace("second", Now, null, null);

        Assert.Equal(RefreshTokenState.JustReplaced, _first.StateAt(Now.AddSeconds(29)));
        Assert.Equal(RefreshTokenState.Reused, _first.StateAt(Now.AddSeconds(30)));
    }

    [Fact]
    public void Second_tab_does_not_restart_the_grace_period()
    {
        _first.Replace("second", Now, null, null);
        _first.Replace("third", Now.AddSeconds(20), null, null);

        Assert.Equal(RefreshTokenState.Reused, _first.StateAt(Now.AddSeconds(30)));
        Assert.Equal("second", _first.ReplacedByTokenHash);
    }

    [Fact]
    public void Long_browser_names_are_cut() =>
        Assert.Equal(256, RefreshToken.StartSession(1, "x", Now, null, new string('a', 999)).UserAgent!.Length);
}
