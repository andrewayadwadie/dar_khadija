using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Customers.Admin;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>Customers as the staff find them (012, US6).</summary>
internal sealed class CustomersEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var customers = api.MapAdminGroup("/customers").WithTags("Customers").RequirePermission(Permissions.CustomersRead);

        customers.MapPost("/search", async (FindCustomers body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(body, token)).ToHttpResult())
            .WithName("findCustomers")
            .WithSummary("At most 10 customers by words of their name or by their whole phone")
            .WithDescription("A read. It is a POST so that names and phones are never part of an address.")
            .Produces<IReadOnlyList<FoundCustomer>>();
    }
}
