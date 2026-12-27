using DarKhadija.Application.Abstractions;
using DarKhadija.Infrastructure.Outbox;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DarKhadija.Infrastructure.Persistence.Configurations;

internal sealed class OutboxConfiguration : IEntityTypeConfiguration<OutboxMessage>
{
    public void Configure(EntityTypeBuilder<OutboxMessage> builder)
    {
        builder.Property(row => row.Type).HasMaxLength(OutboxMessage.MaxTypeLength).IsUnicode(false);
        builder.Property(row => row.Payload).HasMaxLength(OutboxMessage.MaxPayloadLength);

        builder.Property(row => row.Lane).HasDefaultValue(OutboxLane.Prompt).HasSentinel(default(OutboxLane));

        // Asked every few seconds, and nearly always empty.
        builder.HasIndex(row => new { row.Lane, row.NextTryAt }).HasFilter("ProcessedAt IS NULL AND FailedAt IS NULL");

        builder.ToTable("OutboxMessages", table => table.HasCheckConstraint(
            "CK_OutboxMessages_Ended", "ProcessedAt IS NULL OR FailedAt IS NULL"));
    }
}
