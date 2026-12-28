using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Storefront.Newsletter;
using DarKhadija.Infrastructure.Auth;
using DarKhadija.Infrastructure.BackInStock;
using DarKhadija.Infrastructure.Caching;
using DarKhadija.Infrastructure.Catalog;
using DarKhadija.Infrastructure.Contact;
using DarKhadija.Infrastructure.Content;
using DarKhadija.Infrastructure.Customers;
using DarKhadija.Infrastructure.Email;
using DarKhadija.Infrastructure.Health;
using DarKhadija.Infrastructure.Orders;
using DarKhadija.Infrastructure.Outbox;
using DarKhadija.Infrastructure.Problems;
using DarKhadija.Infrastructure.Promotions;
using DarKhadija.Infrastructure.Persistence;
using DarKhadija.Infrastructure.Persistence.Interceptors;
using DarKhadija.Infrastructure.Persistence.Seeding;
using DarKhadija.Infrastructure.Revalidation;
using DarKhadija.Infrastructure.Reviews;
using DarKhadija.Infrastructure.Search;
using DarKhadija.Infrastructure.Settings;
using DarKhadija.Infrastructure.Storage;
using DarKhadija.Infrastructure.WhatsApp;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Hybrid;
using Microsoft.Extensions.Caching.StackExchangeRedis;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure;

public static partial class DependencyInjection
{
    private static readonly TimeSpan HealthTimeout = TimeSpan.FromSeconds(5);

    public static IServiceCollection AddInfrastructure(this IServiceCollection services)
    {
        services.AddSingleton<IClock, SystemClock>();
        services.AddSingleton<IExceptionTranslator, ExceptionTranslator>();
        AddDatabase(services);
        AddCache(services);
        AddAuth(services);
        AddCustomers(services);
        AddWhatsApp(services);
        AddSettings(services);
        AddStorage(services);
        services.AddScoped<ISearchService, SqlSearchService>();
        services.AddScoped<INewsletterSubscriptions, Newsletter.NewsletterSubscriptions>();
        services.AddSingleton<INewsletterRateLimit, Newsletter.NewsletterRateLimit>();
        services.AddSingleton<Shopping.RedisCartStore>();
        services.AddScoped<IRegistrationLock, RegistrationLock>();
        services.AddScoped<Shopping.SqlCartStore>();
        services.AddScoped<IGuestLists, Shopping.GuestLists>();
        services.AddScoped<ICustomerLists, Shopping.CustomerLists>();
        services.AddScoped<ICartStore, Shopping.ShopperCartStore>();
        services.AddSingleton<Shopping.RedisFavoritesStore>();
        services.AddScoped<Shopping.SqlFavoritesStore>();
        services.AddScoped<IFavoritesStore, Shopping.ShopperFavoritesStore>();
        services.AddSingleton<INewGuestLimit, Shopping.NewGuestLimit>();
        services.AddSingleton<ICouponTryLimits, CouponTryLimits>();
        services.AddSingleton<Shopping.WindowCounters>();
        AddReviews(services);
        AddOutbox(services);
        AddBackInStock(services);
        AddContact(services);
        AddProblems(services);

        services.AddHealthChecks()
            .AddCheck<DatabaseHealthCheck>("database", timeout: HealthTimeout)
            .AddCheck<CacheHealthCheck>("cache", timeout: HealthTimeout);

        return services;
    }

    /// <summary>Applies migrations and development data on start. Never call this in production.</summary>
    public static IServiceCollection AddDatabaseInitializer(this IServiceCollection services) => services
        .AddScoped<IDataSeeder, OwnerSeeder>()
        .AddScoped<IDataSeeder, SearchTermsSeeder>()
        .AddHostedService<DatabaseInitializer>();

    /// <summary>
    /// Stops a start with settings that are missing or make no sense, instead of failing at the first sign-in or message.
    /// </summary>
    public static void CheckSettings(this IServiceProvider services)
    {
        services.GetRequiredService<AuthKeys>();
        services.GetRequiredService<OtpSettings>();
        services.GetRequiredService<IOtpSender>();
        services.GetRequiredService<INotificationSender>();
        services.GetRequiredService<ReviewSettings>();
        services.GetRequiredService<ContactSettings>();
        services.GetRequiredService<TurnstileSettings>();
        services.GetRequiredService<EmailSettings>();
        services.GetRequiredService<ProblemSettings>();
        if (services.GetRequiredService<WhatsAppSettings>().Mode is WhatsAppMode.Mailbox)
        {
            LogMailbox(services.GetRequiredService<ILoggerFactory>().CreateLogger(typeof(WhatsAppSettings).FullName!));
        }
    }

    /// <summary>Where uploaded images are on this machine. Null when they are kept in R2.</summary>
    public static string? LocalUploadsFolder(this IServiceProvider services)
    {
        var options = services.GetRequiredService<StorageOptions>();
        return options.IsLocal ? Directory.CreateDirectory(options.LocalFolder).FullName : null;
    }

