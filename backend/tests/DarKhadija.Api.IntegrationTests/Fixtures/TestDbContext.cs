using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>Uses every convention of data-model.md at once.</summary>
public sealed class Gown : AuditableEntity<int>, IAggregateRoot, ISoftDelete
{
    public required LocalizedText Name { get; set; }

    public required Money Price { get; set; }

    public required Slug Slug { get; set; }

    public PhoneNumber? Contact { get; set; }

    public bool IsDeleted { get; private set; }

    public byte[] RowVersion { get; private set; } = [];
}

/// <summary>The real context plus one test table, because 001 has no tables of its own.</summary>
public sealed class TestDbContext(DbContextOptions<TestDbContext> options) : AppDbContext(options)
{
    public DbSet<Gown> Gowns => Set<Gown>();
}
