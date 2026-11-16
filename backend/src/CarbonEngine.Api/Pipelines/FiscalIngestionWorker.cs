using System.Collections.Concurrent;
using CarbonEngine.Api.Hubs;
using CarbonEngine.Core;
using CarbonEngine.Core.Domain;
using CarbonEngine.Fiscal.Interfaces;
using CarbonEngine.Infrastructure;
using CarbonEngine.Infrastructure.Repositories;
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
    private static readonly ConcurrentDictionary<Guid, LoteProgressTracker> _trackers = new();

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
                    _logger.LogError(ex, "Erro crítico ao processar arquivo {File} do Lote {LoteId}", xmlItem.FileName, xmlItem.LoteId);
                }
            });
    }

    private async Task ProcessarItemAsync(FiscalXmlItem item, CancellationToken ct)
    {
        using var scope = _scopeFactory.CreateScope();
        var repository = scope.ServiceProvider.GetRequiredService<IFiscalDocumentRepository>();

        // 1. Parse do XML (nunca retorna null)
        var result = _fiscalDocumentParser.Parse(item.Content);

        // 2. Persiste desativando versão anterior caso a AccessKey já exista
        var ingestResult = await repository.SaveWithHistoryAsync(result, ct);

        // 3. Roteamento de regra de negócio para documentos válidos
        decimal co2CalculadoDestaNota = 0m;

        if (result.IsSuccess)
        {
            co2CalculadoDestaNota = result switch
            {
                ParsedNfe55 nfe => ProcessarRegraNfe(nfe),
                ParsedCte57 cte => ProcessarRegraCte(cte),
                _ => 0m
            };
        }

        // 4. Atualiza contadores do lote e notifica front-end via SignalR
        var tracker = _trackers.GetOrAdd(item.LoteId, _ => new LoteProgressTracker());
        var (processados, falhas, substituidos, totalCo2) = tracker.Incrementar(
            co2: co2CalculadoDestaNota,
            isFalha: !result.IsSuccess,
            isSubstituido: ingestResult.ReplacedPrevious);

        await _hubContext.Clients.Group(item.LoteId.ToString()).SendAsync("ProgressUpdate", new
        {
            loteId = item.LoteId,
            processados,
            falhas,
            substituidos,
            co2AcumuladoKg = totalCo2,
            ultimoArquivo = item.FileName,
            tipoDocumento = result.DocumentType.ToString(),
            status = result.Status.ToString(),
            chaveAcesso = result.AccessKey,
            substituido = ingestResult.ReplacedPrevious
        }, cancellationToken: ct);
    }

    // Gancho limpo para você plugar o cálculo de impacto de NF-e (venda finNFe=1 vs devolução finNFe=4)
    private static decimal ProcessarRegraNfe(ParsedNfe55 nfe)
    {
        // TODO: Chamar seu serviço de cálculo de pegada embutida / devolução
        return 14.85m;
    }

    // Gancho limpo para você plugar o cálculo de frete / frete morto do CT-e
    private static decimal ProcessarRegraCte(ParsedCte57 cte)
    {
        // TODO: Chamar seu serviço de emissão logística (qCargaKg * distância * fator)
        return 32.40m;
    }

    private sealed class LoteProgressTracker
    {
        private int _processados;
        private int _falhas;
        private int _substituidos;
        private decimal _totalCo2;
        private readonly object _lock = new();

        public (int Processados, int Falhas, int Substituidos, decimal TotalCo2Kg) Incrementar(
            decimal co2,
            bool isFalha,
            bool isSubstituido)
        {
            lock (_lock)
            {
                _processados++;
                if (isFalha) _falhas++;
                if (isSubstituido) _substituidos++;
                _totalCo2 += co2;
                return (_processados, _falhas, _substituidos, _totalCo2);
            }
        }
    }
}