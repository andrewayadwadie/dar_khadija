namespace DarKhadija.Application.Abstractions;

/// <summary>One page of a list, as described in docs/06-api-contract.md.</summary>
public sealed record PagedList<T>(IReadOnlyList<T> Items, int Page, int PageSize, int Total);
