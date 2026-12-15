using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Settings;

/// <summary>One row. While it is missing, the defaults apply.</summary>
public sealed class SecuritySettings() : AuditableEntity<int>(SingleId), IAudited
{
    public const int SingleId = 1;

    public bool RequireTwoFactorForAdmins { get; private set; }

    public void RequireTwoFactor(bool isRequired) => RequireTwoFactorForAdmins = isRequired;
}
