using CarbonEngine.Api.Hubs;
using CarbonEngine.Core;
using CarbonEngine.Core.Domain;
using CarbonEngine.Fiscal.Parses;
using CarbonEngine.Infrastructure;
using Microsoft.AspNetCore.SignalR;

namespace CarbonEngine.Api.Pipelines;

public class FiscalIngestionWorker : BackgroundService
{
    private readonly IFiscalIngestionQueue _queue;
    private readonly IHubContext<IngestionHub> _hubContext;
    private readonly ILogger<FiscalIngestionWorker> _logger;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IFiscalDocumentParser _fiscalDocumentParser;


    // Métricas por lote em memória para telemetria (loteId -> status)
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<Guid, LoteProgressTracker> _trackers = new();

    public FiscalIngestionWorker(
        IFiscalIngestionQueue queue,
        IHubContext<IngestionHub> hubContext,
        ILogger<FiscalIngestionWorker> logger,
        IServiceScopeFactory scopeFactory,
        IFiscalDocumentParser fiscalDocumentParser)
    {
        _queue = queue;
        _hubContext = hubContext;
        _logger = logger;
        _scopeFactory = scopeFactory;
        _fiscalDocumentParser = fiscalDocumentParser;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("FiscalIngestionWorker iniciado. Aguardando XMLs no Channel...");

        // Consome em streaming do Channel com grau de paralelismo controlado
        await Parallel.ForEachAsync(
            _queue.ReadAllAsync(stoppingToken),
            new ParallelOptions
            {
                MaxDegreeOfParallelism = Environment.ProcessorCount * 2,
                CancellationToken = stoppingToken
            },
            async (xmlItem, ct) =>
            {
                try
                {
                    await ProcessarItemAsync(xmlItem, ct);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Erro ao processar arquivo {File} do Lote {LoteId}", xmlItem.FileName, xmlItem.LoteId);
                }
            });
    }

    private async Task ProcessarItemAsync(FiscalXmlItem item, CancellationToken ct)
    {
        using var scope = _scopeFactory.CreateScope();

        // Simulação do pipeline de cálculo (Parser -> Regra Fiscal -> Fator -> Salva no banco)
        // Aqui você injeta seu IFiscalParser e ICarbonEngineService do DI
        decimal co2CalculadoDestaNota = 14.85m;

        var tracker = _trackers.GetOrAdd(item.LoteId, _ => new LoteProgressTracker());
        var (processados, totalCo2) = tracker.Incrementar(co2CalculadoDestaNota);
        _fiscalDocumentParser.Parse(item.Content);
        await _hubContext.Clients.Group(item.LoteId.ToString()).SendAsync("ProgressUpdate", new
        {
            loteId = item.LoteId,
            processados,
            co2AcumuladoKg = totalCo2,
            ultimoArquivo = item.FileName
        }, cancellationToken: ct);
    }

    private sealed class LoteProgressTracker
    {
        private int _processados;
        private decimal _totalCo2;
        private readonly object _lock = new();

        public (int Processados, decimal TotalCo2Kg) Incrementar(decimal co2)
        {
            lock (_lock)
            {
                _processados++;
                _totalCo2 += co2;
                return (_processados, _totalCo2);
            }
        }
    }
}