using AngleSharp.Dom;
using AngleSharp.Html.Dom;
using AngleSharp.Html.Parser;
using DarKhadija.Application.Abstractions;
using Ganss.Xss;
using IHtmlSanitizer = DarKhadija.Application.Abstractions.IHtmlSanitizer;

namespace DarKhadija.Infrastructure.Content;

/// <summary>
/// HtmlSanitizer with a short list of its own. What is not on the list is removed, so a new trick of a
/// browser needs no change here.
/// </summary>
internal sealed class HtmlSanitizerAdapter(IFileStorage storage) : IHtmlSanitizer
{
    /// <summary>What is inside these is not text for readers, so it goes with them.</summary>
    private const string NotText =
        "script, style, template, noscript, iframe, object, embed, applet, svg, math, form, select, textarea, button, "
        + "video, audio, canvas, title, noembed, noframes, xmp, plaintext";

    /// <summary>The same meaning under another name. The page's own title is its only h1.</summary>
    private static readonly Dictionary<string, string> Renamed = new()
    {
        ["h1"] = "h2", ["h4"] = "h3", ["h5"] = "h3", ["h6"] = "h3", ["b"] = "strong", ["i"] = "em",
    };

    private readonly HtmlSanitizer _sanitizer = Create(storage);

    public string Clean(string? html)
    {
        if (string.IsNullOrWhiteSpace(html))
        {
            return "";
        }

        var document = new HtmlParser().ParseDocument(html);
        var body = document.Body!;
        foreach (var element in body.QuerySelectorAll(NotText).ToList())
        {
            element.Remove();
        }

        foreach (var element in body.QuerySelectorAll(string.Join(',', Renamed.Keys)).ToList())
        {
            var renamed = document.CreateElement(Renamed[element.LocalName]);
            renamed.Append([.. element.ChildNodes]);
            element.Replace(renamed);
        }

        _sanitizer.SanitizeDom(document, body);

        foreach (var link in body.QuerySelectorAll("a:not([href])").ToList())
        {
            link.Replace([.. link.ChildNodes]);
        }

        foreach (var image in body.QuerySelectorAll("img").ToList())
        {
            if (!image.HasAttribute("src"))
            {
                image.Remove();
            }
            else if (!image.HasAttribute("alt"))
            {
                image.SetAttribute("alt", "");
            }
        }

        return body.InnerHtml.Trim();
    }

    private static HtmlSanitizer Create(IFileStorage storage)
    {
        var sanitizer = new HtmlSanitizer(new HtmlSanitizerOptions
        {
            AllowedTags = new HashSet<string> { "h2", "h3", "p", "ul", "ol", "li", "strong", "em", "a", "img", "br" },
            AllowedAttributes = new HashSet<string> { "href", "src", "alt", "width", "height" },
            AllowedSchemes = new HashSet<string> { "https", "mailto", "tel" },
            UriAttributes = new HashSet<string> { "href", "src" },
            AllowedCssProperties = new HashSet<string>(),
            AllowedAtRules = new HashSet<AngleSharp.Css.Dom.CssRuleType>(),
        })
        {
            KeepChildNodes = true, // A span around a word must not take the word with it.
        };
        sanitizer.FilterUrl += (_, url) =>
        {
            if (url.Tag is IHtmlImageElement && !storage.Owns(url.OriginalUrl))
            {
                url.SanitizedUrl = null;
            }
        };
        return sanitizer;
    }
}
