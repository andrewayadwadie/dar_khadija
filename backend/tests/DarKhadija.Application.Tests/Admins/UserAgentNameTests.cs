using DarKhadija.Application.Admins.Auth;

namespace DarKhadija.Application.Tests.Admins;

/// <summary>016, US5: which browser and system a session's User-Agent names.</summary>
public sealed class UserAgentNameTests
{
    private const string Windows = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";
    private const string Mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
    private const string IPhone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)";
    private const string Android = "Mozilla/5.0 (Linux; Android 10; K)";
    private const string WebKit = "AppleWebKit/537.36 (KHTML, like Gecko)";
    private const string AppleWebKit = "AppleWebKit/605.1.15 (KHTML, like Gecko)";

    [Theory]
    [InlineData($"{Windows} {WebKit} Chrome/143.0.0.0 Safari/537.36", "Chrome", "Windows")]
    [InlineData($"{Windows} {WebKit} Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0", "Edge", "Windows")]
    [InlineData($"{Windows} {WebKit} Chrome/142.0.0.0 Safari/537.36 OPR/126.0.0.0", "Opera", "Windows")]
    [InlineData("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0", "Firefox", "Windows")]
    [InlineData($"{Mac} {WebKit} Chrome/143.0.0.0 Safari/537.36", "Chrome", "macOS")]
    [InlineData($"{Mac} {AppleWebKit} Version/26.1 Safari/605.1.15", "Safari", "macOS")]
    [InlineData($"{IPhone} {AppleWebKit} Version/26.1 Mobile/15E148 Safari/604.1", "Safari", "iPhone")]
    [InlineData($"{IPhone} {AppleWebKit} CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1", "Chrome", "iPhone")]
    [InlineData($"{IPhone} {AppleWebKit} FxiOS/146.0 Mobile/15E148 Safari/605.1.15", "Firefox", "iPhone")]
    [InlineData($"{IPhone} {AppleWebKit} Version/18.0 EdgiOS/143.0.3650.75 Mobile/15E148 Safari/604.1", "Edge", "iPhone")]
    [InlineData($"Mozilla/5.0 (iPad; CPU OS 16_7 like Mac OS X) {AppleWebKit} Version/16.6 Mobile/15E148 Safari/604.1", "Safari", "iPad")]
    [InlineData($"{Android} {WebKit} Chrome/143.0.0.0 Mobile Safari/537.36", "Chrome", "Android")]
    [InlineData($"{Android} {WebKit} Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0", "Edge", "Android")]
    [InlineData($"{Android} {WebKit} SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36", "Samsung Internet", "Android")]
    [InlineData("Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0", "Firefox", "Android")]
    [InlineData($"Mozilla/5.0 (X11; Linux x86_64) {WebKit} Chrome/143.0.0.0 Safari/537.36", "Chrome", "Linux")]
    [InlineData($"Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) {WebKit} Chrome/143.0.0.0 Safari/537.36", "Chrome", "ChromeOS")]
    public void Names_the_usual_browsers_and_systems(string userAgent, string browser, string system) =>
        Assert.Equal((browser, system), Read(userAgent));

    [Fact]
    public void Says_only_what_it_knows()
    {
        Assert.Equal((null, "Linux"), Read("Mozilla/5.0 (X11; Linux x86_64) SomethingNew/1.0"));
        Assert.Equal(("Firefox", null), Read("Mozilla/5.0 (Unheard; rv:146.0) Gecko/20100101 Firefox/146.0"));
        Assert.Equal((null, null), Read("TestBrowser/1.0"));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    public void Knows_nothing_without_a_header(string? userAgent) => Assert.Equal((null, null), Read(userAgent));

    private static (string? Browser, string? System) Read(string? userAgent)
    {
        var name = UserAgentName.Of(userAgent);
        return (name.Browser, name.System);
    }
}
