namespace DarKhadija.Application.Abstractions;

/// <summary>Tells the storefront that its copy of some data is old.</summary>
public interface IStorefrontRevalidator
{
    /// <summary>
    /// Returns at once and never fails; the call is made and repeated in the background. If it is lost, the
    /// storefront still notices within a minute.
    /// </summary>
    void Queue(IReadOnlyCollection<string> tags);
}
