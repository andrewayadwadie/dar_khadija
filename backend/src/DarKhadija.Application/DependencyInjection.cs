using System.Reflection;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Admins;
using DarKhadija.Application.Admins.Auth;
using DarKhadija.Application.BackInStock;
using DarKhadija.Application.Behaviors;
using DarKhadija.Application.Contact;
using DarKhadija.Application.Customers.Addresses;
using DarKhadija.Application.Customers.Admin;
using DarKhadija.Application.Customers.Auth;
using DarKhadija.Application.Notifications;
using DarKhadija.Application.Promotions.Admin;
using DarKhadija.Application.Reviews;
using DarKhadija.Application.Storefront.Shopping;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Application;

public static class DependencyInjection
{
    /// <summary>Registers every handler and validator in this assembly and in <paramref name="others"/>.</summary>
    public static IServiceCollection AddApplication(this IServiceCollection services, params Assembly[] others)
    {
        Assembly[] assemblies = [typeof(DependencyInjection).Assembly, .. others];

        services.AddScoped<IDispatcher, Dispatcher>();
        services.AddValidatorsFromAssemblies(assemblies, includeInternalTypes: true);
        services.Scan(scan => scan
            .FromAssemblies(assemblies)
            .AddClasses(classes => classes
                .AssignableToAny(typeof(ICommandHandler<,>), typeof(IQueryHandler<,>))
                .Where(type => !type.IsGenericType), publicOnly: false)
            .AsImplementedInterfaces()
            .WithScopedLifetime());

        // The last one added is the outermost: logging → validation → public changes → transaction → handler.
        services.TryDecorate(typeof(ICommandHandler<,>), typeof(TransactionDecorator<,>));
        services.TryDecorate(typeof(ICommandHandler<,>), typeof(PublicChangesDecorator<,>));
        services.TryDecorate(typeof(ICommandHandler<,>), typeof(ValidationDecorator.Command<,>));
        services.TryDecorate(typeof(ICommandHandler<,>), typeof(LoggingDecorator.Command<,>));
        services.TryDecorate(typeof(IQueryHandler<,>), typeof(ValidationDecorator.Query<,>));
        services.TryDecorate(typeof(IQueryHandler<,>), typeof(LoggingDecorator.Query<,>));

        services.AddScoped<SecurityLog>();
        services.AddScoped<SessionService>();
        services.AddScoped<SecondFactor>();
        services.AddScoped<AccountRecovery>();
        services.AddScoped<SignInFlow>();
        services.AddScoped<SessionCheck>();
        services.AddScoped<CodeSending>();
        services.AddScoped<CustomerSessions>();
        services.AddScoped<CustomerBlocking>();
        services.AddScoped<CustomerSessionCheck>();
        services.AddScoped<GuestMerge>();
        services.AddScoped<AddressBook>();
        services.AddScoped<CouponFiles>();
        services.AddScoped<ReviewDesk>();
        services.AddScoped<ReviewMerge>();
        services.AddScoped<OrderNotices>();
        services.AddScoped<AlertDesk>();
        services.AddScoped<IOutboxHandler, SendContactEmail>();
        services.AddScoped<IOutboxHandler, SendOrderNotification>();
        services.AddScoped<IOutboxHandler, SendBackInStock>();

        return services;
    }
}
