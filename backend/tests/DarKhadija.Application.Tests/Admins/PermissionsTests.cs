using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;

namespace DarKhadija.Application.Tests.Admins;

/// <summary>Every cell of the permission matrix in specs/002-admin-auth-rbac/spec.md.</summary>
public sealed class PermissionsTests
{
    public static TheoryData<string, bool, bool> Matrix => new()
    {
        // Permission, Manager, OrdersStaff. The Owner has them all.
        { Permissions.OverviewRead, true, true },
        { Permissions.OverviewFull, true, false },
        { Permissions.ReportsRead, true, false },
        { Permissions.CatalogRead, true, true },
        { Permissions.CatalogWrite, true, false },
        { Permissions.OrdersRead, true, true },
        { Permissions.OrdersWrite, true, true },
        { Permissions.CouponsRead, true, false },
        { Permissions.CouponsWrite, true, false },
        { Permissions.ReviewsRead, true, false },
        { Permissions.ReviewsWrite, true, false },
        { Permissions.CustomersRead, true, true },
        { Permissions.CustomersFull, true, false },
        { Permissions.CustomersWrite, true, false },
        { Permissions.CustomersExport, false, false },
        { Permissions.MessagesRead, true, true },
        { Permissions.MessagesWrite, true, true },
        { Permissions.SettingsRead, true, false },
        { Permissions.SettingsWrite, false, false },
        { Permissions.AdminsManage, false, false },
        { Permissions.AuditRead, false, false },
    };

    [Theory]
    [MemberData(nameof(Matrix))]
    public void Roles_follow_the_matrix(string permission, bool manager, bool ordersStaff)
    {
        Assert.Contains(permission, Permissions.Of(AdminRole.Owner));
        Assert.Equal(manager, Permissions.Of(AdminRole.Manager).Contains(permission));
        Assert.Equal(ordersStaff, Permissions.Of(AdminRole.OrdersStaff).Contains(permission));
    }

    [Fact]
    public void No_permission_is_missing_from_the_matrix()
    {
        var all = typeof(Permissions).GetFields()
            .Where(field => field.IsLiteral && field.Name != nameof(Permissions.ClaimType))
            .Select(field => (string)field.GetRawConstantValue()!).Order();

        Assert.Equal(all, Matrix.Select(row => row.Data.Item1).Order());
        Assert.Equal(all, Permissions.Of(AdminRole.Owner).Order());
    }
}
