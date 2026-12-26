using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reports;

namespace DarKhadija.Application.Reports;

/// <summary>The period that a request is about (015). <see cref="ReportPeriod"/> says which days make one.</summary>
/// <param name="From">A day in Cairo, only with <see cref="PeriodChoice.Custom"/>.</param>
/// <param name="To">A day in Cairo, included, only with <see cref="PeriodChoice.Custom"/>.</param>
public sealed record PeriodQuery(PeriodChoice Period = PeriodChoice.Today, DateOnly? From = null, DateOnly? To = null)
{
    internal Result<ReportPeriod> Read(IClock clock) => ReportPeriod.Create(Period, From, To, CairoTime.At(clock.UtcNow));
}

/// <summary>When some days in Cairo begin and end, for the queries. The end is not part of them.</summary>
internal readonly record struct Moments(DateTime Start, DateTime End)
{
    public static Moments Of(DaySpan days) => new(CairoTime.StartOf(days.First), CairoTime.StartOf(days.Last.AddDays(1)));

    /// <summary>What the period is compared with.</summary>
    public static Moments Before(ReportPeriod period) => new(CairoTime.StartOf(period.Before.First), CairoTime.UtcOf(period.BeforeEndsAt));
}
