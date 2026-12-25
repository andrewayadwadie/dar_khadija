using System.Text.Json;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Catalog.Lookups;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.Search;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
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

internal sealed class CategoryConfiguration : IEntityTypeConfiguration<Category>
{
    public void Configure(EntityTypeBuilder<Category> builder)
    {
        builder.ComplexProperty(category => category.Name, text => text.HasMaxLength(Category.MaxNameLength));
        builder.ComplexProperty(category => category.Description, text => text.HasMaxLength(Category.MaxDescriptionLength));
        builder.ComplexProperty(category => category.SeoTitle, text => text.HasMaxLength(Category.MaxSeoTitleLength));
        builder.ComplexProperty(category => category.SeoDescription, text => text.HasMaxLength(Category.MaxSeoDescriptionLength));
        builder.HasOne<Category>().WithMany().HasForeignKey(category => category.ParentId).OnDelete(DeleteBehavior.Restrict);

        // A deleted category gives its slug back.
        builder.HasIndex(category => category.Slug).IsUnique().HasFilter("[IsDeleted] = 0");
        builder.HasIndex(category => new { category.ParentId, category.DisplayOrder });
        builder.ToTable(table => table.HasCheckConstraint(
            "CK_Categories_HomeProductsCount",
            $"HomeProductsCount BETWEEN {Category.MinHomeProductsCount} AND {Category.MaxHomeProductsCount}"));
    }
}

