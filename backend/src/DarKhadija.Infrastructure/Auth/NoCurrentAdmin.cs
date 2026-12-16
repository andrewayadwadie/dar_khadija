using DarKhadija.Application.Abstractions.Auth;

namespace DarKhadija.Infrastructure.Auth;

/// <summary>Used where there are no requests.</summary>
internal sealed class NoCurrentAdmin : ICurrentAdmin
{
    public int? Id => null;

    public Guid? SessionId => null;

    public string? Ip => null;

    public string? UserAgent => null;
}
