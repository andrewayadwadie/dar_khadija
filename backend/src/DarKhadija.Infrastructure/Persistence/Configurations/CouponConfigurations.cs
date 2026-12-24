using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Promotions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DarKhadija.Infrastructure.Persistence.Configurations;

internal sealed class CouponConfiguration : IEntityTypeConfiguration<Coupon>
{
    /// <summary>Room for 200 ids of ten digits each.</summary>
    private const int IdListLength = 4000;

    public void Configure(EntityTypeBuilder<Coupon> builder)
    {
        builder.Property(coupon => coupon.Name).HasMaxLength(Coupon.MaxNameLength);
        builder.Property(coupon => coupon.Code).HasMaxLength(CouponCode.MaxLength);
        builder.Property(coupon => coupon.CodePrefix).HasMaxLength(CouponCode.MaxPrefixLength);
        builder.ComplexProperty(coupon => coupon.Title, text => text.HasMaxLength(Coupon.MaxTitleLength));
        builder.ComplexProperty(coupon => coupon.Description, text => text.HasMaxLength(Coupon.MaxDescriptionLength));
        builder.Property(coupon => coupon.Value).HasPrecision(18, 2);
        builder.Property(coupon => coupon.MaxDiscount).HasPrecision(18, 2);
        builder.Property(coupon => coupon.MinSubtotal).HasPrecision(18, 2);

        // Without keys to what they name: something that was deleted since is ignored (012, plan.md, Data).
        builder.PrimitiveCollection(coupon => coupon.CategoryIds).HasMaxLength(IdListLength).IsUnicode(false);
        builder.PrimitiveCollection(coupon => coupon.ProductIds).HasMaxLength(IdListLength).IsUnicode(false);
        builder.PrimitiveCollection(coupon => coupon.ExcludedProductIds).HasMaxLength(IdListLength).IsUnicode(false);

        builder.HasMany(coupon => coupon.Codes).WithOne().HasForeignKey(code => code.CouponId);
        builder.HasMany(coupon => coupon.Customers).WithOne().HasForeignKey(customer => customer.CouponId);
        builder.Navigation(coupon => coupon.Codes).UsePropertyAccessMode(PropertyAccessMode.Field);
        builder.Navigation(coupon => coupon.Customers).UsePropertyAccessMode(PropertyAccessMode.Field);

        // A comparison with a missing value is not false but unknown, and a check lets that pass, so each is asked for.
        builder.ToTable(table =>
        {
            table.HasCheckConstraint(
                "CK_Coupons_Value",
                "(Type = 1 AND Value IS NOT NULL AND Value >= 1 AND Value <= 100)"
                + " OR (Type = 2 AND Value IS NOT NULL AND Value > 0 AND MaxDiscount IS NULL)"
                + " OR (Type = 3 AND Value IS NULL AND MaxDiscount IS NULL)");
            table.HasCheckConstraint("CK_Coupons_Dates", "EndsAt IS NULL OR EndsAt > StartsAt");
            table.HasCheckConstraint(
                "CK_Coupons_Codes",
                "(Code IS NOT NULL AND CodePrefix IS NULL AND CodesCount = 1)"
                + " OR (Code IS NULL AND CodePrefix IS NOT NULL AND CodesCount >= 1 AND CodesCount <= 1000 AND UsageLimit IS NULL)");
        });
    }
}

internal sealed class CouponCodeConfiguration : IEntityTypeConfiguration<CouponCode>
{
    public void Configure(EntityTypeBuilder<CouponCode> builder)
    {
        builder.Property(code => code.Code).HasMaxLength(CouponCode.MaxLength);

        // Over all coupons and batches. ExceptionTranslator knows it by its name.
        builder.HasIndex(code => code.Code).IsUnique();
    }
}

internal sealed class CouponCustomerConfiguration : IEntityTypeConfiguration<CouponCustomer>
{
    public void Configure(EntityTypeBuilder<CouponCustomer> builder)
    {
        builder.HasKey(chosen => new { chosen.CouponId, chosen.CustomerId });
        builder.HasOne<Customer>().WithMany().HasForeignKey(chosen => chosen.CustomerId);
    }
}
