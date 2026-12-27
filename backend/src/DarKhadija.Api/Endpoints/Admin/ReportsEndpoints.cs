using System.ComponentModel;
using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Reports;
using DarKhadija.Domain.Reports;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>What the shop sold in a period, broken down in six ways, on the screen and as files (015, US3).</summary>
internal sealed class ReportsEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var reports = api.MapAdminGroup("/reports").WithTags("Reports").RequirePermission(Permissions.ReportsRead);

        reports.MapGet("/sales", async (
                    [AsParameters] PeriodParameters period, IDispatcher dispatcher, CancellationToken token,
                    [Description("What a row is. Weeks begin on Saturday.")] DayGroup groupBy = DayGroup.Day) =>
                (await dispatcher.QueryAsync(new GetSalesReport(period.ToQuery(), groupBy), token)).ToHttpResult())
            .WithName("getSalesReport")
            .WithSummary("Orders placed, orders delivered, revenue, discounts, delivery fees and cash by day, week or month")
            .Produces<SalesReport>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        reports.MapGet("/categories", async ([AsParameters] PeriodParameters period, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetCategoryReport(period.ToQuery()), token)).ToHttpResult())
            .WithName("getCategoryReport")
            .WithSummary("Pieces and delivered revenue by the category each product is in now, under the main categories")
            .Produces<CategoryReport>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        reports.MapGet("/products", async (
                    [AsParameters] PeriodParameters period, IDispatcher dispatcher, CancellationToken token, int page = 1) =>
                (await dispatcher.QueryAsync(new GetProductReport(period.ToQuery(), page), token)).ToHttpResult())
            .WithName("getProductReport")
            .WithSummary("Pieces and delivered revenue by product, 50 on a page, with the totals of all")
            .Produces<ProductReport>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        reports.MapGet("/governorates", async ([AsParameters] PeriodParameters period, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetGovernorateReport(period.ToQuery()), token)).ToHttpResult())
            .WithName("getGovernorateReport")
            .WithSummary("Delivered orders, their revenue and delivery fees by governorate")
            .Produces<GovernorateReport>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        reports.MapGet("/coupons", async ([AsParameters] PeriodParameters period, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetCouponSalesReport(period.ToQuery()), token)).ToHttpResult())
            .WithName("getCouponSalesReport")
            .WithSummary("Delivered orders, discounts, waived delivery and revenue by coupon, and of the orders without one")
            .Produces<CouponSalesReport>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        reports.MapGet("/cancellations", async ([AsParameters] PeriodParameters period, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetCancellationReport(period.ToQuery()), token)).ToHttpResult())
            .WithName("getCancellationReport")
            .WithSummary("What became of the orders placed in a period: open, delivered, cancelled and why, and returned")
            .Produces<CancellationReport>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        reports.MapPost("/export", async (ExportReport body, IDispatcher dispatcher, CancellationToken token) =>
            {
                var csv = await dispatcher.SendAsync(body, token);
                return csv.IsSuccess
                    ? Results.File(csv.Value, "text/csv; charset=utf-8", $"dar-khadija-{body.Report.ToString().ToLowerInvariant()}.csv")
                    : csv.ToHttpResult();
            })
            .WithMetadata(new RequestSizeLimitAttribute(4096))
            .WithName("exportReport")
            .WithSummary("Exports a report to UTF-8 CSV, up to 10,000 rows and without its total")
            .Produces<string>(contentType: "text/csv")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status409Conflict);
    }

    /// <summary>The same three for every report.</summary>
    private sealed record PeriodParameters(
        [FromQuery(Name = "period")] PeriodChoice Period = PeriodChoice.Today,
        [FromQuery(Name = "from"), Description("A day in Cairo, only with the period Custom.")] DateOnly? From = null,
        [FromQuery(Name = "to"), Description("A day in Cairo, included and not after today, only with the period Custom.")] DateOnly? To = null)
    {
        public PeriodQuery ToQuery() => new(Period, From, To);
    }
}
