using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.Customers;
using DarKhadija.Infrastructure.Persistence.Conventions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DarKhadija.Infrastructure.Persistence.Configurations;

internal sealed class ContactMessageConfiguration : IEntityTypeConfiguration<ContactMessage>
{
    public void Configure(EntityTypeBuilder<ContactMessage> builder)
    {
        builder.Property(message => message.Name).HasMaxLength(ContactText.MaxNameLength);
        builder.Property(message => message.SearchName).HasMaxLength(ContactMessage.MaxSearchNameLength);
        builder.Property(message => message.OrderNumber).HasMaxLength(ContactText.MaxOrderNumberLength);
        builder.Property(message => message.Message).HasMaxLength(ContactText.MaxMessageLength);
        builder.Property(message => message.InternalNote).HasMaxLength(ContactMessage.MaxNoteLength);
        builder.Property(message => message.Locale).HasConversion<LanguageConverter>().HasMaxLength(2).IsUnicode(false);

        // Customers and admins are never removed from the database.
        builder.HasOne<Customer>().WithMany().HasForeignKey(message => message.CustomerId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<AdminUser>().WithMany().HasForeignKey(message => message.HandledByAdminId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(message => message.Email).WithOne()
            .HasForeignKey<ContactMessageEmail>(email => email.MessageId).OnDelete(DeleteBehavior.Cascade);

        // A sending that is repeated is one message (FR-003).
        builder.HasIndex(message => message.SendKey).IsUnique();

        // The inbox, newest first, by phone, and what goes with an account.
        builder.HasIndex(message => new { message.Status, message.SentAt, message.Id }).IsDescending(false, true, true)
            .IncludeProperties(message => message.Type);
        builder.HasIndex(message => message.Phone);
        builder.HasIndex(message => message.CustomerId).HasFilter("CustomerId IS NOT NULL");

        builder.ToTable("ContactMessages", table => table.HasCheckConstraint(
            "CK_ContactMessages_Handled",
            "(HandledByAdminId IS NULL AND HandledAt IS NULL)"
            + " OR (HandledByAdminId IS NOT NULL AND HandledAt IS NOT NULL AND Status <> 1)"));
    }
}

internal sealed class ContactMessageEmailConfiguration : IEntityTypeConfiguration<ContactMessageEmail>
{
    public void Configure(EntityTypeBuilder<ContactMessageEmail> builder)
    {
        builder.HasKey(email => email.MessageId);
        builder.Property(email => email.MessageId).ValueGeneratedNever();
        builder.ToTable("ContactMessageEmails", table => table.HasCheckConstraint(
            "CK_ContactMessageEmails_Sent", "(State = 2 AND SentAt IS NOT NULL) OR (State <> 2 AND SentAt IS NULL)"));
    }
}
