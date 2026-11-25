using System.Threading.Channels;
using CarbonEngine.Core.Domain;

namespace CarbonEngine.Core.Queues;

public interface IFiscalIngestionQueue
{
    int PendingCount { get; }
    ValueTask EnqueueAsync(FiscalXmlItem item, CancellationToken ct = default);
    IAsyncEnumerable<FiscalXmlItem> ReadAllAsync(CancellationToken ct = default);
}

public sealed class FiscalIngestionQueue : IFiscalIngestionQueue
{
    private readonly Channel<FiscalXmlItem> _channel;

    public int PendingCount => _channel.Reader.Count;

    public FiscalIngestionQueue(int capacity = 5000)
    {
        var options = new BoundedChannelOptions(capacity)
        {
            FullMode = BoundedChannelFullMode.Wait,
            SingleReader = false, // Permite múltiplos workers paralelos
            SingleWriter = false
        };

        _channel = Channel.CreateBounded<FiscalXmlItem>(options);
    }

    public async ValueTask EnqueueAsync(FiscalXmlItem item, CancellationToken ct = default)
    {
        await _channel.Writer.WriteAsync(item, ct);
    }

    public IAsyncEnumerable<FiscalXmlItem> ReadAllAsync(CancellationToken ct = default)
    {
        return _channel.Reader.ReadAllAsync(ct);
    }
}