using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Settings;
using DarKhadija.Infrastructure.Persistence.Conventions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DarKhadija.Infrastructure.Persistence.Configurations;

internal sealed class CustomerConfiguration : IEntityTypeConfiguration<Customer>
{
    public void Configure(EntityTypeBuilder<Customer> builder)
    {
        builder.Property(customer => customer.FullName).HasMaxLength(CustomerDetails.MaxNameLength);
        builder.Property(customer => customer.SearchName).HasMaxLength(Customer.MaxSearchNameLength);
        builder.Property(customer => customer.Phone).HasColumnName("PhoneE164");
        builder.HasIndex(customer => customer.Phone).IsUnique().HasFilter("[PhoneE164] IS NOT NULL");
        builder.Property(customer => customer.PreferredLocale).HasConversion<LanguageConverter>().HasMaxLength(2).IsUnicode(false);
        builder.Property(customer => customer.BlockReason).HasMaxLength(CustomerBlock.MaxReasonLength);
        builder.HasOne<AdminUser>().WithMany().HasForeignKey(customer => customer.BlockedByAdminId).OnDelete(DeleteBehavior.Restrict);

        // The staff's list, and the new customers of a period.
        builder.HasIndex(customer => new { customer.CreatedAt, customer.Id }).IsDescending();

        builder.ToTable(table => table.HasCheckConstraint(
            "CK_Customers_Blocked",
            "(IsBlocked = 0 AND BlockReason IS NULL AND BlockedAt IS NULL AND BlockedByAdminId IS NULL)"
            + " OR (IsBlocked = 1 AND BlockReason IS NOT NULL AND BlockedAt IS NOT NULL AND BlockedByAdminId IS NOT NULL)"));

        // Nothing personal is missing while she has an account, and nothing is left after she deleted it.
        builder.ToTable(table => table.HasCheckConstraint(
            "CK_Customers_Deleted",
            "(DeletedAt IS NULL AND FullName IS NOT NULL AND PhoneE164 IS NOT NULL AND DateOfBirth IS NOT NULL AND Gender IS NOT NULL)"
            + " OR (DeletedAt IS NOT NULL AND FullName IS NULL AND SearchName IS NULL AND PhoneE164 IS NULL AND DateOfBirth IS NULL AND Gender IS NULL AND Email IS NULL AND BlockReason IS NULL)"));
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

internal sealed class CustomerAddressConfiguration : IEntityTypeConfiguration<CustomerAddress>
{
    public void Configure(EntityTypeBuilder<CustomerAddress> builder)
    {
        builder.Property(address => address.Label).HasMaxLength(AddressDetails.MaxLabelLength);
        builder.Property(address => address.City).HasMaxLength(AddressDetails.MaxPlaceLength);
        builder.Property(address => address.Area).HasMaxLength(AddressDetails.MaxPlaceLength);
        builder.Property(address => address.Street).HasMaxLength(AddressDetails.MaxPlaceLength);
        builder.Property(address => address.Building).HasMaxLength(AddressDetails.MaxNumberLength);
        builder.Property(address => address.Floor).HasMaxLength(AddressDetails.MaxNumberLength);
        builder.Property(address => address.Apartment).HasMaxLength(AddressDetails.MaxNumberLength);
        builder.Property(address => address.Landmark).HasMaxLength(AddressDetails.MaxLandmarkLength);
        builder.Property(address => address.ExtraPhone).HasColumnName("ExtraPhoneE164");

        builder.HasOne<Customer>().WithMany().HasForeignKey(address => address.CustomerId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Governorate>().WithMany().HasForeignKey(address => address.GovernorateId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(address => address.CustomerId);
        builder.HasIndex(address => address.CustomerId, "IX_CustomerAddresses_Default").IsUnique().HasFilter("[IsDefault] = 1");
    }
}
