namespace DarKhadija.Application.Abstractions;

public interface IQrCodes
{
    /// <summary>Renders the value as a PNG data URL.</summary>
    string PngDataUrl(string value);
}
