namespace DarKhadija.Application.Abstractions;

/// <summary>Makes rich text safe to put in a page.</summary>
public interface IHtmlSanitizer
{
    /// <summary>
    /// Keeps headings, paragraphs, lists, emphasis, links and pictures of our own storage. Everything else
    /// goes: the text of unknown elements stays, scripts and the like go with what is in them.
    /// </summary>
    string Clean(string? html);
}
