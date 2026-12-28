namespace DarKhadija.Application.Abstractions;

/// <summary>What the settings of the server connect the shop to, as far as opening it depends on that (016).</summary>
public interface IShopConnections
{
    /// <summary>Codes and messages go to the shop's test mailbox and not through WhatsApp.</summary>
    bool SendsToMailbox { get; }

    /// <summary>Pictures are on the API's own disk and not in R2.</summary>
    bool KeepsPicturesOnServer { get; }
}
