using DarKhadija.Domain.Newsletter;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DarKhadija.Infrastructure.Persistence.Configurations;

internal sealed class NewsletterSubscriberConfiguration : IEntityTypeConfiguration<NewsletterSubscriber>
{
    public void Configure(EntityTypeBuilder<NewsletterSubscriber> builder)
    {
        builder.ToTable("NewsletterSubscribers");
        builder.Property(subscriber => subscriber.Phone).IsUnicode();
        builder.HasIndex(subscriber => subscriber.Phone).IsUnique();
        builder.Property(subscriber => subscriber.Locale).HasConversion(
            language => language == Language.En ? "en" : "ar",
            code => code == "en" ? Language.En : Language.Ar)
            .HasMaxLength(2).IsUnicode(false);
    }
}
