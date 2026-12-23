using DarKhadija.Domain.Auditing;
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

/// <summary>Something whose every change must appear in the audit log.</summary>
public sealed class Ribbon : AuditableEntity<int>, IAudited, ISoftDelete
{
    public required LocalizedText Name { get; set; }

    public required Money Price { get; set; }

    [NotAudited]
    public string Secret { get; set; } = "";

    public bool IsDeleted { get; private set; }
}

/// <summary>Something customers and admins both change, with a line that is personal.</summary>
public sealed class Parcel : AuditableEntity<int>, IAuditedForAdmins
{
    public int Weight { get; set; }

    [AuditedWithoutValue]
    public string? Street { get; set; }
}

/// <summary>The real context plus three test tables.</summary>
public sealed class TestDbContext(DbContextOptions<TestDbContext> options) : AppDbContext(options)
{
    public DbSet<Gown> Gowns => Set<Gown>();

    public DbSet<Ribbon> Ribbons => Set<Ribbon>();

    public DbSet<Parcel> Parcels => Set<Parcel>();
}
