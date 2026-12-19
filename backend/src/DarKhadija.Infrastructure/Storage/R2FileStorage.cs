using System.Runtime.InteropServices;
using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using DarKhadija.Application.Abstractions;

namespace DarKhadija.Infrastructure.Storage;

/// <summary>Cloudflare R2, through the S3 protocol it shares with Amazon.</summary>
internal sealed class R2FileStorage(StorageOptions options) : IFileStorage, IDisposable
{
    private readonly string _bucket = options.Bucket;

    private readonly AmazonS3Client _client = new(
        new BasicAWSCredentials(options.AccessKey, options.SecretKey),
        new AmazonS3Config
        {
            ServiceURL = options.Endpoint,
            AuthenticationRegion = "auto",
            ForcePathStyle = true,
            // Newer S3 checks that R2 does not know.
            RequestChecksumCalculation = RequestChecksumCalculation.WHEN_REQUIRED,
            ResponseChecksumValidation = ResponseChecksumValidation.WHEN_REQUIRED,
        });

    public async Task SaveAsync(
        string path, ReadOnlyMemory<byte> content, string contentType, CancellationToken cancellationToken)
    {
        using var stream = MemoryMarshal.TryGetArray(content, out var bytes)
            ? new MemoryStream(bytes.Array!, bytes.Offset, bytes.Count, writable: false)
            : new MemoryStream(content.ToArray(), writable: false);
        var request = new PutObjectRequest
        {
            BucketName = _bucket,
            Key = path,
            InputStream = stream,
            AutoCloseStream = false,
            ContentType = contentType,
            UseChunkEncoding = false, // R2 does not accept a body signed in pieces.
            DisablePayloadSigning = options.Endpoint.StartsWith("https://", StringComparison.OrdinalIgnoreCase),
        };

        // Safe forever, because a path is never written twice.
        request.Headers.CacheControl = "public, max-age=31536000, immutable";
        await _client.PutObjectAsync(request, cancellationToken);
    }

    /// <summary>Copied inside the bucket, with its type and cache header.</summary>
    public async Task CopyAsync(string fromPath, string toPath, CancellationToken cancellationToken) =>
        await _client.CopyObjectAsync(new CopyObjectRequest
        {
            SourceBucket = _bucket,
            SourceKey = fromPath,
            DestinationBucket = _bucket,
            DestinationKey = toPath,
            MetadataDirective = S3MetadataDirective.COPY,
        }, cancellationToken);

    public async Task DeleteAsync(string path, CancellationToken cancellationToken) =>
        await _client.DeleteObjectAsync(new DeleteObjectRequest { BucketName = _bucket, Key = path }, cancellationToken);

    public string UrlOf(string path) => options.UrlOf(path);

    public void Dispose() => _client.Dispose();
}
