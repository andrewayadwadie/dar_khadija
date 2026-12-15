using DarKhadija.Application.Abstractions;

namespace DarKhadija.Infrastructure;

internal sealed class SystemClock : IClock
{
    public DateTime UtcNow => DateTime.UtcNow;
}
