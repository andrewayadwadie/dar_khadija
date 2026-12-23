using DarKhadija.Domain.Customers;
using DarKhadija.Infrastructure.Persistence.Conventions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DarKhadija.Infrastructure.Persistence.Configurations;

internal sealed class CustomerConfiguration : IEntityTypeConfiguration<Customer>
{
    public void Configure(EntityTypeBuilder<Customer> builder)
    {
        builder.Property(customer => customer.FullName).HasMaxLength(CustomerDetails.MaxNameLength);
        builder.Property(customer => customer.Phone).HasColumnName("PhoneE164");
        builder.HasIndex(customer => customer.Phone).IsUnique().HasFilter("[PhoneE164] IS NOT NULL");
        builder.Property(customer => customer.PreferredLocale).HasConversion<LanguageConverter>().HasMaxLength(2).IsUnicode(false);

        // Nothing personal is missing while she has an account, and nothing is left after she deleted it.
        builder.ToTable(table => table.HasCheckConstraint(
            "CK_Customers_Deleted",
            "(DeletedAt IS NULL AND FullName IS NOT NULL AND PhoneE164 IS NOT NULL AND DateOfBirth IS NOT NULL AND Gender IS NOT NULL)"
            + " OR (DeletedAt IS NOT NULL AND FullName IS NULL AND PhoneE164 IS NULL AND DateOfBirth IS NULL AND Gender IS NULL AND Email IS NULL)"));
    }
}

internal sealed class CustomerRefreshTokenConfiguration : IEntityTypeConfiguration<CustomerRefreshToken>
{
    public void Configure(EntityTypeBuilder<CustomerRefreshToken> builder)
    {
        builder.ConfigureSessionColumns();
        builder.HasOne<Customer>().WithMany().HasForeignKey(token => token.CustomerId).OnDelete(DeleteBehavior.Restrict);
    }
}
