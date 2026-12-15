namespace DarKhadija.Application.Abstractions;

public interface IClock
{
    DateTime UtcNow { get; }
}
