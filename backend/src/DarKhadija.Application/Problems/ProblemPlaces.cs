using System.Globalization;
using System.Text.RegularExpressions;

namespace DarKhadija.Application.Problems;

/// <summary>A place in a script file of one of the websites.</summary>
/// <param name="Function">Null when it has no name, or one that is not a name of code.</param>
/// <param name="File">Without the website and without a query.</param>
public sealed record ProblemPlace(string? Function, string File, int Line, int Column)
{
    public override string ToString() => $"{Function ?? "?"} ({File}:{Line}:{Column})";
}

/// <summary>
/// Reads the stack of an error in a browser or on the server of a website. Only what looks like a place in a script file is
/// taken, so neither a message nor the address of a page comes along.
/// </summary>
public static partial class ProblemPlaces
{
    public const int MaxPlaces = 30;

    /// <returns>Where it happened first, as browsers write it.</returns>
    public static IReadOnlyList<ProblemPlace> Read(string? stack)
    {
        var places = new List<ProblemPlace>();
        foreach (var line in (stack ?? "").Split('\n', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries))
        {
            if (places.Count == MaxPlaces)
            {
                break;
            }

            if (Place().Match(line) is { Success: true } found && Number(found, "line") is { } row && Number(found, "column") is { } column)
            {
                var function = found.Groups["function"].Value;
                places.Add(new ProblemPlace(NameOfCode().IsMatch(function) ? function : null, found.Groups["file"].Value, row, column));
            }
        }

        return places;
    }

    private static int? Number(Match found, string group) =>
        int.TryParse(found.Groups[group].Value, NumberStyles.None, CultureInfo.InvariantCulture, out var number) ? number : null;

    /// <summary>"at name (file:1:2)" of Chrome and Node, "name@file:1:2" of Safari and Firefox, either without a name.</summary>
    [GeneratedRegex("""
        ^(?:at\s+)?(?:(?<function>[^@()]{0,200}?)(?:\s\(|@))?(?:https?://[^/\s]+|file://)?(?<file>/[\w\-./\[\]()~@+]{1,300}\.[cm]?[jt]sx?)(?:\?[^\s:]*)?:(?<line>\d+):(?<column>\d+)\)?$
        """, RegexOptions.ECMAScript)]
    private static partial Regex Place();

    [GeneratedRegex(@"^[A-Za-z0-9_$.<>\[\]# ]{1,100}$")]
    private static partial Regex NameOfCode();
}
