using System.Text.RegularExpressions;
using DarKhadija.Application.Abstractions;
using DarKhadija.Infrastructure.Content;

namespace DarKhadija.Api.IntegrationTests.Settings;

/// <summary>SC-003: nothing that can run survives in rich content.</summary>
public sealed partial class HtmlSanitizerTests
{
    private const string Image = "https://images.example.com/images/abc/960.webp";

    private readonly HtmlSanitizerAdapter _sanitizer = new(new Storage());

    public static TheoryData<string> Attacks() =>
    [
        "<script>alert(1)</script>",
        "<SCRIPT SRC=https://evil.example/x.js></SCRIPT>",
        "<scr<script>ipt>alert(1)</scr</script>ipt>",
        "<p onclick=\"alert(1)\" onmouseover='alert(1)'>a</p>",
        $"<img src=\"{Image}\" onerror=alert(1)>",
        "<img src=x onerror=alert(1)>",
        "<img src=\"data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+\">",
        "<a href=\"javascript:alert(1)\">a</a>",
        "<a href=\"JaVaScRiPt:alert(1)\">a</a>",
        "<a href=\" &#14;  javascript:alert(1)\">a</a>",
        "<a href=\"java&#x09;script:alert(1)\">a</a>",
        "<a href=\"&#106;&#97;&#118;&#97;&#115;&#99;&#114;&#105;&#112;&#116;&#58;alert(1)\">a</a>",
        "<a href=\"data:text/html,<script>alert(1)</script>\">a</a>",
        "<a href=\"vbscript:msgbox(1)\">a</a>",
        "<p style=\"background:url(javascript:alert(1))\">a</p>",
        "<style>p { background: url('javascript:alert(1)') }</style>",
        "<style><img src=\"</style><img src=x onerror=alert(1)>\">",
        "<iframe src=\"https://evil.example\"></iframe>",
        "<iframe srcdoc=\"<script>alert(1)</script>\"></iframe>",
        "<object data=\"https://evil.example\"></object><embed src=\"https://evil.example\">",
        "<form action=\"https://evil.example\"><input name=card><button>a</button></form>",
        "<svg onload=alert(1)><script>alert(1)</script></svg>",
        "<svg><a xlink:href=\"javascript:alert(1)\"><text>a</text></a></svg>",
        "<svg></p><style><a id=\"</style><img src=1 onerror=alert(1)>\">",
        "<math><mtext><table><mglyph><style><!--</style><img title=\"--&gt;&lt;img src=1 onerror=alert(1)&gt;\">",
        "<noscript><p title=\"</noscript><img src=x onerror=alert(1)>\"></noscript>",
        "<template><script>alert(1)</script></template>",
        "<div><div><span><script>alert(1)</script></span></div></div>",
        "<meta http-equiv=refresh content=\"0;url=https://evil.example\"><base href=\"https://evil.example\">",
        "<!--[if gte mso 9]><script>alert(1)</script><![endif]-->",
        "<video src=x onerror=alert(1)></video><audio src=x></audio>",
        "<textarea></textarea><script>alert(1)</script>",
    ];

    [Theory]
    [MemberData(nameof(Attacks))]
    public void Nothing_that_can_run_survives_even_when_cleaned_twice(string attack)
    {
        var clean = _sanitizer.Clean(attack);

        // Every tag that is left is one of ours, with attributes of ours.
        foreach (var tag in Tags().Matches(clean).Select(match => match.Value))
        {
            Assert.Matches("""^</?(p|h2|h3|ul|ol|li|strong|em|a|img|br)( (href|src|alt|width|height)="[^"]*")*>$""", tag);
            Assert.DoesNotMatch("(?i)(href|src)=\"(javascript|data|vbscript)", tag);
        }

        Assert.DoesNotContain("evil.example", clean, StringComparison.Ordinal);
        Assert.Equal(clean, _sanitizer.Clean(clean));
    }

    [Fact]
    public void Contents_of_a_script_do_not_become_text() =>
        Assert.Equal("<p>a</p>", _sanitizer.Clean("<p>a</p><script>alert(1)</script><style>p{color:red}</style>"));

    [Fact]
    public void What_the_editor_makes_stays_as_it_is()
    {
        const string html =
            "<h2>قصتنا</h2><h3>Why us</h3><p>One <strong>two</strong> <em>three</em><br>four</p>"
            + "<ul><li><p>a</p></li></ul><ol><li><p>b</p></li></ol>"
            + "<p><a href=\"https://example.com/a?b=1\">c</a> <a href=\"/ar/about\">d</a>"
            + " <a href=\"mailto:a@example.com\">e</a> <a href=\"tel:+201012345678\">f</a></p>"
            + $"<img src=\"{Image}\" alt=\"فستان\" width=\"960\" height=\"640\">";

        Assert.Equal(html, _sanitizer.Clean(html));
    }

    [Fact]
    public void Word_keeps_only_its_structure()
    {
        const string word = """
            <html xmlns:o="urn:schemas-microsoft-com:office:office"><head><style>p.MsoNormal {margin:0}</style></head><body lang=EN-US>
            <!--StartFragment--><h1 style='mso-x:y'><span lang=AR-SA dir=RTL>عنوان<o:p></o:p></span></h1>
            <p class=MsoNormal style='text-align:right'><b><span style='font-size:12pt'>Bold</span></b> <i>slanted</i> <u>line</u><o:p>&nbsp;</o:p></p>
            <table><tr><td><p class=MsoNormal>Cell</p></td></tr></table><img src="file:///C:/a.png"><!--EndFragment--></body></html>
            """;

        var clean = _sanitizer.Clean(word);

        Assert.Equal(
            "<h2>عنوان</h2><p><strong>Bold</strong> <em>slanted</em> line&nbsp;</p><p>Cell</p>",
            BetweenBlocks().Replace(clean, "><").Trim());
    }

    [Theory]
    [InlineData("https://evil.example/a.webp")]
    [InlineData("http://images.example.com/images/a.webp")]
    [InlineData("//evil.example/a.webp")]
    [InlineData("/images/a.webp")]
    [InlineData("https://images.example.com.evil.example/a.webp")]
    [InlineData("https://images.example.com@evil.example/a.webp")]
    [InlineData("file:///C:/a.png")]
    public void Picture_from_elsewhere_is_removed(string address) =>
        Assert.Equal("<p>a</p>", _sanitizer.Clean($"<p>a</p><img src=\"{address}\" alt=\"b\">"));

    [Fact]
    public void Link_without_a_safe_address_leaves_its_text() =>
        Assert.Equal("<p>one two</p>", _sanitizer.Clean("<p><a href=\"javascript:alert(1)\">one</a> <a name=\"x\">two</a></p>"));

    [Theory]
    [InlineData(null)]
    [InlineData("  ")]
    [InlineData("<script>alert(1)</script>")]
    public void Nothing_left_is_empty(string? html) => Assert.Equal("", _sanitizer.Clean(html));

    [GeneratedRegex("""<[a-zA-Z/!](?:"[^"]*"|[^">])*>?""")]
    private static partial Regex Tags();

    [GeneratedRegex(@">\s+<(?=/?(h2|p)\b)")]
    private static partial Regex BetweenBlocks();

    private sealed class Storage : IFileStorage
    {
        public Task SaveAsync(string path, ReadOnlyMemory<byte> content, string contentType, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task CopyAsync(string fromPath, string toPath, CancellationToken cancellationToken) => throw new NotSupportedException();

        public Task DeleteAsync(string path, CancellationToken cancellationToken) => throw new NotSupportedException();

        public string UrlOf(string path) => $"https://images.example.com/{path}";
    }
}
