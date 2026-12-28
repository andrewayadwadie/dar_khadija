using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.Orders;
using DarKhadija.Infrastructure.Persistence.Conventions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DarKhadija.Infrastructure.Persistence.Configurations;

internal sealed class OrderNotificationConfiguration : IEntityTypeConfiguration<OrderNotification>
{
    public void Configure(EntityTypeBuilder<OrderNotification> builder)
    {
        builder.Property(row => row.ProviderId).HasMaxLength(OrderNotification.MaxProviderIdLength).IsUnicode(false);
        builder.HasOne<Order>().WithMany().HasForeignKey(row => row.OrderId).OnDelete(DeleteBehavior.Restrict);

        // One change sends one message (FR-001).
        builder.HasIndex(row => new { row.OrderId, row.Type }).IsUnique();
        builder.HasIndex(row => row.ProviderId).HasFilter("ProviderId IS NOT NULL");

        builder.ToTable("OrderNotifications", table =>
        {
            table.HasCheckConstraint(
                "CK_OrderNotifications_Failure", "(State = 5 AND Failure IS NOT NULL) OR (State <> 5 AND Failure IS NULL)");
            table.HasCheckConstraint("CK_OrderNotifications_Sent", "State NOT IN (3, 4) OR SentAt IS NOT NULL");
        });
    }
}

internal sealed class BackInStockAlertConfiguration : IEntityTypeConfiguration<BackInStockAlert>
{
    public void Configure(EntityTypeBuilder<BackInStockAlert> builder)
    {
        builder.Property(row => row.Locale).HasConversion<LanguageConverter>().HasMaxLength(2).IsUnicode(false);
        builder.Property(row => row.ProviderId).HasMaxLength(BackInStockAlert.MaxProviderIdLength).IsUnicode(false);
        builder.HasOne<ProductVariant>().WithMany().HasForeignKey(row => row.VariantId).OnDelete(DeleteBehavior.Restrict);

        // Asking twice is waiting once. Open, Due and Sending, see BackInStockAlert.WaitingStates.
        builder.HasIndex(row => new { row.VariantId, row.Phone }).IsUnique().HasFilter("State IN (1, 2, 3)");
        builder.HasIndex(row => row.VariantId).HasFilter("State = 1"); // The job asks every minute.
        builder.HasIndex(row => row.Phone);
        builder.HasIndex(row => row.ProviderId).HasFilter("ProviderId IS NOT NULL");

        builder.ToTable("BackInStockAlerts");
    }
}
