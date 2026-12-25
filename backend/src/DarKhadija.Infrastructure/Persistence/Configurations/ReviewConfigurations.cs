using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Reviews;
using DarKhadija.Infrastructure.Persistence.Conventions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DarKhadija.Infrastructure.Persistence.Configurations;

internal sealed class ReviewConfiguration : IEntityTypeConfiguration<Review>
{
    /// <summary>The numbers that guests' reviews are signed with. One that was drawn and not used leaves a gap.</summary>
    public const string GuestNumbers = "ReviewGuestNumbers";

    public void Configure(EntityTypeBuilder<Review> builder)
    {
        builder.Metadata.Model.AddSequence(GuestNumbers).Type = typeof(int);

        builder.Property(review => review.GuestKey).HasConversion<GuestKeyConverter>().HasMaxLength(GuestKey.Length).IsFixedLength();
        builder.Property(review => review.DisplayName).HasMaxLength(ReviewName.MaxLength);
        builder.Property(review => review.Comment).HasMaxLength(ReviewComment.MaxLength);
        builder.Property(review => review.InternalNote).HasMaxLength(Review.MaxNoteLength);

        // Products and customers are never removed from the database.
        builder.HasOne<Product>().WithMany().HasForeignKey(review => review.ProductId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Customer>().WithMany().HasForeignKey(review => review.CustomerId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<AdminUser>().WithMany().HasForeignKey(review => review.ModeratedByAdminId).OnDelete(DeleteBehavior.Restrict);

        // One review per shopper and product (FR-008).
        builder.HasIndex(review => new { review.ProductId, review.CustomerId }).IsUnique().HasFilter("CustomerId IS NOT NULL");
        builder.HasIndex(review => new { review.ProductId, review.GuestKey }).IsUnique().HasFilter("GuestKey IS NOT NULL");

        // The stars of one product are counted from here alone. In a database without snapshot reads (EF Core turns them
        // on in those it creates), reading other products' rows would also wait for whoever is rating them at that moment.
        builder.HasIndex(review => review.ProductId).IncludeProperties(review => new { review.Rating, review.Status });

        // The inbox and what the shop shows, newest first.
        builder.HasIndex(review => new { review.Status, review.SentAt, review.Id }).IsDescending(false, true, true)
            .IncludeProperties(review => new { review.ProductId, review.Rating, review.FeaturedAt });
        builder.HasIndex(review => new { review.CustomerId, review.SentAt }).IsDescending(false, true).HasFilter("CustomerId IS NOT NULL");
        builder.HasIndex(review => review.GuestKey).HasFilter("GuestKey IS NOT NULL");

        builder.ToTable(table =>
        {
            table.HasCheckConstraint("CK_Reviews_Rating", "Rating >= 1 AND Rating <= 5");
            table.HasCheckConstraint("CK_Reviews_Pending", "Status <> 1 OR Comment IS NOT NULL");
            table.HasCheckConstraint("CK_Reviews_Featured", "FeaturedAt IS NULL OR (Status = 2 AND Comment IS NOT NULL)");

            // The last case is what a deleted account leaves behind.
            table.HasCheckConstraint(
                "CK_Reviews_Owner",
                "(CustomerId IS NOT NULL AND GuestKey IS NULL) OR (CustomerId IS NULL AND GuestKey IS NOT NULL)"
                + " OR (CustomerId IS NULL AND GuestKey IS NULL AND DisplayName IS NULL AND GuestNumber IS NULL"
                + " AND Comment IS NULL AND InternalNote IS NULL)");
            table.HasCheckConstraint("CK_Reviews_Name", "DisplayName IS NULL OR GuestNumber IS NULL");
        });
    }
}

internal sealed class ProductRatingConfiguration : IEntityTypeConfiguration<ProductRating>
{
    public void Configure(EntityTypeBuilder<ProductRating> builder)
    {
        builder.HasKey(rating => rating.ProductId);
        builder.Property(rating => rating.ProductId).ValueGeneratedNever();
        builder.Property(rating => rating.Average).HasPrecision(3, 2);
        builder.ToTable(table => table.HasCheckConstraint(
            "CK_ProductRatings_Count",
            "Count = Star1 + Star2 + Star3 + Star4 + Star5"
            + " AND ((Count = 0 AND Average = 0) OR (Count > 0 AND Average >= 1 AND Average <= 5))"));
    }
}
