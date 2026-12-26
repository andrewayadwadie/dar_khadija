using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Catalog.Lookups;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Persistence.Conventions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DarKhadija.Infrastructure.Persistence.Configurations;

internal sealed class OrderConfiguration : IEntityTypeConfiguration<Order>
{
    public void Configure(EntityTypeBuilder<Order> builder)
    {
        builder.Property(order => order.Number).HasMaxLength(OrderNumber.Length).IsUnicode(false);
        builder.Property(order => order.Subtotal).HasPrecision(18, 2);
        builder.Property(order => order.ShippingFee).HasPrecision(18, 2);
        builder.Property(order => order.CouponCode).HasMaxLength(CouponCode.MaxLength);
        builder.Property(order => order.CouponValue).HasPrecision(18, 2);
        builder.Property(order => order.Discount).HasPrecision(18, 2);
        builder.Property(order => order.ShippingDiscount).HasPrecision(18, 2);
        builder.Property(order => order.Total).HasPrecision(18, 2);
        builder.Property(order => order.AmountToCollect).HasPrecision(18, 2);

        builder.Property(order => order.RecipientName).HasMaxLength(CustomerDetails.MaxNameLength);
        builder.Property(order => order.RecipientPhone).HasColumnName("RecipientPhoneE164");
        builder.ComplexProperty(order => order.GovernorateName, text => text.HasMaxLength(Governorate.MaxNameLength));
        builder.Property(order => order.City).HasMaxLength(AddressDetails.MaxPlaceLength);
        builder.Property(order => order.Area).HasMaxLength(AddressDetails.MaxPlaceLength);
        builder.Property(order => order.Street).HasMaxLength(AddressDetails.MaxPlaceLength);
        builder.Property(order => order.Building).HasMaxLength(AddressDetails.MaxNumberLength);
        builder.Property(order => order.Floor).HasMaxLength(AddressDetails.MaxNumberLength);
        builder.Property(order => order.Apartment).HasMaxLength(AddressDetails.MaxNumberLength);
        builder.Property(order => order.Landmark).HasMaxLength(AddressDetails.MaxLandmarkLength);
        builder.Property(order => order.ExtraPhone).HasColumnName("ExtraPhoneE164");
        builder.Property(order => order.SearchName).HasMaxLength(Order.MaxSearchNameLength);
        builder.Property(order => order.CustomerNote).HasMaxLength(Order.MaxCustomerNoteLength);
        builder.Property(order => order.AdminNote).HasMaxLength(Order.MaxAdminNoteLength);
        builder.Property(order => order.Locale).HasConversion<LanguageConverter>().HasMaxLength(2).IsUnicode(false);

        builder.HasOne<Customer>().WithMany().HasForeignKey(order => order.CustomerId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Governorate>().WithMany().HasForeignKey(order => order.GovernorateId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Coupon>().WithMany().HasForeignKey(order => order.CouponId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(order => order.Items).WithOne().HasForeignKey(item => item.OrderId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(order => order.History).WithOne().HasForeignKey(entry => entry.OrderId).OnDelete(DeleteBehavior.Restrict);
        builder.Navigation(order => order.Items).UsePropertyAccessMode(PropertyAccessMode.Field);
        builder.Navigation(order => order.History).UsePropertyAccessMode(PropertyAccessMode.Field);

        builder.HasIndex(order => order.Number).IsUnique();
        builder.HasIndex(order => new { order.CustomerId, order.IdempotencyKey }).IsUnique();
        builder.HasIndex(order => new { order.CustomerId, order.PlacedAt });

        // The figures of the overview and the reports (015) are read from these alone.
        builder.HasIndex(order => new { order.CustomerId, order.Status })
            .IncludeProperties(order => new { order.PlacedAt, order.AmountToCollect, order.ShippingFee });
        builder.HasIndex(order => new { order.Status, order.PlacedAt })
            .IncludeProperties(order => new { order.AmountToCollect, order.ShippingFee });
        builder.HasIndex(order => new { order.Status, order.DeliveredAt })
            .IncludeProperties(order => new { order.AmountToCollect, order.ShippingFee, order.GovernorateId, order.CouponId });
        builder.HasIndex(order => order.PlacedAt).IncludeProperties(order => new { order.Status, order.CancelReason });
        builder.HasIndex(order => order.RecipientPhone);

        // The uses of a coupon are counted from here, for everybody and for one customer.
        builder.HasIndex(order => new { order.CouponId, order.CustomerId }).HasFilter("CouponId IS NOT NULL")
            .IncludeProperties(order => new
            {
                order.Status,
                order.CouponCode,
                order.PlacedAt,
                order.Discount,
                order.ShippingDiscount,
            });

        builder.ToTable(table => table.HasCheckConstraint(
            "CK_Orders_Discount",
            "(CouponId IS NULL AND CouponCode IS NULL AND CouponType IS NULL AND CouponValue IS NULL"
            + " AND Discount = 0 AND ShippingDiscount = 0)"
            + " OR (CouponId IS NOT NULL AND CouponCode IS NOT NULL AND CouponType IS NOT NULL"
            + " AND Discount >= 0 AND Discount <= Subtotal AND ShippingDiscount >= 0)"));

        // Nothing she needs for the delivery is missing, and nothing personal is left after she deleted her account.
        // The note of the staff is emptied then too, but they may write a new one, for example about a later return.
        builder.ToTable(table => table.HasCheckConstraint(
            "CK_Orders_Erased",
            "(ErasedAt IS NULL AND RecipientName IS NOT NULL AND RecipientPhoneE164 IS NOT NULL AND City IS NOT NULL"
            + " AND Street IS NOT NULL AND Building IS NOT NULL AND SearchName IS NOT NULL)"
            + " OR (ErasedAt IS NOT NULL AND RecipientName IS NULL AND RecipientPhoneE164 IS NULL AND City IS NULL AND Area IS NULL"
            + " AND Street IS NULL AND Building IS NULL AND Floor IS NULL AND Apartment IS NULL AND Landmark IS NULL"
            + " AND ExtraPhoneE164 IS NULL AND SearchName IS NULL AND CustomerNote IS NULL)"));
    }
}

internal sealed class OrderItemConfiguration : IEntityTypeConfiguration<OrderItem>
{
    public void Configure(EntityTypeBuilder<OrderItem> builder)
    {
        builder.Property(item => item.Sku).HasMaxLength(ProductVariant.MaxSkuLength).IsUnicode(false);
        builder.ComplexProperty(item => item.ProductName, text => text.HasMaxLength(Product.MaxNameLength));
        builder.Property(item => item.ColorNameAr).HasMaxLength(CatalogLookup.MaxNameLength);
        builder.Property(item => item.ColorNameEn).HasMaxLength(CatalogLookup.MaxNameLength);
        builder.Property(item => item.SizeCode).HasMaxLength(Size.MaxCodeLength);
        builder.Property(item => item.ImageUrl).HasMaxLength(WebAddress.MaxLength).IsUnicode(false);
        builder.Property(item => item.UnitPrice).HasPrecision(18, 2);
        builder.Property(item => item.CompareAtPrice).HasPrecision(18, 2);
        builder.Property(item => item.CostPrice).HasPrecision(18, 2);
        builder.Property(item => item.LineTotal).HasPrecision(18, 2);
        builder.Property(item => item.Discount).HasPrecision(18, 2);
        builder.ToTable(table => table.HasCheckConstraint("CK_OrderItems_Discount", "Discount >= 0 AND Discount <= LineTotal"));
        builder.ToTable(table => table.HasCheckConstraint("CK_OrderItems_Cost", "CostPrice >= 0"));
        builder.HasIndex(item => item.OrderId)
            .IncludeProperties(item => new { item.ProductId, item.Quantity, item.LineTotal, item.Discount, item.ReturnedAt });

        // Deleted products are only marked, and a variant with stock movements is never removed.
        builder.HasOne<Product>().WithMany().HasForeignKey(item => item.ProductId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<ProductVariant>().WithMany().HasForeignKey(item => item.VariantId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class OrderHistoryConfiguration : IEntityTypeConfiguration<OrderHistoryEntry>
{
    public void Configure(EntityTypeBuilder<OrderHistoryEntry> builder)
    {
        builder.ToTable("OrderHistory");
        builder.Property(entry => entry.ChangedFields).HasMaxLength(OrderHistoryEntry.MaxChangedFieldsLength).IsUnicode(false);
        builder.Property(entry => entry.Note).HasMaxLength(OrderHistoryEntry.MaxNoteLength);
        builder.HasIndex(entry => new { entry.OrderId, entry.Id });
        builder.HasOne<AdminUser>().WithMany().HasForeignKey(entry => entry.AdminUserId).OnDelete(DeleteBehavior.Restrict);
    }
}
