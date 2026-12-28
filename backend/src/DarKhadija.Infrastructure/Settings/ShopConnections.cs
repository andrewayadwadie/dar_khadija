using DarKhadija.Application.Abstractions;
using DarKhadija.Infrastructure.Storage;
using DarKhadija.Infrastructure.WhatsApp;

namespace DarKhadija.Infrastructure.Settings;

internal sealed class ShopConnections(WhatsAppSettings whatsApp, StorageOptions storage) : IShopConnections
{
    public bool SendsToMailbox => whatsApp.Mode is WhatsAppMode.Mailbox;

    public bool KeepsPicturesOnServer => storage.IsLocal;
}
