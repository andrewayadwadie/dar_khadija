using System.ComponentModel;
using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Reports;
using DarKhadija.Domain.Reports;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>
/// The figures of a period for the first page of the dashboard (015, US1). What waits right now comes from the routes of
/// the orders, the stock, the reviews and the messages.
/// </summary>
internal sealed class OverviewEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var overview = api.MapAdminGroup("/overview").WithTags("Overview").RequirePermission(Permissions.OverviewRead);

        overview.MapGet("/orders", async (
                    IDispatcher dispatcher, CancellationToken token, PeriodChoice period = PeriodChoice.Today,
                    [Description(FirstDay)] DateOnly? from = null, [Description(LastDay)] DateOnly? to = null) =>
                (await dispatcher.QueryAsync(new GetOverviewOrders(new PeriodQuery(period, from, to)), token)).ToHttpResult())
            .WithName("getOverviewOrders")
            .WithSummary("How many orders were placed in a period and in the one before")
            .Produces<OverviewOrders>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        overview.MapGet("/sales", async (
                    IDispatcher dispatcher, CancellationToken token, PeriodChoice period = PeriodChoice.Today,
                    [Description(FirstDay)] DateOnly? from = null, [Description(LastDay)] DateOnly? to = null) =>
                (await dispatcher.QueryAsync(new GetOverviewSales(new PeriodQuery(period, from, to)), token)).ToHttpResult())
            .RequirePermission(Permissions.OverviewFull)
            .WithName("getOverviewSales")
            .WithSummary("Delivered and expected revenue, delivered orders, their average and new customers of a period, with the chart")
            .Produces<OverviewSales>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        overview.MapGet("/top", async (
                    IDispatcher dispatcher, CancellationToken token, PeriodChoice period = PeriodChoice.Today,
                    [Description(FirstDay)] DateOnly? from = null, [Description(LastDay)] DateOnly? to = null) =>
                (await dispatcher.QueryAsync(new GetOverviewTop(new PeriodQuery(period, from, to)), token)).ToHttpResult())
            .RequirePermission(Permissions.OverviewFull)
            .WithName("getOverviewTop")
            .WithSummary("The 5 products and the 5 coupons with the most delivered revenue in a period")
            .Produces<OverviewTop>()
            .ProducesProblem(StatusCodes.Status400BadRequest);
    }

    private const string FirstDay = "A day in Cairo, only with the period Custom.";

    private const string LastDay = "A day in Cairo, included and not after today, only with the period Custom.";
}
