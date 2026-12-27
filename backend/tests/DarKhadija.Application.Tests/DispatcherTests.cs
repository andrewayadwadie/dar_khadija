using DarKhadija.Application;
using DarKhadija.Application.Abstractions;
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
using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Application.Tests;

public sealed class DispatcherTests : IDisposable
{
    private readonly FakeDbContext _db = new();
    private readonly RecordingLoggerProvider _logs = new();
    private readonly Calls _calls = new();
    private readonly ServiceProvider _provider;
    private readonly IServiceScope _scope;
    private readonly IDispatcher _dispatcher;

    public DispatcherTests()
    {
        // Not validated on build: the real handlers need ports that only Infrastructure provides.
        _provider = new ServiceCollection()
            .AddLogging(logging => logging.AddProvider(_logs))
            .AddSingleton<IAppDbContext>(_db)
            .AddSingleton<IExceptionTranslator>(new FakeTranslator())
            .AddSingleton<ICacheService, UnusedCache>()
            .AddSingleton<IStorefrontRevalidator, UnusedStorefront>()
            .AddSingleton(_calls)
            .AddApplication(typeof(DispatcherTests).Assembly)
            .BuildServiceProvider(new ServiceProviderOptions { ValidateScopes = true });
        _scope = _provider.CreateScope();
        _dispatcher = _scope.ServiceProvider.GetRequiredService<IDispatcher>();
    }

    public void Dispose()
    {
        _scope.Dispose();
        _provider.Dispose();
        _logs.Dispose();
    }

    [Fact]
    public async Task Command_reaches_its_handler_inside_a_transaction()
    {
        var result = await _dispatcher.SendAsync(new Rename("Nour"), TestContext.Current.CancellationToken);

        Assert.Equal("Nour", result.Value);
        Assert.Equal(["begin", "commit"], _db.Events);
    }

    [Fact]
    public async Task A_command_that_asks_for_none_runs_without_a_transaction_and_known_exceptions_are_still_translated()
    {
        Assert.Equal("Nour", (await _dispatcher.SendAsync(new Note("Nour"), TestContext.Current.CancellationToken)).Value);
        Assert.Equal("CONCURRENCY_CONFLICT", (await _dispatcher.SendAsync(new Note("conflict"), TestContext.Current.CancellationToken)).Error.Code);

        Assert.Empty(_db.Events);
    }

    [Fact]
    public async Task Query_reaches_its_handler_without_a_transaction()
    {
        var result = await _dispatcher.QueryAsync(new GetLength("four"), TestContext.Current.CancellationToken);

        Assert.Equal(4, result.Value);
        Assert.Empty(_db.Events);
    }

    [Fact]
    public async Task Invalid_command_returns_field_errors_and_never_runs()
    {
        var result = await _dispatcher.SendAsync(new Rename(""), TestContext.Current.CancellationToken);

        Assert.Equal("VALIDATION_FAILED", result.Error.Code);
        Assert.Equal(ErrorType.Validation, result.Error.Type);
        Assert.Equal(["name"], result.Error.Fields!.Keys);
        Assert.Equal(0, _calls.Count);
        Assert.Empty(_db.Events);
    }

    [Fact]
    public async Task Invalid_query_never_runs()
    {
        var result = await _dispatcher.QueryAsync(new GetLength(""), TestContext.Current.CancellationToken);

        Assert.Equal("VALIDATION_FAILED", result.Error.Code);
        Assert.Equal(0, _calls.Count);
    }

    [Fact]
    public async Task Failed_command_rolls_back_and_is_logged_by_code()
    {
        var result = await _dispatcher.SendAsync(new Rename("taken"), TestContext.Current.CancellationToken);

        Assert.Equal("NAME_TAKEN", result.Error.Code);
        Assert.Equal(["begin", "rollback"], _db.Events);
        Assert.Contains(_logs.Messages, message => message.Contains("Rename") && message.Contains("NAME_TAKEN"));
    }

    [Fact]
    public async Task Known_exception_becomes_a_failed_result()
    {
        var result = await _dispatcher.SendAsync(new Rename("conflict"), TestContext.Current.CancellationToken);

        Assert.Equal("CONCURRENCY_CONFLICT", result.Error.Code);
        Assert.Equal(["begin", "rollback"], _db.Events);
    }

