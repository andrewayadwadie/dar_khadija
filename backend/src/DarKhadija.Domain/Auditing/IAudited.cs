using System.Diagnostics.CodeAnalysis;

namespace DarKhadija.Domain.Auditing;

/// <summary>Every create, update and delete of this entity is written to the audit log.</summary>
[SuppressMessage("Design", "CA1040:Avoid empty interfaces", Justification = "Marker, read by the audit interceptor.")]
public interface IAudited;

/// <summary>
/// Changed by customers as well as admins, such as stock. Only what an admin does is written to the audit log.
/// </summary>
[SuppressMessage("Design", "CA1040:Avoid empty interfaces", Justification = "Marker, read by the audit interceptor.")]
public interface IAuditedForAdmins : IAudited;

/// <summary>
/// Personal: an audit entry names it when it changed and leaves out what it said, because entries are never erased.
/// </summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class AuditedWithoutValueAttribute : Attribute;

/// <summary>Never written to the audit log. A change to only such properties leaves no entry.</summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class NotAuditedAttribute : Attribute;
