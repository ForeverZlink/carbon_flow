using System.Globalization;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using CarbonEngine.Core.Interfaces;
using CarbonEngine.Infrastructure.Entities;
using CarbonEngine.Infrastructure.Persistence;
using CarbonEngine.Intelligence.Services;
using Microsoft.EntityFrameworkCore;

namespace CarbonEngine.Api.Pipelines;

/// <summary>
/// Worker assíncrono em background que refina rotas estimadas localmente (HAVERSINE_IBGE / HAVERSINE)
/// com a distância rodoviária exata via OSRM, sem nunca bloquear o upload de ZIPs nem as requisições da API.
/// </summary>
public sealed class RouteDistanceEnrichmentWorker(
    IServiceScopeFactory scopeFactory,
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration,
    ILogger<RouteDistanceEnrichmentWorker> logger) : BackgroundService
{
    private const int BatchSize = 5;
    private static readonly TimeSpan InitialDelay = TimeSpan.FromSeconds(15);
    private static readonly TimeSpan PollInterval = TimeSpan.FromSeconds(60);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!configuration.GetValue<bool>("Routing:EnableExternalOsrm", false))
        {
            logger.LogInformation(
                "RouteDistanceEnrichmentWorker em modo offline (Routing:EnableExternalOsrm=false). " +
                "Distâncias calculadas localmente via catálogo IBGE/CEP sem envio de coordenadas a terceiros.");
            return;
        }

        try
        {
            await Task.Delay(InitialDelay, stoppingToken);
        }
        catch (OperationCanceledException)
        {
            return;
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await EnrichBatchAsync(stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogDebug(ex, "Ciclo de enriquecimento OSRM em background falhou; será tentado novamente.");
            }

            try
            {
                await Task.Delay(PollInterval, stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    private async Task EnrichBatchAsync(CancellationToken ct)
    {
        using var scope = scopeFactory.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<CarbonDbContext>();

        var pendingRoutes = await dbContext.RouteDistanceCache
            .Where(r => r.Source == "HAVERSINE_IBGE" || r.Source == "HAVERSINE")
            .OrderBy(r => r.CreatedAt)
            .Take(BatchSize)
            .ToListAsync(ct);

        if (pendingRoutes.Count == 0) return;

        var httpClient = httpClientFactory.CreateClient("OsrmEnrichment");
        var updatedCount = 0;

        var osrmBaseUrl = (configuration["Routing:OsrmBaseUrl"] ?? "https://router.project-osrm.org").TrimEnd('/');

        foreach (var route in pendingRoutes)
        {
            if (ct.IsCancellationRequested) break;

            // Pseudonimização geográfica (LGPD): arredonda para 3 casas (~110m) antes de consultar roteador externo
            var roadKm = await TryFetchOsrmDistanceKmAsync(
                httpClient,
                osrmBaseUrl,
                Math.Round(route.OriginLat, 3),
                Math.Round(route.OriginLon, 3),
                Math.Round(route.DestinationLat, 3),
                Math.Round(route.DestinationLon, 3),
                ct);

            if (roadKm.HasValue)
            {
                route.DistanceKm = roadKm.Value;
                route.Source = "OSRM";
                updatedCount++;

                RouteDistanceService.UpdateMemoryCache(
                    new RoutePairKey(
                        route.OriginCep,
                        route.OriginIbgeCode,
                        route.DestinationCep,
                        route.DestinationIbgeCode),
                    roadKm.Value);
            }

            // Respeita intervalo educado para o servidor OSRM público
            await Task.Delay(500, ct);
        }

        if (updatedCount > 0)
        {
            await dbContext.SaveChangesAsync(ct);
            logger.LogInformation(
                "RouteDistanceEnrichmentWorker refinou {Count} rota(s) em background com distância rodoviária OSRM.",
                updatedCount);
        }
    }

    private static async Task<decimal?> TryFetchOsrmDistanceKmAsync(
        HttpClient httpClient,
        string osrmBaseUrl,
        double origLat,
        double origLon,
        double destLat,
        double destLon,
        CancellationToken ct)
    {
        try
        {
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(3));

            var url = string.Create(
                CultureInfo.InvariantCulture,
                $"{osrmBaseUrl}/route/v1/driving/{origLon},{origLat};{destLon},{destLat}?overview=false");

            var response = await httpClient.GetFromJsonAsync<OsrmResponse>(url, timeoutCts.Token);
            var meters = response?.Routes?.FirstOrDefault()?.Distance;

            if (meters is > 0)
                return Math.Round((decimal)(meters.Value / 1000.0), 2);
        }
        catch
        {
            // Mantém estimativa Haversine até o próximo ciclo
        }

        return null;
    }

    private sealed record OsrmResponse([property: JsonPropertyName("routes")] List<OsrmRoute>? Routes);
    private sealed record OsrmRoute([property: JsonPropertyName("distance")] double Distance);
}

