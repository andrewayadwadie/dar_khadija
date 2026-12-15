using DarKhadija.Domain.Admins;

namespace DarKhadija.Domain.Tests.Admins;

public class TwoFactorTests
{
    private readonly AdminUser _admin = new("a@dar.test", "A", AdminRole.Manager, "hash", mustChangePassword: false);

    [Fact]
    public void Setup_is_not_active_until_the_first_code()
    {
        Assert.True(_admin.BeginTwoFactorSetup("secret").IsSuccess);
        Assert.False(_admin.TwoFactorEnabled);

        _admin.EnableTwoFactor(100, ["a", "b"]);

        Assert.True(_admin.TwoFactorEnabled);
        Assert.Equal("TWO_FACTOR_ALREADY_ON", _admin.BeginTwoFactorSetup("other").Error.Code);
    }

    [Fact]
    public void Used_code_and_older_codes_are_refused()
    {
        _admin.EnableTwoFactor(100, []);

        Assert.False(_admin.TryUseTwoFactorStep(100));
        Assert.False(_admin.TryUseTwoFactorStep(99));
        Assert.True(_admin.TryUseTwoFactorStep(101));
        Assert.False(_admin.TryUseTwoFactorStep(101));
    }

    [Fact]
    public void Recovery_code_works_once()
    {
        _admin.EnableTwoFactor(100, ["a", "b"]);

        Assert.True(_admin.TryUseRecoveryCode("a"));
        Assert.False(_admin.TryUseRecoveryCode("a"));
        Assert.Equal(["b"], _admin.RecoveryCodeHashes);
    }

    [Fact]
    public void Turning_off_removes_everything()
    {
        _admin.BeginTwoFactorSetup("secret");
        _admin.EnableTwoFactor(100, ["a"]);

        _admin.DisableTwoFactor();

        Assert.False(_admin.TwoFactorEnabled);
        Assert.Null(_admin.TwoFactorSecretProtected);
        Assert.Empty(_admin.RecoveryCodeHashes);
    }
}
