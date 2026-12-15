namespace DarKhadija.Api.IntegrationTests.Fixtures;

internal static class Eventually
{
    /// <summary>Polls until <paramref name="check"/> is true, or fails after <paramref name="timeout"/>.</summary>
    public static async Task TrueAsync(Func<Task<bool>> check, TimeSpan timeout)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(TestContext.Current.CancellationToken);
        limit.CancelAfter(timeout);
        while (!await check())
        {
            await Task.Delay(200, limit.Token);
        }
    }
}
