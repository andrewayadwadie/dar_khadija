namespace DarKhadija.Domain.Search;

/// <summary>A word the shop uses, and how many products have it.</summary>
public sealed record ShopWord(string Word, int Products);

/// <summary>Finds the word she probably meant (specs/008-search-filters-sort/plan.md, Query algorithm step 5).</summary>
public static class SpellingMatcher
{
    private const int MinLength = 3;

    private const int LongWord = 6;

    /// <summary>The closest shop word, the more common one when two are as close, or null when none is close enough.</summary>
    public static string? Closest(SearchWord typed, IEnumerable<ShopWord> shopWords)
    {
        ArgumentNullException.ThrowIfNull(typed);
        ArgumentNullException.ThrowIfNull(shopWords);
        var forms = typed.Forms.Where(form => form.Length >= MinLength)
            .Select(form => (Text: form, Limit: form.Length >= LongWord ? 2 : 1)).ToList();

        return shopWords
            .SelectMany(word => forms
                .Where(form => Math.Abs(form.Text.Length - word.Word.Length) <= form.Limit)
                .Select(form => (Word: word, Distance: Distance(form.Text, word.Word), form.Limit)))
            .Where(match => match.Distance <= match.Limit)
            .OrderBy(match => match.Distance)
            .ThenByDescending(match => match.Word.Products)
            .ThenBy(match => match.Word.Word, StringComparer.Ordinal)
            .Select(match => match.Word.Word)
            .FirstOrDefault();
    }

    /// <summary>Letters to add, drop, change or swap with their neighbour to turn one word into the other.</summary>
    private static int Distance(string from, string to)
    {
        var beforeLast = new int[to.Length + 1];
        var last = Enumerable.Range(0, to.Length + 1).ToArray();
        for (var i = 1; i <= from.Length; i++)
        {
            var row = new int[to.Length + 1];
            row[0] = i;
            for (var j = 1; j <= to.Length; j++)
            {
                var change = from[i - 1] == to[j - 1] ? 0 : 1;
                row[j] = Math.Min(Math.Min(row[j - 1], last[j]) + 1, last[j - 1] + change);
                if (i > 1 && j > 1 && from[i - 1] == to[j - 2] && from[i - 2] == to[j - 1])
                {
                    row[j] = Math.Min(row[j], beforeLast[j - 2] + 1);
                }
            }

            (beforeLast, last) = (last, row);
        }

        return last[to.Length];
    }
}