    /// <summary>SQL Server with this project's interceptors. Shared with the tests' own context.</summary>
    public static void UseAppDatabase(this DbContextOptionsBuilder options, IServiceProvider services) => options
        .UseSqlServer(
            GetConnectionString(services, "Database"),
            sql => sql
                .EnableRetryOnFailure(maxRetryCount: 3, TimeSpan.FromSeconds(2), errorNumbersToAdd: null)
                // A product with its variants, pictures and tags: one query each, not every combination of them.
                .UseQuerySplittingBehavior(QuerySplittingBehavior.SplitQuery))
        .AddInterceptors(
            services.GetRequiredService<SoftDeleteInterceptor>(),
            services.GetRequiredService<AuditableInterceptor>(),
            services.GetRequiredService<AuditLogInterceptor>());

    private static void AddDatabase(IServiceCollection services)
    {
        services.AddSingleton<SoftDeleteInterceptor>();
        services.AddSingleton<AuditableInterceptor>();
        services.AddScoped<AuditLogInterceptor>(); // Knows who is signed in.
        services.AddDbContext<AppDbContext>((provider, options) => options.UseAppDatabase(provider));
        services.AddScoped<IAppDbContext>(provider => provider.GetRequiredService<AppDbContext>());
    }

    private static void AddAuth(IServiceCollection services)
    {
        services.AddSingleton<AuthKeys>();
        services.AddSingleton<IPasswordHasher, AdminPasswordHasher>();
        services.AddSingleton<ITokenService, JwtTokenService>();
        services.AddSingleton<IConfigureOptions<JwtBearerOptions>, AccessTokenValidation>();
        services.AddSingleton<IQrCodes, QrCodes>();
        services.AddSingleton<ITotpService, TotpService>();
        services.AddSingleton<IChallengeStore, ChallengeStore>();
        services.AddScoped<IAdminLocks, AdminLocks>();
        services.AddScoped<IVariantLock, VariantLock>();
        services.AddScoped<IOrderLocks, OrderLocks>();
        services.AddScoped<ICouponLocks, CouponLocks>();
        services.AddScoped<ISecurityJournal, SecurityJournal>();
        services.TryAddSingleton<ICurrentAdmin, NoCurrentAdmin>(); // The API adds the one that reads the request.
        services.AddHostedService<AuditCleanupService>();
    }

    private static void AddCustomers(IServiceCollection services)
    {
        services.AddSingleton<OtpSettings>();
        services.AddSingleton<CustomerKeys>();
        services.AddSingleton<IOtpStore, OtpStore>();
        services.AddSingleton<IOtpLimits, OtpLimits>();
        services.AddSingleton<IRegistrationStore, RegistrationStore>();
        services.AddScoped<ICustomerLocks, CustomerLocks>();
    }

    /// <summary>
    /// Codes and messages through Meta, or to the shop's test mailbox (016). A developer's messages go to the test mailbox in
    /// Docker, and codes to the console, where they are at hand.
    /// </summary>
    private static void AddWhatsApp(IServiceCollection services)
    {
        services.AddSingleton<WhatsAppSettings>();
        services.AddSingleton(provider => provider.GetRequiredService<WhatsAppSettings>().Storefront);
        WhatsAppClient.AddHttpClients(services);
        services.AddSingleton<WhatsAppClient>();
        services.AddSingleton<IWhatsAppWebhook, WhatsAppWebhook>();
        services.AddSingleton<INotificationSender>(provider => IsMailbox(provider)
            ? ActivatorUtilities.CreateInstance<MailboxSender>(provider)
            : ActivatorUtilities.CreateInstance<MetaNotificationSender>(provider));
        services.AddSingleton<IOtpSender>(provider => (IsMailbox(provider), provider.GetService<IHostEnvironment>()?.IsDevelopment()) switch
        {
            (true, true) => new ConsoleOtpSender(),
            (true, _) => ActivatorUtilities.CreateInstance<MailboxSender>(provider),
            _ => ActivatorUtilities.CreateInstance<WhatsAppSender>(provider),
        });

        static bool IsMailbox(IServiceProvider provider) =>
            provider.GetRequiredService<WhatsAppSettings>().Mode is WhatsAppMode.Mailbox;
    }

    private static void AddContact(IServiceCollection services)
    {
        services.AddSingleton<ContactSettings>();
        services.AddSingleton<IContactLimits, ContactLimits>();
        services.AddSingleton<TurnstileSettings>();
        TurnstileVerifier.AddHttpClient(services);
        services.AddSingleton<IHumanVerifier>(provider => provider.GetRequiredService<TurnstileSettings>().SecretKey is null
            ? new LocalHumanVerifier()
            : ActivatorUtilities.CreateInstance<TurnstileVerifier>(provider));
    }