internal sealed class ProductConfiguration : IEntityTypeConfiguration<Product>
{
    public void Configure(EntityTypeBuilder<Product> builder)
    {
        builder.Property(product => product.NameAr).HasMaxLength(Product.MaxNameLength);
        builder.Property(product => product.NameEn).HasMaxLength(Product.MaxNameLength);
        builder.Property(product => product.ShortDescriptionAr).HasMaxLength(Product.MaxShortDescriptionLength);
        builder.Property(product => product.ShortDescriptionEn).HasMaxLength(Product.MaxShortDescriptionLength);
        builder.Property(product => product.CareAr).HasMaxLength(Product.MaxCareLength);
        builder.Property(product => product.CareEn).HasMaxLength(Product.MaxCareLength);
        builder.Property(product => product.ModelInfoAr).HasMaxLength(Product.MaxModelInfoLength);
        builder.Property(product => product.ModelInfoEn).HasMaxLength(Product.MaxModelInfoLength);
        builder.Property(product => product.SearchKeywordsAr).HasMaxLength(Product.MaxKeywordsLength);
        builder.Property(product => product.SearchKeywordsEn).HasMaxLength(Product.MaxKeywordsLength);
        builder.Property(product => product.SeoTitleAr).HasMaxLength(Product.MaxSeoTitleLength);
        builder.Property(product => product.SeoTitleEn).HasMaxLength(Product.MaxSeoTitleLength);
        builder.Property(product => product.SeoDescriptionAr).HasMaxLength(Product.MaxSeoDescriptionLength);
        builder.Property(product => product.SeoDescriptionEn).HasMaxLength(Product.MaxSeoDescriptionLength);
        builder.Property(product => product.SearchText).HasMaxLength(Domain.Catalog.Services.SearchTextBuilder.MaxLength);
        builder.Property(product => product.SearchNameAr).HasMaxLength(Product.MaxSearchNameLength);
        builder.Property(product => product.SearchNameEn).HasMaxLength(Product.MaxSearchNameLength);

        builder.HasOne<Category>().WithMany().HasForeignKey(product => product.CategoryId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<ProductType>().WithMany().HasForeignKey(product => product.ProductTypeId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<AgeGroup>().WithMany().HasForeignKey(product => product.AgeGroupId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Material>().WithMany().HasForeignKey(product => product.MaterialId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Fit>().WithMany().HasForeignKey(product => product.FitId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Season>().WithMany().HasForeignKey(product => product.SeasonId).OnDelete(DeleteBehavior.Restrict);

        // Every product has its row, so reading it is a plain join.
        builder.HasOne(product => product.Rating).WithOne().HasForeignKey<ProductRating>(rating => rating.ProductId).OnDelete(DeleteBehavior.Restrict);
        builder.Navigation(product => product.Rating).IsRequired();

        builder.HasMany(product => product.Variants).WithOne().HasForeignKey(variant => variant.ProductId).OnDelete(DeleteBehavior.Cascade);
        builder.Navigation(product => product.Variants).UsePropertyAccessMode(PropertyAccessMode.Field);
        builder.HasMany(product => product.Images).WithOne().HasForeignKey(image => image.ProductId).OnDelete(DeleteBehavior.Cascade);
        builder.Navigation(product => product.Images).HasField("_images").UsePropertyAccessMode(PropertyAccessMode.Field);
        builder.HasMany<ProductTag>("_tags").WithOne().HasForeignKey(tag => tag.ProductId).OnDelete(DeleteBehavior.Cascade);
        builder.HasMany<ProductSearchTerm>("_searchTerms").WithOne().HasForeignKey(term => term.ProductId).OnDelete(DeleteBehavior.Cascade);
        builder.HasMany<ProductOccasion>("_occasions").WithOne().HasForeignKey(occasion => occasion.ProductId).OnDelete(DeleteBehavior.Cascade);
        builder.Ignore(product => product.TagIds);
        builder.Ignore(product => product.OccasionIds);

        // A deleted product gives its slug back.
        builder.HasIndex(product => product.Slug).IsUnique().HasFilter("[IsDeleted] = 0");
        builder.HasIndex(product => new { product.CategoryId, product.Status, product.DisplayOrder });
        builder.HasIndex(product => new { product.IsBestSeller, product.BestSellerOrder });
        builder.HasIndex(product => product.Price);
        builder.HasIndex(product => product.PublishedAt);
        builder.HasIndex(product => product.SoldCount);
        builder.ToTable(table =>
        {
            table.HasCheckConstraint("CK_Products_Price", "Price >= 0");
            table.HasCheckConstraint("CK_Products_WeightGrams", $"WeightGrams IS NULL OR WeightGrams BETWEEN 1 AND {Product.MaxWeightGrams}");
        });
    }
}

internal sealed class ProductVariantConfiguration : IEntityTypeConfiguration<ProductVariant>
{
    public void Configure(EntityTypeBuilder<ProductVariant> builder)
    {
        builder.Property(variant => variant.Sku).HasMaxLength(ProductVariant.MaxSkuLength).IsUnicode(false);
        builder.HasOne<Color>().WithMany().HasForeignKey(variant => variant.ColorId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Size>().WithMany().HasForeignKey(variant => variant.SizeId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(variant => variant.Movements).WithOne().HasForeignKey(movement => movement.VariantId).OnDelete(DeleteBehavior.Restrict);
        builder.Navigation(variant => variant.Movements).UsePropertyAccessMode(PropertyAccessMode.Field);

        // Made after the first save from the product id, so briefly empty.
        builder.HasIndex(variant => variant.Sku).IsUnique().HasFilter("[Sku] IS NOT NULL");
        // SQL Server counts NULLs as equal here, so each colour-only or size-only row is unique too.
        // With what "in stock" asks, so that filters and their counts never read the rows themselves (008 SC-003).
        builder.HasIndex(variant => new { variant.ProductId, variant.ColorId, variant.SizeId }).IsUnique().HasFilter(null)
            .IncludeProperties(variant => new { variant.IsActive, variant.IsRetired, variant.StockQuantity });
        builder.ToTable(table => table.HasCheckConstraint("CK_ProductVariants_StockQuantity", "StockQuantity >= 0"));
    }
}

internal sealed class ProductImageConfiguration : IEntityTypeConfiguration<ProductImage>
{
    public void Configure(EntityTypeBuilder<ProductImage> builder)
    {
        builder.Property(image => image.StorageKey).HasMaxLength(ProductImage.MaxStorageKeyLength).IsUnicode(false);
        builder.Property(image => image.Url).HasMaxLength(Domain.ValueObjects.WebAddress.MaxLength).IsUnicode(false);
        builder.Property(image => image.Widths).HasMaxLength(50).IsUnicode(false);
        builder.Property(image => image.Lqip).HasMaxLength(ProductImage.MaxLqipLength).IsUnicode(false);
        builder.Property(image => image.AltAr).HasMaxLength(ProductImage.MaxAltLength);
        builder.Property(image => image.AltEn).HasMaxLength(ProductImage.MaxAltLength);
        builder.HasOne<Color>().WithMany().HasForeignKey(image => image.ColorId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(image => new { image.ProductId, image.DisplayOrder });
    }
}

internal sealed class ProductTagConfiguration : IEntityTypeConfiguration<ProductTag>
{
    public void Configure(EntityTypeBuilder<ProductTag> builder)
    {
        builder.ToTable("ProductTags");
        builder.HasKey(tag => new { tag.ProductId, tag.TagId });
        builder.HasOne<Tag>().WithMany().HasForeignKey(tag => tag.TagId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class ProductOccasionConfiguration : IEntityTypeConfiguration<ProductOccasion>
{
    public void Configure(EntityTypeBuilder<ProductOccasion> builder)
    {
        builder.ToTable("ProductOccasions");
        builder.HasKey(occasion => new { occasion.ProductId, occasion.OccasionId });
        builder.HasOne<Occasion>().WithMany().HasForeignKey(occasion => occasion.OccasionId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class ProductSearchTermConfiguration : IEntityTypeConfiguration<ProductSearchTerm>
{
    public void Configure(EntityTypeBuilder<ProductSearchTerm> builder)
    {
        builder.ToTable("ProductSearchTerms");
        builder.HasKey(term => new { term.ProductId, term.Term });

        // Words are already normalised, so letters are compared as they are: SQL Server must not fold them its own way.
        builder.Property(term => term.Term).HasMaxLength(ProductSearchTerm.MaxLength).UseCollation("Latin1_General_100_BIN2");
        builder.HasIndex(term => term.Term).IncludeProperties(term => new { term.ProductId, term.Source });
    }
}

internal sealed class StockMovementConfiguration : IEntityTypeConfiguration<StockMovement>
{
    public void Configure(EntityTypeBuilder<StockMovement> builder)
    {
        builder.Property(movement => movement.Note).HasMaxLength(StockMovement.MaxNoteLength);
        builder.HasIndex(movement => new { movement.VariantId, movement.Id });
        builder.HasOne<Order>().WithMany().HasForeignKey(movement => movement.OrderId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class SizeGuideConfiguration : IEntityTypeConfiguration<SizeGuide>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public void Configure(EntityTypeBuilder<SizeGuide> builder)
    {
        builder.ComplexProperty(guide => guide.Title, text => text.HasMaxLength(SizeGuide.MaxTitleLength));
        builder.Property(guide => guide.Table)
            .HasColumnName("TableJson")
            .HasConversion(
                table => Write(table),
                json => Read(json),
                new ValueComparer<SizeGuideTable>((left, right) => Write(left!) == Write(right!), table => Write(table).GetHashCode(StringComparison.Ordinal), table => table));
        builder.Property(guide => guide.NotesAr).HasMaxLength(SizeGuide.MaxNotesLength);
        builder.Property(guide => guide.NotesEn).HasMaxLength(SizeGuide.MaxNotesLength);

        // A deleted category is only marked, so its guide stays until the category's delete removes it.
        builder.HasOne<Category>().WithMany().HasForeignKey(guide => guide.CategoryId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<ProductType>().WithMany().HasForeignKey(guide => guide.ProductTypeId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(guide => guide.CategoryId).IsUnique().HasFilter("[CategoryId] IS NOT NULL");
        builder.HasIndex(guide => guide.ProductTypeId).IsUnique().HasFilter("[ProductTypeId] IS NOT NULL");
        builder.ToTable(table => table.HasCheckConstraint(
            "CK_SizeGuides_OneTarget", "([CategoryId] IS NULL AND [ProductTypeId] IS NOT NULL) OR ([CategoryId] IS NOT NULL AND [ProductTypeId] IS NULL)"));
    }

    private sealed record StoredTable(IReadOnlyList<SizeGuideColumn> Columns, IReadOnlyList<IReadOnlyList<string>> Rows);

    private static string Write(SizeGuideTable table) => JsonSerializer.Serialize(new StoredTable(table.Columns, table.Rows), Json);

    private static SizeGuideTable Read(string json)
    {
        var stored = JsonSerializer.Deserialize<StoredTable>(json, Json)!;
        return SizeGuideTable.Restore(stored.Columns, stored.Rows);
    }
}