    [Fact]
    public async Task Unknown_exception_is_not_swallowed()
    {
        await Assert.ThrowsAsync<InvalidOperationException>(
            () => _dispatcher.SendAsync(new Rename("crash"), TestContext.Current.CancellationToken));
        Assert.Equal(["begin", "rollback"], _db.Events);
    }

    [Fact]
    public async Task Request_values_are_never_logged()
    {
        await _dispatcher.SendAsync(new Rename("01012345678"), TestContext.Current.CancellationToken);

        Assert.NotEmpty(_logs.Messages);
        Assert.DoesNotContain(_logs.Messages, message => message.Contains("01012345678"));
    }

    [Fact]
    public void Every_command_and_query_has_a_handler()
    {
        var services = new ServiceCollection().AddApplication();

        var missing = typeof(IDispatcher).Assembly.GetTypes()
            .SelectMany(type => type.GetInterfaces()
                .Where(face => face.IsGenericType)
                .Select(face => (Request: type, Kind: face.GetGenericTypeDefinition(), Response: face.GetGenericArguments()[0])))
            .Select(found => found.Kind == typeof(ICommand<>)
                ? typeof(ICommandHandler<,>).MakeGenericType(found.Request, found.Response)
                : found.Kind == typeof(IQuery<>)
                    ? typeof(IQueryHandler<,>).MakeGenericType(found.Request, found.Response)
                    : null)
            .Where(handler => handler is not null && services.All(service => service.ServiceType != handler));

        Assert.Empty(missing);
    }

    public sealed class Calls
    {
        public int Count { get; set; }
    }

    public sealed record Rename(string Name) : ICommand<string>;

    public sealed class RenameValidator : AbstractValidator<Rename>
    {
        public RenameValidator() => RuleFor(command => command.Name).NotEmpty();
    }

    public sealed class RenameHandler(Calls calls) : ICommandHandler<Rename, string>
    {
        public Task<Result<string>> HandleAsync(Rename command, CancellationToken cancellationToken)
        {
            calls.Count++;
            return command.Name switch
            {
                "taken" => Task.FromResult<Result<string>>(new Error("NAME_TAKEN", "Taken.", ErrorType.Conflict)),
                "conflict" => throw new TimeoutException(),
                "crash" => throw new InvalidOperationException(),
                _ => Task.FromResult<Result<string>>(command.Name),
            };
        }
    }

    public sealed record Note(string Text) : ICommand<string>, IWithoutTransaction;

    public sealed class NoteHandler : ICommandHandler<Note, string>
    {
        public Task<Result<string>> HandleAsync(Note command, CancellationToken cancellationToken) =>
            command.Text == "conflict" ? throw new TimeoutException() : Task.FromResult<Result<string>>(command.Text);
    }

    public sealed record GetLength(string Text) : IQuery<int>;

    public sealed class GetLengthValidator : AbstractValidator<GetLength>
    {
        public GetLengthValidator() => RuleFor(query => query.Text).NotEmpty();
    }

    public sealed class GetLengthHandler(Calls calls) : IQueryHandler<GetLength, int>
    {
        public Task<Result<int>> HandleAsync(GetLength query, CancellationToken cancellationToken)
        {
            calls.Count++;
            return Task.FromResult<Result<int>>(query.Text.Length);
        }
    }

    private sealed class FakeTranslator : IExceptionTranslator
    {
        public Error? Translate(Exception exception) => exception is TimeoutException
            ? new Error("CONCURRENCY_CONFLICT", "Changed by someone else.", ErrorType.Conflict)
            : null;
    }

    /// <summary>No command here changes anything public. PublicChangesTests covers those that do.</summary>
    private sealed class UnusedCache : ICacheService
    {
        public Task<T> GetOrCreateAsync<T>(
            string key, Func<CancellationToken, Task<T>> factory, IReadOnlyCollection<string> tags, TimeSpan? expiration,
            CancellationToken cancellationToken) => throw new NotSupportedException();

        public Task InvalidateTagsAsync(IReadOnlyCollection<string> tags, CancellationToken cancellationToken) =>
            throw new NotSupportedException();
    }

    private sealed class UnusedStorefront : IStorefrontRevalidator
    {
        public void Queue(IReadOnlyCollection<string> tags) => throw new NotSupportedException();
    }

    private sealed class FakeDbContext : IAppDbContext
    {
        public List<string> Events { get; } = [];

        public DbSet<AdminUser> AdminUsers => throw new NotSupportedException();

