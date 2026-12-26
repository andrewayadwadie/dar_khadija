using System.Collections.Frozen;
using DarKhadija.Domain.Admins;

namespace DarKhadija.Application.Abstractions.Auth;

/// <summary>What each role may do, exactly as in the matrix of specs/002-admin-auth-rbac/spec.md.</summary>
public static class Permissions
{
    public const string ClaimType = "permission";

    public const string OverviewRead = "overview.read";

    /// <summary>Everything on the overview, not only the orders figures.</summary>
    public const string OverviewFull = "overview.full";

    public const string CatalogRead = "catalog.read";
    public const string CatalogWrite = "catalog.write";
    public const string OrdersRead = "orders.read";
    public const string OrdersWrite = "orders.write";
    public const string CouponsRead = "coupons.read";
    public const string CouponsWrite = "coupons.write";
    public const string ReviewsRead = "reviews.read";
    public const string ReviewsWrite = "reviews.write";
    public const string CustomersRead = "customers.read";
    public const string CustomersWrite = "customers.write";

    /// <summary>Everything about a customer, not only who she is and her orders (015).</summary>
    public const string CustomersFull = "customers.full";

    /// <summary>The file with all customers: personal data that leaves the dashboard.</summary>
    public const string CustomersExport = "customers.export";

    public const string MessagesRead = "messages.read";
    public const string MessagesWrite = "messages.write";

    /// <summary>Settings, home sections and shipping.</summary>
    public const string SettingsRead = "settings.read";
    public const string SettingsWrite = "settings.write";

    /// <summary>Admins, and the rule that everyone needs two-factor sign-in.</summary>
    public const string AdminsManage = "admins.manage";

    public const string AuditRead = "audit.read";

    public const string ReportsRead = "reports.read";

    private static readonly string[] OrdersStaff =
    [
        OverviewRead, CatalogRead, OrdersRead, OrdersWrite, CustomersRead, MessagesRead, MessagesWrite,
    ];

    private static readonly string[] Manager =
    [
        .. OrdersStaff, OverviewFull, CatalogWrite, CouponsRead, CouponsWrite, ReviewsRead, ReviewsWrite,
        CustomersWrite, CustomersFull, SettingsRead, ReportsRead,
    ];

    private static readonly FrozenDictionary<AdminRole, IReadOnlyList<string>> ByRole =
        new Dictionary<AdminRole, IReadOnlyList<string>>
        {
            [AdminRole.OrdersStaff] = OrdersStaff,
            [AdminRole.Manager] = Manager,
            [AdminRole.Owner] = [.. Manager, CustomersExport, SettingsWrite, AdminsManage, AuditRead],
        }.ToFrozenDictionary();

    public static IReadOnlyList<string> Of(AdminRole role) => ByRole[role];
}
