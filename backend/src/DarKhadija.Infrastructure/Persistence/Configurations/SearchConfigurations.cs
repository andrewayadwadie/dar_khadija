using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DarKhadija.Infrastructure.Persistence.Configurations;

/// <summary>Normalised texts are compared as they are: SQL Server must not fold letters its own way.</summary>
internal static class SearchCollation
{
    public const string Exact = "Latin1_General_100_BIN2";
}

internal sealed class SearchLogConfiguration : IEntityTypeConfiguration<SearchLog>
{
    public void Configure(EntityTypeBuilder<SearchLog> builder)
    {
        builder.ToTable("SearchLogs");
        builder.Property(log => log.Query).HasMaxLength(SearchPhrase.MaxLength);
        builder.Property(log => log.NormalizedQuery).HasMaxLength(SearchPhrase.MaxLength).UseCollation(SearchCollation.Exact);
        builder.Property(log => log.Locale).HasConversion(
            language => language == Language.En ? "en" : "ar",
            code => code == "en" ? Language.En : Language.Ar)
            .HasMaxLength(2).IsUnicode(false);
        builder.HasIndex(log => new { log.CreatedAt, log.NormalizedQuery }).IncludeProperties(log => log.ResultCount);
    }
}

internal sealed class PopularSearchConfiguration : IEntityTypeConfiguration<PopularSearch>
{
    public void Configure(EntityTypeBuilder<PopularSearch> builder)
    {
        builder.ToTable("PopularSearches");
        builder.ComplexProperty(popular => popular.Text, text => text.HasMaxLength(PopularSearch.MaxLength));
    }
}

internal sealed class SynonymGroupConfiguration : IEntityTypeConfiguration<SynonymGroup>
{
    public void Configure(EntityTypeBuilder<SynonymGroup> builder)
    {
        builder.ToTable("SynonymGroups");
        builder.HasMany(group => group.Words).WithOne().HasForeignKey(word => word.GroupId).OnDelete(DeleteBehavior.Cascade);
        builder.Navigation(group => group.Words).AutoInclude();
    }
}

internal sealed class SearchSynonymConfiguration : IEntityTypeConfiguration<SearchSynonym>
{
    public void Configure(EntityTypeBuilder<SearchSynonym> builder)
    {
        builder.ToTable("SearchSynonyms");
        builder.Property(word => word.Word).HasMaxLength(ProductSearchTerm.MaxLength);
        builder.Property(word => word.NormalizedWord).HasMaxLength(ProductSearchTerm.MaxLength).UseCollation(SearchCollation.Exact);
        builder.HasIndex(word => word.NormalizedWord).IsUnique();
    }
}
