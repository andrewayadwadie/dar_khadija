using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Customers.Admin;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>
/// Customers as the staff find them (012, US6), read their pages, block them and export them (015, US2). Nobody here edits
/// a profile or an address.
/// </summary>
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

        customers.MapPost("/list", async (ListCustomers body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(body, token)).ToHttpResult())
            .RequirePermission(Permissions.CustomersFull)
            .WithName("listCustomers")
            .WithSummary("Customers with their orders, by phone, email, name, gender, age, orders, block and day of registration")
            .WithDescription("A read. It is a POST so that names, phones and emails are never part of an address.")
            .Produces<PagedList<AdminCustomerRow>>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        customers.MapGet("/{id:int}", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetCustomer(id), token)).ToHttpResult())
            .WithName("getCustomer")
            .WithSummary("What everyone who works on orders may see: name, phone, addresses, open orders and whether she is blocked")
            .Produces<AdminCustomerView>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        customers.MapGet("/{id:int}/details", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetCustomerDetails(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CustomersFull)
            .WithName("getCustomerDetails")
            .WithSummary("Her profile, what her orders came to, and why she is blocked")
            .Produces<AdminCustomerDetails>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        customers.MapGet("/{id:int}/coupons", async (
                int id, IDispatcher dispatcher, CancellationToken token, int page = 1, int pageSize = 24) =>
                (await dispatcher.QueryAsync(new ListCustomerCoupons(id, page, pageSize), token)).ToHttpResult())
            .RequirePermission(Permissions.CustomersFull)
            .WithName("listCustomerCoupons")
            .WithSummary("The orders in which she used a coupon, newest first")
            .Produces<PagedList<CustomerCouponUse>>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound);

        customers.MapPost("/{id:int}/block", async (int id, BlockCustomerBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CustomersWrite)
            .WithName("blockCustomer")
            .WithSummary("Ends all her sessions at once and keeps her from signing in and ordering (409 CUSTOMER_BLOCK_CHANGED)")
            .Produces<AdminCustomerDetails>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        customers.MapPost("/{id:int}/unblock", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new UnblockCustomer(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CustomersWrite)
            .WithName("unblockCustomer")
            .WithSummary("Lets her sign in again; her old sessions stay ended (409 CUSTOMER_BLOCK_CHANGED)")
            .Produces<AdminCustomerDetails>()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        customers.MapPost("/export", async (ExportCustomers body, IDispatcher dispatcher, CancellationToken token) =>
            {
                var csv = await dispatcher.SendAsync(body, token);
                return csv.IsSuccess
                    ? Results.File(csv.Value, "text/csv; charset=utf-8", "dar-khadija-customers.csv")
                    : csv.ToHttpResult();
            })
            .RequirePermission(Permissions.CustomersExport)
            .WithMetadata(new RequestSizeLimitAttribute(4096))
            .WithName("exportCustomers")
            .WithSummary("Exports up to 10,000 matching customers to UTF-8 CSV, for the Owner")
            .Produces<string>(contentType: "text/csv")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status409Conflict);
    }
}
