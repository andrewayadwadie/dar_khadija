using System.Linq.Expressions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Microsoft.EntityFrameworkCore.Metadata.Conventions;

namespace DarKhadija.Infrastructure.Persistence.Conventions;

/// <summary>Applies data-model.md to every entity, so features do not repeat it.</summary>
internal sealed class DomainModelConvention : IModelFinalizingConvention
{
    public const string SoftDeleteFilter = "SoftDelete";

    private const string RowVersion = nameof(RowVersion);

    public void ProcessModelFinalizing(
        IConventionModelBuilder modelBuilder, IConventionContext<IConventionModelBuilder> context)
    {
        foreach (var entityType in modelBuilder.Metadata.GetEntityTypes())
        {
            HideDeletedRows(entityType);
            UseRowVersionForConflicts(entityType);
            NameLocalizedColumns(entityType);
        }
    }

    private static void HideDeletedRows(IConventionEntityType entityType)
    {
        if (entityType.BaseType is not null || !typeof(ISoftDelete).IsAssignableFrom(entityType.ClrType))
        {
            return;
        }

        var row = Expression.Parameter(entityType.ClrType, "row");
        var isVisible = Expression.Not(Expression.Property(row, nameof(ISoftDelete.IsDeleted)));
        entityType.Builder.HasQueryFilter(SoftDeleteFilter, Expression.Lambda(isVisible, row));
    }

    private static void UseRowVersionForConflicts(IConventionEntityType entityType)
    {
        if (entityType.FindDeclaredProperty(RowVersion) is { } property && property.ClrType == typeof(byte[]))
        {
            property.Builder.ValueGenerated(ValueGenerated.OnAddOrUpdate);
            property.Builder.IsConcurrencyToken(true);
        }
    }

    /// <summary>NameAr and NameEn instead of the default Name_Ar and Name_En.</summary>
    private static void NameLocalizedColumns(IConventionEntityType entityType)
    {
        foreach (var text in entityType.GetDeclaredComplexProperties()
            .Where(property => property.ComplexType.ClrType == typeof(LocalizedText)))
        {
            foreach (var language in text.ComplexType.GetProperties())
            {
                language.Builder.HasColumnName(text.Name + language.Name);
            }
        }
    }
}
