using System.ComponentModel;
using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Customers.Addresses;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

/// <summary>
/// A signed-in customer's saved addresses (010). The governorates to choose from are GET /governorates (003). Every
/// change answers with all of them, because it can move the default.
/// </summary>
internal sealed class AddressEndpoints : IEndpointGroup
{
    private const int MaxBodyBytes = 8 * 1024;

    private const string LanguageHelp = "ar or en, for the governorate's name. Without it, Accept-Language decides.";

    public void Map(IEndpointRouteBuilder api)
    {
        var addresses = api.MapCustomerGroup("/me/addresses").WithTags("Customer account");

        addresses.MapGet("", async (
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new ListAddresses(context.Language()), token)).ToHttpResult())
            .WithName("listAddresses")
            .WithSummary("Her addresses, at most ten: the default first, then the newest")
            .Produces<IReadOnlyList<AddressView>>();

        addresses.MapPost("", async (
                    AddressInput body,
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new CreateAddress(body, context.Language()), token)).ToHttpResult())
            .WithMetadata(new RequestSizeLimitAttribute(MaxBodyBytes))
            .WithName("createAddress")
            .WithSummary("Saves another address, the default when it is her first, and answers with all of them")
            .WithDescription("409 ADDRESS_LIMIT when she has ten and GOVERNORATE_NOT_SERVED when the shop does not deliver there.")
            .Produces<IReadOnlyList<AddressView>>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status409Conflict);

        addresses.MapPut("/{id:int}", async (
                    int id, AddressInput body,
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new UpdateAddress(id, body, context.Language()), token)).ToHttpResult())
            .WithMetadata(new RequestSizeLimitAttribute(MaxBodyBytes))
            .WithName("updateAddress")
            .WithSummary("Replaces an address and answers with all of them")
            .WithDescription("404 ADDRESS_NOT_FOUND, also for another customer's; 409 GOVERNORATE_NOT_SERVED, also when the governorate was switched off since and is not changed.")
            .Produces<IReadOnlyList<AddressView>>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        addresses.MapDelete("/{id:int}", async (
                    int id,
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new DeleteAddress(id, context.Language()), token)).ToHttpResult())
            .WithName("deleteAddress")
            .WithSummary("Deletes an address and answers with the others; after the default, the newest is the default")
            .Produces<IReadOnlyList<AddressView>>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        addresses.MapPost("/{id:int}/default", async (
                    int id,
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new SetDefaultAddress(id, context.Language()), token)).ToHttpResult())
            .WithName("setDefaultAddress")
            .WithSummary("Makes it the address that checkout starts with, and answers with all of them")
            .Produces<IReadOnlyList<AddressView>>()
            .ProducesProblem(StatusCodes.Status404NotFound);
    }
}