        public DbSet<RefreshToken> RefreshTokens => throw new NotSupportedException();

        public DbSet<AuditLog> AuditLogs => throw new NotSupportedException();

        public DbSet<SecuritySettings> SecuritySettings => throw new NotSupportedException();

        public DbSet<SiteSettings> SiteSettings => throw new NotSupportedException();

        public DbSet<StorePhone> StorePhones => throw new NotSupportedException();

        public DbSet<SocialLink> SocialLinks => throw new NotSupportedException();

        public DbSet<ContentPage> ContentPages => throw new NotSupportedException();

        public DbSet<Governorate> Governorates => throw new NotSupportedException();

        public DbSet<HomeSection> HomeSections => throw new NotSupportedException();

        public DbSet<SlugRedirect> SlugRedirects => throw new NotSupportedException();

        public DbSet<ProductType> ProductTypes => throw new NotSupportedException();

        public DbSet<AgeGroup> AgeGroups => throw new NotSupportedException();

        public DbSet<Color> Colors => throw new NotSupportedException();

        public DbSet<Size> Sizes => throw new NotSupportedException();

        public DbSet<Tag> Tags => throw new NotSupportedException();

        public DbSet<Material> Materials => throw new NotSupportedException();

        public DbSet<Occasion> Occasions => throw new NotSupportedException();

        public DbSet<Season> Seasons => throw new NotSupportedException();

        public DbSet<Fit> Fits => throw new NotSupportedException();

        public DbSet<Category> Categories => throw new NotSupportedException();

        public DbSet<Product> Products => throw new NotSupportedException();

        public DbSet<ProductVariant> ProductVariants => throw new NotSupportedException();

        public DbSet<ProductImage> ProductImages => throw new NotSupportedException();

        public DbSet<ProductSearchTerm> ProductSearchTerms => throw new NotSupportedException();

        public DbSet<SearchLog> SearchLogs => throw new NotSupportedException();

        public DbSet<PopularSearch> PopularSearches => throw new NotSupportedException();

        public DbSet<SynonymGroup> SynonymGroups => throw new NotSupportedException();

        public DbSet<StockMovement> StockMovements => throw new NotSupportedException();

        public DbSet<SizeGuide> SizeGuides => throw new NotSupportedException();

        public DbSet<Customer> Customers => throw new NotSupportedException();

        public DbSet<CustomerRefreshToken> CustomerRefreshTokens => throw new NotSupportedException();

        public DbSet<CustomerAddress> CustomerAddresses => throw new NotSupportedException();

        public DbSet<Order> Orders => throw new NotSupportedException();

        public DbSet<OrderItem> OrderItems => throw new NotSupportedException();

        public DbSet<OrderHistoryEntry> OrderHistory => throw new NotSupportedException();

        public DbSet<Coupon> Coupons => throw new NotSupportedException();

        public DbSet<CouponCode> CouponCodes => throw new NotSupportedException();

        public DbSet<CouponCustomer> CouponCustomers => throw new NotSupportedException();

        public DbSet<Review> Reviews => throw new NotSupportedException();

        public DbSet<ProductRating> ProductRatings => throw new NotSupportedException();

        public DbSet<ContactMessage> ContactMessages => throw new NotSupportedException();

        public DbSet<ContactMessageEmail> ContactMessageEmails => throw new NotSupportedException();

        public DbSet<OrderNotification> OrderNotifications => throw new NotSupportedException();

        public DbSet<BackInStockAlert> BackInStockAlerts => throw new NotSupportedException();

        public Task<int> SaveChangesAsync(CancellationToken cancellationToken) => Task.FromResult(0);

        public async Task<Result<T>> ExecuteInTransactionAsync<T>(
            Func<CancellationToken, Task<Result<T>>> operation, CancellationToken cancellationToken)
        {
            Events.Add("begin");
            try
            {
                var result = await operation(cancellationToken);
                Events.Add(result.IsSuccess ? "commit" : "rollback");
                return result;
            }
            catch
            {
                Events.Add("rollback");
                throw;
            }
        }
    }

    private sealed class RecordingLoggerProvider : ILoggerProvider, ILogger
    {
        public List<string> Messages { get; } = [];

        public ILogger CreateLogger(string categoryName) => this;

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter) => Messages.Add(formatter(state, exception));

        public void Dispose()
        {
        }
    }
}
