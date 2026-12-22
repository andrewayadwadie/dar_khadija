using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Search;

public static class SearchErrors
{
    public static readonly Error PopularSearchInvalid = Invalid(
        "items", $"Use at most {PopularSearch.MaxCount} different texts of 2 letters to {PopularSearch.MaxLength} characters, each in both languages.");

    public static readonly Error SynonymsInvalid = Invalid(
        "words", $"Use {SynonymGroup.MinWords} to {SynonymGroup.MaxWords} different single words of 2 letters or more.");

    public static readonly Error SynonymGroupNotFound = new(
        "SYNONYM_GROUP_NOT_FOUND", "There is no such group of words.", ErrorType.NotFound);

    /// <summary>A word means one thing: it stands in one group at most (FR-013).</summary>
    public static Error SynonymWordTaken(string word) => new(
        "SYNONYM_WORD_TAKEN", "A word is already in another group.", ErrorType.Conflict)
    {
        Fields = new Dictionary<string, string[]> { ["words"] = [word] },
    };

    /// <summary>The same code as a request the validator refuses.</summary>
    private static Error Invalid(string field, string message) => new(
        "VALIDATION_FAILED", "One or more fields are invalid.", ErrorType.Validation)
    {
        Fields = new Dictionary<string, string[]> { [field] = [message] },
    };
}
