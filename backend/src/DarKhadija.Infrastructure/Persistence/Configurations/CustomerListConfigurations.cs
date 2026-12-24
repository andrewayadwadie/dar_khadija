using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Shopping;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DarKhadija.Infrastructure.Persistence.Configurations;

internal sealed class CartConfiguration : IEntityTypeConfiguration<Cart>
{
    public void Configure(EntityTypeBuilder<Cart> builder)
    {
        builder.ToTable("Carts");
        builder.HasIndex(c => c.CustomerId).IsUnique();

        // No key to the coupon: a code that is gone waits in the bag and says so (012).
        builder.Property(c => c.CouponCode).HasMaxLength(CouponCode.MaxLength);
        builder.HasOne<Customer>().WithOne().HasForeignKey<Cart>(c => c.CustomerId);
    }
}

internal sealed class CartItemConfiguration : IEntityTypeConfiguration<CartItem>
{
    public void Configure(EntityTypeBuilder<CartItem> builder)
    {
        builder.ToTable("CartItems");
        builder.HasIndex(c => new { c.CartId, c.VariantId }).IsUnique();
        builder.HasOne(c => c.Cart).WithMany().HasForeignKey(c => c.CartId);
        builder.Property(c => c.PriceSeen).HasPrecision(18, 2);

        // No key to the variant: a line outlives a variant that is gone, until she removes it (009).
    }
}

internal sealed class FavoriteConfiguration : IEntityTypeConfiguration<Favorite>
{
    public void Configure(EntityTypeBuilder<Favorite> builder)
    {
        builder.ToTable("Favorites");
        builder.HasKey(f => new { f.CustomerId, f.ProductId });
        builder.HasOne<Customer>().WithMany().HasForeignKey(f => f.CustomerId);

        // No key to the product, as for the lines of a bag.
    }
}
