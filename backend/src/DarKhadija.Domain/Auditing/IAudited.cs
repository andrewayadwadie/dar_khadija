using System.Diagnostics.CodeAnalysis;

namespace DarKhadija.Domain.Auditing;

/// <summary>Every create, update and delete of this entity is written to the audit log.</summary>
[SuppressMessage("Design", "CA1040:Avoid empty interfaces", Justification = "Marker, read by the audit interceptor.")]
public interface IAudited;

/// <summary>Never written to the audit log. A change to only such properties leaves no entry.</summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class NotAuditedAttribute : Attribute;
