using System.Diagnostics;
using CarbonEngine.Api.Hubs;
using CarbonEngine.Api.Services;
using CarbonEngine.Core.Queues;
using CarbonEngine.Queues;
using Microsoft.AspNetCore.SignalR;

namespace CarbonEngine.Api.Pipelines;

public class FiscalAuditWorker(
    IReturnAuditQueue returnAuditQueue,
    IServiceScopeFactory scopeFactory,
    IHubContext<IngestionHub> hubContext,
    ILogger<FiscalAuditWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        logger.LogInformation("FiscalAuditWorker iniciado. Executando recovery de notas pendentes...");

        // Recovery: se a API reiniciou com notas pendentes no banco, já limpa logo ao subir
        await ExecutarAuditoriaAsync(loteId: null, stoppingToken);

        logger.LogInformation("Recovery inicial finalizado. Aguardando lotes na fila de auditoria...");

        try
        {
            await foreach (var loteId in returnAuditQueue.ReadAllAsync(stoppingToken))
            {
                logger.LogInformation("Lote {LoteId} recebido na fila de auditoria.", loteId);
                await ExecutarAuditoriaAsync(loteId, stoppingToken);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            logger.LogInformation("FiscalAuditWorker encerrado por cancelamento.");
        }
    }

    private async Task ExecutarAuditoriaAsync(Guid? loteId, CancellationToken ct)
    {
        var origem = loteId?.ToString() ?? "StartupRecovery";
        var sw = Stopwatch.StartNew();

        logger.LogInformation("Iniciando processamento de auditoria. Origem: {Origem}", origem);

        try
        {
            using var scope = scopeFactory.CreateScope();
            var orchestrator = scope.ServiceProvider.GetRequiredService<IAuditOrchestrator>();

            await orchestrator.ProcessarPendentesAsync(ct);

            sw.Stop();
            logger.LogInformation(
                "Auditoria concluída com sucesso. Origem: {Origem} | Tempo: {ElapsedMs}ms",
                origem,
                sw.ElapsedMilliseconds);

            if (loteId.HasValue)
            {
                await hubContext.Clients.Group(loteId.Value.ToString())
                    .SendAsync("AuditCompleted", new { loteId = loteId.Value }, ct);

                logger.LogInformation(
                    "Evento SignalR 'AuditCompleted' enviado para o grupo do lote {LoteId}.",
                    loteId.Value);
            }
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            sw.Stop();
            logger.LogWarning(
                "Auditoria cancelada durante a execução. Origem: {Origem} | Tempo decorrido: {ElapsedMs}ms",
                origem,
                sw.ElapsedMilliseconds);
        }
        catch (Exception ex)
        {
            sw.Stop();
            logger.LogError(
                ex,
                "Erro ao executar auditoria. Origem: {Origem} | Tempo até falha: {ElapsedMs}ms",
                origem,
                sw.ElapsedMilliseconds);
        }
    }
}