namespace DarKhadija.Application.Outbox;

/// <summary>When something that could not be sent is tried again (014): soon at first, then every hour for a day.</summary>
public static class OutboxRetries
{
    public static readonly TimeSpan GivesUpAfter = TimeSpan.FromHours(24);

    private static readonly TimeSpan Usual = TimeSpan.FromHours(1);

    private static readonly TimeSpan[] First =
    [
        TimeSpan.FromMinutes(1), TimeSpan.FromMinutes(2), TimeSpan.FromMinutes(5), TimeSpan.FromMinutes(15), TimeSpan.FromMinutes(30),
    ];

    /// <param name="attempts">How often it was tried, with the try that just failed.</param>
    /// <param name="wanted">When the handler itself knows how long to wait (016). It is given up after a day all the same.</param>
    /// <returns>Null when it is given up.</returns>
    public static DateTime? NextTry(int attempts, DateTime createdAt, DateTime now, TimeSpan? wanted = null) => now - createdAt >= GivesUpAfter
        ? null
        : now + (wanted ?? (attempts > 0 && attempts <= First.Length ? First[attempts - 1] : Usual));
}
