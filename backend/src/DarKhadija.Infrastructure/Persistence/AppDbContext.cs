using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Catalog.Lookups;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Newsletter;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Persistence.Conventions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Persistence;

public class AppDbContext : DbContext, IAppDbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    protected AppDbContext(DbContextOptions options) : base(options)
    {
    }

    public DbSet<AdminUser> AdminUsers => Set<AdminUser>();

    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    public DbSet<SecuritySettings> SecuritySettings => Set<SecuritySettings>();

    public DbSet<SiteSettings> SiteSettings => Set<SiteSettings>();

    public DbSet<StorePhone> StorePhones => Set<StorePhone>();

    public DbSet<SocialLink> SocialLinks => Set<SocialLink>();

    public DbSet<ContentPage> ContentPages => Set<ContentPage>();

    public DbSet<Governorate> Governorates => Set<Governorate>();

    public DbSet<HomeSection> HomeSections => Set<HomeSection>();

    public DbSet<NewsletterSubscriber> NewsletterSubscribers => Set<NewsletterSubscriber>();

    public DbSet<SlugRedirect> SlugRedirects => Set<SlugRedirect>();

    public DbSet<ProductType> ProductTypes => Set<ProductType>();

    public DbSet<AgeGroup> AgeGroups => Set<AgeGroup>();

    public DbSet<Color> Colors => Set<Color>();

    public DbSet<Size> Sizes => Set<Size>();

    public DbSet<Tag> Tags => Set<Tag>();

    public DbSet<Material> Materials => Set<Material>();

    public DbSet<Occasion> Occasions => Set<Occasion>();

    public DbSet<Season> Seasons => Set<Season>();

    public DbSet<Fit> Fits => Set<Fit>();

    public DbSet<Category> Categories => Set<Category>();

    public DbSet<Product> Products => Set<Product>();

    public DbSet<ProductVariant> ProductVariants => Set<ProductVariant>();

    public DbSet<ProductImage> ProductImages => Set<ProductImage>();

    public DbSet<ProductSearchTerm> ProductSearchTerms => Set<ProductSearchTerm>();

    public DbSet<SearchLog> SearchLogs => Set<SearchLog>();

    public DbSet<PopularSearch> PopularSearches => Set<PopularSearch>();

    public DbSet<SynonymGroup> SynonymGroups => Set<SynonymGroup>();

    public DbSet<StockMovement> StockMovements => Set<StockMovement>();

    public DbSet<SizeGuide> SizeGuides => Set<SizeGuide>();

    public DbSet<Customer> Customers => Set<Customer>();

    public DbSet<CustomerRefreshToken> CustomerRefreshTokens => Set<CustomerRefreshToken>();

    public DbSet<CustomerAddress> CustomerAddresses => Set<CustomerAddress>();

    public DbSet<Order> Orders => Set<Order>();

    public DbSet<OrderItem> OrderItems => Set<OrderItem>();

    public DbSet<OrderHistoryEntry> OrderHistory => Set<OrderHistoryEntry>();

    public DbSet<Coupon> Coupons => Set<Coupon>();

    public DbSet<CouponCode> CouponCodes => Set<CouponCode>();

    public DbSet<CouponCustomer> CouponCustomers => Set<CouponCustomer>();

    public DbSet<Review> Reviews => Set<Review>();

    public DbSet<ProductRating> ProductRatings => Set<ProductRating>();

    public DbSet<ContactMessage> ContactMessages => Set<ContactMessage>();

    public DbSet<ContactMessageEmail> ContactMessageEmails => Set<ContactMessageEmail>();

    public DbSet<OrderNotification> OrderNotifications => Set<OrderNotification>();

    public DbSet<BackInStockAlert> BackInStockAlerts => Set<BackInStockAlert>();

    public async Task<Result<T>> ExecuteInTransactionAsync<T>(
        Func<CancellationToken, Task<Result<T>>> operation, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(operation);

        if (Database.CurrentTransaction is not null)
        {
            return await operation(cancellationToken);
        }

        return await Database.CreateExecutionStrategy().ExecuteAsync(async token =>
        {
            // A retry must not see what the failed attempt left behind.
            ChangeTracker.Clear();
            await using var transaction = await Database.BeginTransactionAsync(token);

            var result = await operation(token);
            if (result.IsSuccess)
            {
                await transaction.CommitAsync(token);
            }
            else
            {
                await transaction.RollbackAsync(token);
                ChangeTracker.Clear();
            }

            return result;
        }, cancellationToken);
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        configurationBuilder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
        configurationBuilder.Properties<Money>().HaveConversion<MoneyConverter>().HavePrecision(18, 2);
        configurationBuilder.Properties<PhoneNumber>().HaveConversion<PhoneNumberConverter>()
            .HaveMaxLength(16).AreUnicode(false);
        configurationBuilder.Properties<Slug>().HaveConversion<SlugConverter>()
            .HaveMaxLength(Slug.MaxLength).AreUnicode(false);
        configurationBuilder.Properties<EmailAddress>().HaveConversion<EmailAddressConverter>()
            .HaveMaxLength(EmailAddress.MaxLength).AreUnicode(false);
        configurationBuilder.Properties<WebAddress>().HaveConversion<WebAddressConverter>()
            .HaveMaxLength(WebAddress.MaxLength);
        configurationBuilder.Properties<SiteLink>().HaveConversion<SiteLinkConverter>()
            .HaveMaxLength(WebAddress.MaxLength);
        configurationBuilder.ComplexProperties<LocalizedText>();
        configurationBuilder.Conventions.Add(_ => new DomainModelConvention());
    }
}
