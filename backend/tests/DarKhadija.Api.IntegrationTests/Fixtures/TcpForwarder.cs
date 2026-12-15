using System.Net;
using System.Net.Sockets;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>An address that refuses connections until <see cref="Open"/>, then forwards them.</summary>
public sealed class TcpForwarder : IDisposable
{
    private readonly string _targetHost;
    private readonly int _targetPort;
    private readonly CancellationTokenSource _stop = new();
    private readonly TcpListener _listener;
    private volatile bool _frozen;

    /// <param name="sqlDataSource">SQL Server style, such as "localhost,1433".</param>
    public TcpForwarder(string sqlDataSource)
    {
        ArgumentNullException.ThrowIfNull(sqlDataSource);
        var parts = sqlDataSource.Split(',');
        _targetHost = parts[0];
        _targetPort = parts.Length > 1 ? int.Parse(parts[1], System.Globalization.CultureInfo.InvariantCulture) : 1433;

        using var probe = new TcpListener(IPAddress.Loopback, 0);
        probe.Start();
        Port = ((IPEndPoint)probe.LocalEndpoint).Port;
        probe.Stop();
        _listener = new TcpListener(IPAddress.Loopback, Port);
    }

    public int Port { get; }

    public void Open()
    {
        _listener.Start();
        _ = AcceptAsync();
    }

    /// <summary>Keeps every connection open, and accepts new ones, but passes nothing on.</summary>
    public void Freeze() => _frozen = true;

    /// <summary>Drops every connection and refuses new ones.</summary>
    public void Close()
    {
        _stop.Cancel();
        _listener.Stop();
    }

    public void Dispose()
    {
        Close();
        _listener.Dispose();
        _stop.Dispose();
    }

    private async Task AcceptAsync()
    {
        try
        {
            while (true)
            {
                _ = ForwardAsync(await _listener.AcceptTcpClientAsync(_stop.Token), _stop.Token);
            }
        }
        catch (Exception exception) when (exception is OperationCanceledException or SocketException or ObjectDisposedException)
        {
            // Stopped.
        }
    }

    private async Task ForwardAsync(TcpClient client, CancellationToken stop)
    {
        using (client)
        using (var target = new TcpClient())
        {
            try
            {
                await target.ConnectAsync(_targetHost, _targetPort, stop);
                await Task.WhenAny(
                    CopyAsync(client.GetStream(), target.GetStream(), stop),
                    CopyAsync(target.GetStream(), client.GetStream(), stop));
            }
            catch (Exception exception) when (exception is OperationCanceledException or IOException or SocketException)
            {
                // Either side closed the connection.
            }
        }
    }

    private async Task CopyAsync(NetworkStream from, NetworkStream to, CancellationToken stop)
    {
        var buffer = new byte[16 * 1024];
        while (await from.ReadAsync(buffer, stop) is > 0 and var count)
        {
            if (!_frozen)
            {
                await to.WriteAsync(buffer.AsMemory(0, count), stop);
            }
        }
    }
}
