using DarKhadija.Domain.Admins;

namespace DarKhadija.Domain.Tests.Admins;

public class AdminUserTests
{
    private static readonly DateTime Now = new(2026, 12, 16, 9, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void Email_is_normalised() => Assert.Equal("owner@dar.test", NewAdmin("  Owner@Dar.TEST ").Email);

    [Fact]
    public void Fifth_failure_within_the_window_locks_for_15_minutes()
    {
        var admin = NewAdmin();

        Assert.All(Enumerable.Range(0, 4), minute => Assert.False(admin.RecordFailure(Now.AddMinutes(minute))));
        Assert.True(admin.RecordFailure(Now.AddMinutes(14)));

        Assert.True(admin.IsLocked(Now.AddMinutes(28)));
        Assert.False(admin.IsLocked(Now.AddMinutes(29)));
    }

    [Fact]
    public void Failures_older_than_the_window_do_not_count()
    {
        var admin = NewAdmin();
        Fail(admin, 4, Now);

        Assert.False(admin.RecordFailure(Now.AddMinutes(15)));
        Assert.Equal(1, admin.FailedAttempts);
    }

    [Fact]
    public void Failures_during_a_lockout_do_not_extend_it()
    {
        var admin = NewAdmin();
        Fail(admin, 5, Now);

        Fail(admin, 10, Now.AddMinutes(14));

        Assert.False(admin.IsLocked(Now.AddMinutes(15)));
    }

    [Fact]
    public void Only_a_completed_sign_in_or_a_reset_clears_the_count()
    {
        var admin = NewAdmin();
        Fail(admin, 3, Now);
        admin.CompleteSignIn(Now);
        Assert.Equal(0, admin.FailedAttempts);
        Assert.Equal(Now, admin.LastLoginAt);

        Fail(admin, 5, Now);
        admin.ResetPassword("new hash", Now);
        Assert.False(admin.IsLocked(Now));
        Assert.True(admin.MustChangePassword);
    }

    [Fact]
    public void Choosing_her_own_password_ends_the_forced_change()
    {
        var admin = NewAdmin();
        admin.ResetPassword("temporary", Now);

        admin.ChangePassword("own", Now.AddDays(1));

        Assert.False(admin.MustChangePassword);
        Assert.Equal("own", admin.PasswordHash);
        Assert.Equal(Now.AddDays(1), admin.PasswordChangedAt);
    }

    [Theory]
    [InlineData("short", "PASSWORD_TOO_SHORT")]
    [InlineData("ninechars", "PASSWORD_TOO_SHORT")]
    [InlineData("1234567890", "PASSWORD_TOO_COMMON")]
    [InlineData("QWERTYUIOP", "PASSWORD_TOO_COMMON")]
    [InlineData("a quiet linen dress", null)]
    [InlineData("فستان سهرة طويل", null)]
    public void Password_policy(string password, string? code) => Assert.Equal(code, PasswordPolicy.Check(password)?.Code);

    [Fact]
    public void Very_long_passwords_are_refused() =>
        Assert.Equal("PASSWORD_TOO_LONG", PasswordPolicy.Check(new string('x', 129))?.Code);

    private static AdminUser NewAdmin(string email = "owner@dar.test") =>
        new(email, "Khadija", AdminRole.Owner, "hash", mustChangePassword: false, Now);

    private static void Fail(AdminUser admin, int times, DateTime now)
    {
        for (var i = 0; i < times; i++)
        {
            admin.RecordFailure(now);
        }
    }
}
