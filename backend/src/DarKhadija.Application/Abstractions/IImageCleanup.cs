namespace DarKhadija.Application.Abstractions;

/// <summary>
/// Deletes the stored files of pictures taken off, after the request, so a slow storage never holds up a save.
/// Paths queued when the API stops are left behind, which costs storage and nothing else.
/// </summary>
public interface IImageCleanup
{
    void Queue(IReadOnlyCollection<string> paths);
}
