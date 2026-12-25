namespace DarKhadija.Application.Abstractions;

/// <summary>The running numbers that guests' reviews are signed with: "Customer 0042" (013, FR-007).</summary>
public interface IGuestNumbers
{
    /// <summary>Never given twice. One that is not used leaves a gap.</summary>
    Task<int> NextAsync(CancellationToken cancellationToken);
}
