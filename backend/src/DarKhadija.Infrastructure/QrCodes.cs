using DarKhadija.Application.Abstractions;
using QRCoder;

namespace DarKhadija.Infrastructure;

internal sealed class QrCodes : IQrCodes
{
    private const int PixelsPerModule = 8;

    public string PngDataUrl(string value)
    {
        using var data = QRCodeGenerator.GenerateQrCode(value, QRCodeGenerator.ECCLevel.M);
        using var image = new PngByteQRCode(data);
        return $"data:image/png;base64,{Convert.ToBase64String(image.GetGraphic(PixelsPerModule))}";
    }
}
