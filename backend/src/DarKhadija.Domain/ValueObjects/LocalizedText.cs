using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.ValueObjects;

/// <summary>Text in both languages, stored in two columns ending in Ar and En.</summary>
public sealed record LocalizedText
{
    private LocalizedText(string ar, string en)
    {
        Ar = ar;
        En = en;
    }

    public string Ar { get; private init; }

    public string En { get; private init; }

    public string In(Language language) => language == Language.En ? En : Ar;

    public static Result<LocalizedText> Create(string? ar, string? en, int maxLength)
    {
        ar = ar?.Trim();
        en = en?.Trim();

        if (string.IsNullOrEmpty(ar) || string.IsNullOrEmpty(en))
        {
            return new Error("LOCALIZED_TEXT_REQUIRED", "Arabic and English are both required.", ErrorType.Validation);
        }

        if (ar.Length > maxLength || en.Length > maxLength)
        {
            return new Error("LOCALIZED_TEXT_TOO_LONG", $"Text must be at most {maxLength} characters.", ErrorType.Validation);
        }

        return new LocalizedText(ar, en);
    }
}
