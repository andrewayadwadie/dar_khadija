using System.Globalization;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;

namespace DarKhadija.Api.IntegrationTests.Reports;

/// <summary>What the tests of the reports read out of an answer.</summary>
internal static class ReportAnswers
{
    public static async Task<JsonElement> ReportAsync(this Browser admin, string report, string query = "") =>
        (await admin.GetAsync($"/reports/{report}{query}")).Ok().Json;

    public static List<JsonElement> Rows(this JsonElement report, string name = "rows") => [.. report.GetProperty(name).EnumerateArray()];

    public static int Int(this JsonElement row, string name) => row.GetProperty(name).GetInt32();

    public static decimal Money(this JsonElement row, string name) => row.GetProperty(name).GetDecimal();

    public static string? Text(this JsonElement row, string name) => row.GetProperty(name).GetString();

    public static DateOnly Day(this JsonElement row, string name) => Day(row.Text(name)!);

    public static DateOnly Day(string day) => DateOnly.ParseExact(day, "yyyy-MM-dd", CultureInfo.InvariantCulture);

    /// <summary>The moments in UTC at which these days in Cairo begin and end.</summary>
    public static (DateTime Start, DateTime End) Moments(DateOnly first, DateOnly last) => (Midnight(first), Midnight(last.AddDays(1)));

    private static DateTime Midnight(DateOnly day) =>
        SalesShop.Cairo(day.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) + " 00:00");
}
