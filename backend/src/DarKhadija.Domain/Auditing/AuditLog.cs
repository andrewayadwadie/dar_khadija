using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Auditing;

public enum AuditCategory : byte
{
    /// <summary>Data that was created, updated or deleted. Kept forever.</summary>
    Change = 1,

    /// <summary>Passwords, two-factor sign-in and ended sessions. Kept forever.</summary>
    Security = 2,

    /// <summary>Sign-ins, failures, lockouts and sign-outs. Deleted after 12 months.</summary>
    SignIn = 3,
}

/// <summary>Append-only: entries are never updated, and only old sign-in entries are deleted.</summary>
public sealed class AuditLog : Entity<long>
{
    public const int SignInRetentionMonths = 12;

    private AuditLog()
    {
    }

    public AuditLog(
        AuditCategory category, string action, string entityType, string? entityId,
        int? adminUserId, string? ip, DateTime createdAt, string? changesJson = null)
    {
        Category = category;
        Action = action;
        EntityType = entityType;
        EntityId = entityId;
        AdminUserId = adminUserId;
        Ip = ip;
        CreatedAt = createdAt;
        ChangesJson = changesJson;
    }

    /// <summary>Who did it. Null for an unknown email or a command run on the server.</summary>
    public int? AdminUserId { get; private set; }

    public AuditCategory Category { get; private set; }

    public string Action { get; private set; } = "";

    public string EntityType { get; private set; } = "";

    public string? EntityId { get; private set; }

    /// <summary>{ "field": { "old": …, "new": … } }, or { "field": {} } for one that is personal.</summary>
    public string? ChangesJson { get; private set; }

    public string? Ip { get; private set; }

    public DateTime CreatedAt { get; private set; }
}
