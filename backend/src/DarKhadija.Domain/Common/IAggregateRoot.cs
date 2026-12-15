using System.Diagnostics.CodeAnalysis;

namespace DarKhadija.Domain.Common;

/// <summary>Only aggregate roots are loaded and saved directly.</summary>
[SuppressMessage("Design", "CA1040:Avoid empty interfaces", Justification = "Marker, per data-model.md.")]
public interface IAggregateRoot;
