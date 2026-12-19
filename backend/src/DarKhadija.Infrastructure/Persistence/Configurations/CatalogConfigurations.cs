using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Catalog.Lookups;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DarKhadija.Infrastructure.Persistence.Configurations;

internal sealed class SlugRedirectConfiguration : IEntityTypeConfiguration<SlugRedirect>
{
    public void Configure(EntityTypeBuilder<SlugRedirect> builder)
    {
        builder.HasIndex(redirect => new { redirect.Owner, redirect.OldSlug }).IsUnique();
        builder.HasIndex(redirect => new { redirect.Owner, redirect.EntityId });
    }
}

/// <summary>Every named lookup kind: its own table, a slug unique within it, listed in order.</summary>
internal abstract class CatalogLookupConfiguration<T> : IEntityTypeConfiguration<T>
    where T : CatalogLookup
{
    public virtual void Configure(EntityTypeBuilder<T> builder)
    {
        builder.ComplexProperty(lookup => lookup.Name, text => text.HasMaxLength(CatalogLookup.MaxNameLength));
        builder.HasIndex(lookup => lookup.Slug).IsUnique();
        builder.HasIndex(lookup => lookup.DisplayOrder);
    }
}

internal sealed class ProductTypeConfiguration : CatalogLookupConfiguration<ProductType>;

internal sealed class TagConfiguration : CatalogLookupConfiguration<Tag>;

internal sealed class MaterialConfiguration : CatalogLookupConfiguration<Material>;

internal sealed class OccasionConfiguration : CatalogLookupConfiguration<Occasion>;

internal sealed class SeasonConfiguration : CatalogLookupConfiguration<Season>;

internal sealed class FitConfiguration : CatalogLookupConfiguration<Fit>;

internal sealed class AgeGroupConfiguration : CatalogLookupConfiguration<AgeGroup>
{
    public override void Configure(EntityTypeBuilder<AgeGroup> builder)
    {
        base.Configure(builder);
        builder.ToTable(table => table.HasCheckConstraint(
            "CK_AgeGroups_Ages",
            $"(MinAge IS NULL OR MinAge BETWEEN 0 AND {AgeGroup.OldestAge}) AND (MaxAge IS NULL OR MaxAge BETWEEN 0 AND {AgeGroup.OldestAge}) AND (MinAge IS NULL OR MaxAge IS NULL OR MinAge <= MaxAge)"));
    }
}

internal sealed class ColorConfiguration : CatalogLookupConfiguration<Color>
{
    public override void Configure(EntityTypeBuilder<Color> builder)
    {
        base.Configure(builder);
        builder.Property(color => color.Hex).HasMaxLength(Color.HexLength).IsFixedLength().IsUnicode(false);
    }
}

internal sealed class SizeConfiguration : IEntityTypeConfiguration<Size>
{
    public void Configure(EntityTypeBuilder<Size> builder)
    {
        builder.Property(size => size.Code).HasMaxLength(Size.MaxCodeLength).IsUnicode(false);
        builder.HasIndex(size => new { size.Group, size.Code }).IsUnique();
        builder.HasIndex(size => new { size.Group, size.DisplayOrder });
    }
}
