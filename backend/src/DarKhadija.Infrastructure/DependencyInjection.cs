using DarKhadija.Application.Abstractions;
using DarKhadija.Infrastructure.Caching;
using DarKhadija.Infrastructure.Health;
using DarKhadija.Infrastructure.Persistence;
using DarKhadija.Infrastructure.Persistence.Interceptors;
using DarKhadija.Infrastructure.Persistence.Seeding;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Hybrid;
using Microsoft.Extensions.Caching.StackExchangeRedis;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure;

public static class DependencyInjection
{
    private static readonly TimeSpan HealthTimeout = TimeSpan.FromSeconds(5);

    public static IServiceCollection AddInfrastructure(this IServiceCollection services)
    {
        services.AddSingleton<IClock, SystemClock>();
        services.AddSingleton<IExceptionTranslator, ExceptionTranslator>();
        AddDatabase(services);
        AddCache(services);

        services.AddHealthChecks()
            .AddCheck<DatabaseHealthCheck>("database", timeout: HealthTimeout)
            .AddCheck<CacheHealthCheck>("cache", timeout: HealthTimeout);

        return services;
    }

    /// <summary>Applies migrations and development data on start. Never call this in production.</summary>
    public static IServiceCollection AddDatabaseInitializer(this IServiceCollection services) =>
        services.AddHostedService<DatabaseInitializer>();

    /// <summary>SQL Server with this project's interceptors. Shared with the tests' own context.</summary>
    public static void UseAppDatabase(this DbContextOptionsBuilder options, IServiceProvider services) => options
        .UseSqlServer(
            GetConnectionString(services, "Database"),
            sql => sql.EnableRetryOnFailure(maxRetryCount: 3, TimeSpan.FromSeconds(2), errorNumbersToAdd: null))
        .AddInterceptors(
            services.GetRequiredService<SoftDeleteInterceptor>(),
            services.GetRequiredService<AuditableInterceptor>());

    private static void AddDatabase(IServiceCollection services)
    {
        services.AddSingleton<SoftDeleteInterceptor>();
        services.AddSingleton<AuditableInterceptor>();
        services.AddDbContext<AppDbContext>((provider, options) => options.UseAppDatabase(provider));
        services.AddScoped<IAppDbContext>(provider => provider.GetRequiredService<AppDbContext>());
    }

    private static void AddCache(IServiceCollection services)
    {
        services.AddSingleton<IConnectionMultiplexer>(provider =>
        {
            var options = ConfigurationOptions.Parse(GetConnectionString(provider, "Redis"));
            options.AbortOnConnectFail = false; // The API starts without Redis and reconnects later.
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
}
