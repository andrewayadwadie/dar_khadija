using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Catalog.Lookups;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.Settings;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Abstractions;

/// <summary>The database as use cases see it. Features add their tables here.</summary>
public interface IAppDbContext
{
    DbSet<AdminUser> AdminUsers { get; }

    DbSet<RefreshToken> RefreshTokens { get; }

    DbSet<AuditLog> AuditLogs { get; }

    DbSet<SecuritySettings> SecuritySettings { get; }

    DbSet<SiteSettings> SiteSettings { get; }

    DbSet<StorePhone> StorePhones { get; }

    DbSet<SocialLink> SocialLinks { get; }

    DbSet<ContentPage> ContentPages { get; }

    DbSet<Governorate> Governorates { get; }

    DbSet<HomeSection> HomeSections { get; }

    DbSet<SlugRedirect> SlugRedirects { get; }

    DbSet<ProductType> ProductTypes { get; }

    DbSet<AgeGroup> AgeGroups { get; }

    DbSet<Color> Colors { get; }

    DbSet<Size> Sizes { get; }

    DbSet<Tag> Tags { get; }

    DbSet<Material> Materials { get; }

    DbSet<Occasion> Occasions { get; }

    DbSet<Season> Seasons { get; }

    DbSet<Fit> Fits { get; }

    DbSet<Category> Categories { get; }

    DbSet<Product> Products { get; }

    DbSet<ProductVariant> ProductVariants { get; }

    DbSet<ProductImage> ProductImages { get; }

    DbSet<ProductSearchTerm> ProductSearchTerms { get; }

    DbSet<SearchLog> SearchLogs { get; }

    DbSet<PopularSearch> PopularSearches { get; }

    DbSet<SynonymGroup> SynonymGroups { get; }

    DbSet<StockMovement> StockMovements { get; }

    DbSet<SizeGuide> SizeGuides { get; }

    DbSet<Customer> Customers { get; }

    DbSet<CustomerRefreshToken> CustomerRefreshTokens { get; }

    DbSet<CustomerAddress> CustomerAddresses { get; }

    DbSet<Order> Orders { get; }

    DbSet<OrderItem> OrderItems { get; }

    DbSet<OrderHistoryEntry> OrderHistory { get; }

    DbSet<Coupon> Coupons { get; }

    DbSet<CouponCode> CouponCodes { get; }

    DbSet<CouponCustomer> CouponCustomers { get; }

    DbSet<Review> Reviews { get; }

    DbSet<ProductRating> ProductRatings { get; }

    DbSet<ContactMessage> ContactMessages { get; }

    DbSet<ContactMessageEmail> ContactMessageEmails { get; }

    DbSet<OrderNotification> OrderNotifications { get; }

    DbSet<BackInStockAlert> BackInStockAlerts { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken);

    /// <summary>Commits when <paramref name="operation"/> succeeds; rolls back on a failed result or an exception.</summary>
    Task<Result<T>> ExecuteInTransactionAsync<T>(
        Func<CancellationToken, Task<Result<T>>> operation, CancellationToken cancellationToken);
}
