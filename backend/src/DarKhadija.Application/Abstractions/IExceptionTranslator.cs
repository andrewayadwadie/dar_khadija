using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Abstractions;

/// <summary>Recognises technical exceptions that mean something to a caller, such as an edit conflict.</summary>
public interface IExceptionTranslator
{
    /// <returns>Null when the exception is not a known failure.</returns>
    Error? Translate(Exception exception);
}
