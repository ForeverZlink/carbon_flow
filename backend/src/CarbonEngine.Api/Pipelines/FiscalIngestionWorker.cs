using CarbonEngine.Api.Hubs;
using CarbonEngine.Core;
using CarbonEngine.Core.Domain;
using CarbonEngine.Core.Queues;
using CarbonEngine.Fiscal.Interfaces;
using CarbonEngine.Infrastructure.Repositories;
using CarbonEngine.Queues;
using Microsoft.AspNetCore.SignalR;
using System.Collections.Concurrent;

namespace CarbonEngine.Api.Pipelines;

public class FiscalIngestionWorker(
    IFiscalIngestionQueue queue,
    IReturnAuditQueue returnAuditQueue,
    IHubContext<IngestionHub> hubContext,
    ILogger<FiscalIngestionWorker> logger,
    IServiceScopeFactory scopeFactory,
    IFiscalDocumentParser fiscalDocumentParser) : BackgroundService
{
    private static readonly ConcurrentDictionary<Guid, LoteProgressTracker> _trackers = new();

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        logger.LogInformation("FiscalIngestionWorker iniciado. Aguardando XMLs no Channel...");

        await Parallel.ForEachAsync(
            queue.ReadAllAsync(stoppingToken),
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
                    logger.LogError(ex, "Erro crítico ao processar arquivo {File} do Lote {LoteId}", xmlItem.FileName, xmlItem.LoteId);
                    await ContabilizarFalhaCriticaAsync(xmlItem, ct);
                }
            });
    }

    private async Task ProcessarItemAsync(FiscalXmlItem item, CancellationToken ct)
    {
        using var scope = scopeFactory.CreateScope();
        var repository = scope.ServiceProvider.GetRequiredService<IFiscalDocumentRepository>();

        // 1. Parse do XML
        var result = fiscalDocumentParser.Parse(item.Content);

        // 2. Persiste no PostgreSQL desativando versão anterior se já existir
        var ingestResult = await repository.SaveWithHistoryAsync(result, true, ct);

        // 3. Roteamento de regra de negócio para documentos válidos
        decimal co2CalculadoDestaNota = result.IsSuccess
            ? result switch
            {
                ParsedNfe55 nfe => ProcessarRegraNfe(nfe),
                ParsedCte57 cte => ProcessarRegraCte(cte),
                _ => 0m
            }
            : 0m;

        // 4. Atualiza contadores do lote e notifica front-end via SignalR
        var tracker = _trackers.GetOrAdd(item.LoteId, _ => new LoteProgressTracker());
        var (processados, falhas, substituidos, totalCo2, loteConcluido) = tracker.Incrementar(
            co2: co2CalculadoDestaNota,
            isFalha: !result.IsSuccess,
            isSubstituido: ingestResult.ReplacedPrevious,
            totalNoLote: item.TotalNoLote);

        await hubContext.Clients.Group(item.LoteId.ToString()).SendAsync("ProgressUpdate", new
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

        // 5. Lote finalizado -> aciona o worker de auditoria 1 única vez
        if (loteConcluido)
        {
            _trackers.TryRemove(item.LoteId, out _);
            await returnAuditQueue.EnqueueAsync(item.LoteId, ct);
        }
    }

    private async Task ContabilizarFalhaCriticaAsync(FiscalXmlItem item, CancellationToken ct)
    {
        var tracker = _trackers.GetOrAdd(item.LoteId, _ => new LoteProgressTracker());
        var (_, _, _, _, loteConcluido) = tracker.Incrementar(0m, isFalha: true, isSubstituido: false, item.TotalNoLote);

        if (loteConcluido)
        {
            _trackers.TryRemove(item.LoteId, out _);
            await returnAuditQueue.EnqueueAsync(item.LoteId, ct);
        }
    }

    private static decimal ProcessarRegraNfe(ParsedNfe55 nfe) => 14.85m;
    private static decimal ProcessarRegraCte(ParsedCte57 cte) => 32.40m;

    private sealed class LoteProgressTracker
    {
        private int _processados;
        private int _falhas;
        private int _substituidos;
        private decimal _totalCo2;
        private readonly object _lock = new();

        public (int Processados, int Falhas, int Substituidos, decimal TotalCo2Kg, bool LoteConcluido) Incrementar(
            decimal co2,
            bool isFalha,
            bool isSubstituido,
            int totalNoLote)
        {
            lock (_lock)
            {
                _processados++;
                if (isFalha) _falhas++;
                if (isSubstituido) _substituidos++;
                _totalCo2 += co2;

                bool concluido = _processados >= totalNoLote;
                return (_processados, _falhas, _substituidos, _totalCo2, concluido);
            }
        }
    }
}