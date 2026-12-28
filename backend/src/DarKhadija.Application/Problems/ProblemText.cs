using System.Text.RegularExpressions;

namespace DarKhadija.Application.Problems;

/// <summary>
/// Takes out of the text of an error whatever may be about somebody, before it goes to the error tracker or the log (016
/// FR-006). It rather takes out too much: where an error happened matters more than its words.
/// </summary>
public static partial class ProblemText
{
    public const int MaxLength = 500;

    /// <summary>Where the reading stops. More than <see cref="MaxLength"/>, so nothing is cut in the middle of a value first.</summary>
    private const int MaxRead = 4_000;

    private const string None = "(no text)";

    /// <returns>One line, never empty.</returns>
    public static string Clean(string? text)
    {
        var clean = (text ?? "")[..Math.Min(text?.Length ?? 0, MaxRead)];
        clean = Query().Replace(clean, "$1");
        clean = Duplicate().Replace(clean, "$1[text]");
        clean = Quoted().Replace(clean, "[text]");
        clean = Email().Replace(clean, "[email]");
        clean = Escaped().Replace(clean, "[text]");
        clean = Number().Replace(clean, "[number]");
        clean = Arabic().Replace(clean, "[text]");
        clean = Gap().Replace(clean, " ").Trim();
        return clean.Length == 0 ? None : clean[..Math.Min(clean.Length, MaxLength)];
    }

    /// <summary>What follows an address: her search, her filters, an address to come back to.</summary>
    [GeneratedRegex("""((?:https?://|/)[^\s?#"'<>()]*)[?#][^\s"'<>()]*""")]
    private static partial Regex Query();

    /// <summary>SQL Server ends this message with the values it refused, up to the end of the line.</summary>
    [GeneratedRegex("""(The duplicate key value is )\(.*""")]
    private static partial Regex Duplicate();

    /// <summary>Parsers quote the text they could not read. Names of code are in single quotes.</summary>
    [GeneratedRegex("""["“][^"”]*["”]""")]
    private static partial Regex Quoted();

    [GeneratedRegex("""[^\s@"'<>(),;:/]{1,64}@[^\s@"'<>(),;:/]{1,255}\.\w+""")]
    private static partial Regex Email();

    /// <summary>Arabic in an address.</summary>
    [GeneratedRegex("(?:%[0-9A-Fa-f]{2})+")]
    private static partial Regex Escaped();

    /// <summary>5 digits or more in any script, also with the gaps that people put into a phone number.</summary>
    [GeneratedRegex(@"\+?\d(?:[ -]?\d){4,}")]
    private static partial Regex Number();

    /// <summary>Our own messages are in English, so Arabic in one of them is what somebody typed or a name.</summary>
    [GeneratedRegex(@"[\p{IsArabic}\uFB50-\uFDFF\uFE70-\uFEFC]+(?:[\s\p{P}]+[\p{IsArabic}\uFB50-\uFDFF\uFE70-\uFEFC]+)*")]
    private static partial Regex Arabic();

    /// <summary>A new line in a text could look like another entry of the log.</summary>
    [GeneratedRegex(@"[\s\p{C}]+")]
    private static partial Regex Gap();
}