    /// <summary>The log is made with it, so nothing here may ask for a logger.</summary>
    private static void AddProblems(IServiceCollection services)
    {
        services.AddSingleton<ProblemSettings>();
        services.AddSingleton<IProblemReports>(provider => provider.GetRequiredService<ProblemSettings>().Dsn is null
            ? new NoProblemReports()
            : ActivatorUtilities.CreateInstance<SentryProblemReports>(provider));
    }

    private static void AddReviews(IServiceCollection services)
    {
        services.AddSingleton<ReviewSettings>();
        services.AddSingleton<IReviewLimits, ReviewLimits>();
        services.AddScoped<IRatingLocks, RatingLocks>();
        services.AddScoped<IGuestNumbers, GuestNumbers>();
    }

    private static void AddOutbox(IServiceCollection services)
    {
        services.AddScoped<IOutbox, Outbox.Outbox>();
        services.AddHostedService<OutboxProcessor>();
        services.AddSingleton<EmailSettings>();
        services.AddSingleton(provider => provider.GetRequiredService<EmailSettings>().Dashboard);
        services.AddSingleton<IEmailSender, SmtpEmailSender>();
    }

    private static void AddBackInStock(IServiceCollection services)
    {
        services.AddSingleton<IProvenPhones, ProvenPhones>();
        services.AddScoped<IAlertLocks, AlertLocks>();
        services.AddHostedService<BackInStockWatcher>();
    }

    private static void AddSettings(IServiceCollection services)
    {
        services.AddScoped<ISettingsLock, SettingsLock>();
        services.AddScoped<IShopConnections, ShopConnections>();
        services.AddScoped<IShopTables, ShopTables>();
        services.AddSingleton<IHtmlSanitizer, HtmlSanitizerAdapter>();
        services.AddSingleton<StorefrontRevalidator>();
        services.AddSingleton<IStorefrontRevalidator>(provider => provider.GetRequiredService<StorefrontRevalidator>());
        services.AddHostedService(provider => provider.GetRequiredService<StorefrontRevalidator>());
        services.AddHttpClient(StorefrontRevalidator.HttpClientName).AddStandardResilienceHandler();
    }

    private static void AddStorage(IServiceCollection services)
    {
        services.AddSingleton<StorageOptions>();
        services.AddSingleton<IImageProcessor, ImageProcessor>();
        services.AddSingleton<ImageCleanupService>();
        services.AddSingleton<IImageCleanup>(provider => provider.GetRequiredService<ImageCleanupService>());
        services.AddHostedService(provider => provider.GetRequiredService<ImageCleanupService>());
        services.AddSingleton<IFileStorage>(provider =>
        {
            var options = provider.GetRequiredService<StorageOptions>();
            return options.IsLocal ? new LocalFileStorage(options) : new R2FileStorage(options);
        });
    }

    private static void AddCache(IServiceCollection services)
    {
        services.AddSingleton<IConnectionMultiplexer>(provider =>
        {
            var options = ConfigurationOptions.Parse(GetConnectionString(provider, "Redis"));
            options.AbortOnConnectFail = false; // The API starts without Redis and reconnects later.

            // Otherwise each command waits 5 seconds while Redis is down, and signing in waits with it.
            options.BacklogPolicy = BacklogPolicy.FailFast;

            // Its exceptions are logged, and a key can name a guest, whose id opens her bag.
            options.IncludeDetailInExceptions = false;
            return ConnectionMultiplexer.Connect(options);
        });

        services.AddStackExchangeRedisCache(_ => { });
        services.AddSingleton<IConfigureOptions<RedisCacheOptions>>(provider =>
            new ConfigureOptions<RedisCacheOptions>(options =>
            {
                options.InstanceName = "dk:";
                options.ConnectionMultiplexerFactory =
                    () => Task.FromResult(provider.GetRequiredService<IConnectionMultiplexer>());
            }));

        services.AddHybridCache(options => options.DefaultEntryOptions = new HybridCacheEntryOptions
        {
            Expiration = TimeSpan.FromMinutes(10),
            // Other API instances notice an invalidated tag only when their own copy expires.
            LocalCacheExpiration = TimeSpan.FromMinutes(1),
        });
        services.AddSingleton<ICacheService, HybridCacheService>();
    }

    private static string GetConnectionString(IServiceProvider services, string name) =>
        services.GetRequiredService<IConfiguration>().GetConnectionString(name) is { Length: > 0 } value
            ? value
            : throw new InvalidOperationException(
                $"ConnectionStrings:{name} is not set. See specs/001-foundation/quickstart.md, One-time setup.");

    [LoggerMessage(LogLevel.Warning,
        "WhatsApp:Mode is Mailbox: every code and message goes to the shop's test mailbox and none to a customer")]
    private static partial void LogMailbox(ILogger logger);
}
