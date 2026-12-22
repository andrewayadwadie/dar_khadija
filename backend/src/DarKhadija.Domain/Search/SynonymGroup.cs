using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Search;

/// <summary>One word of a <see cref="SynonymGroup"/>.</summary>
public sealed class SearchSynonym : Entity<int>, IAudited
{
    private SearchSynonym()
    {
    }

    internal SearchSynonym(string word, string normalizedWord)
    {
        Word = word;
        NormalizedWord = normalizedWord;
    }

    public int GroupId { get; private set; }

    /// <summary>As the admin wrote it.</summary>
    public string Word { get; private set; } = null!;

    /// <summary>As it is looked for. It stands in one group at most.</summary>
    [NotAudited]
    public string NormalizedWord { get; private set; } = null!;

    internal void Respell(string word) => Word = word;
}

/// <summary>Words that mean the same, such as عباية and abaya: a search for one finds the others too (008 FR-013).</summary>
public sealed class SynonymGroup : Entity<int>, IAggregateRoot
{
    public const int MinWords = 2;

    public const int MaxWords = 10;

    private readonly List<SearchSynonym> _words = [];

    private SynonymGroup()
    {
    }

    public IReadOnlyList<SearchSynonym> Words => _words;

    public static Result<SynonymGroup> Create(IReadOnlyCollection<string?>? words)
    {
        var group = new SynonymGroup();
        var changed = group.Change(words);
        return changed.IsSuccess ? group : changed.Error;
    }

    /// <summary>Replaces the words. One that stays keeps its row, so the audit log names only what changed.</summary>
    public Result Change(IReadOnlyCollection<string?>? words)
    {
        var wanted = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var word in words ?? [])
        {
            if (Normalize(word) is not { } normalized || !wanted.TryAdd(normalized, word!.Trim()))
            {
                return SearchErrors.SynonymsInvalid;
            }
        }

        if (wanted.Count is < MinWords or > MaxWords)
        {
            return SearchErrors.SynonymsInvalid;
        }

        _words.RemoveAll(word => !wanted.ContainsKey(word.NormalizedWord));
        foreach (var (normalized, word) in wanted)
        {
            if (_words.Find(kept => kept.NormalizedWord == normalized) is { } kept)
            {
                kept.Respell(word);
            }
            else
            {
                _words.Add(new SearchSynonym(word, normalized));
            }
        }

        return Result.Success();
    }

    /// <summary>
    /// The word as it is compared: normalised like searches and without its article. Null when it is not one
    /// single word of at least 2 letters.
    /// </summary>
    public static string? Normalize(string? word) =>
        word is not null && word.Trim().Length <= ProductSearchTerm.MaxLength
        && SearchPhrase.Parse(word) is not null && SearchWords.Of(word).ToList() is [var only]
            ? SearchWords.Forms(only)[^1]
            : null;
}
