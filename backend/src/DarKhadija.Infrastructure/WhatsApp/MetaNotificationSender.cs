using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Notifications;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Infrastructure.WhatsApp;

/// <summary>Messages about orders, and alerts, through Meta (016). It asks once.</summary>
internal sealed class MetaNotificationSender(WhatsAppClient client) : INotificationSender
{
    public Task<SendingAnswer> SendAsync(
        PhoneNumber phone, WhatsAppMessage message, MessageMark mark, CancellationToken cancellationToken) => client.SendAsync(
            WhatsAppClient.OnceHttpClient, phone, message.Template.Name, message.Language, message.Values, message.ButtonValue, mark,
            cancellationToken);
}
