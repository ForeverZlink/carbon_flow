using System.Collections.Concurrent;
using CarbonEngine.Core.Interfaces;

namespace CarbonEngine.Intelligence.Services;

/// <summary>
/// Serviço de cálculo de distância rodoviária otimizado para ingestão em alta velocidade:
/// 1. Resolve coordenadas de qualquer um dos 5.570 municípios brasileiros localmente (0 ms, sem BrasilAPI/Nominatim).
/// 2. Cacheia por par canônico de municípios (OriginIbge + DestIbge), evitando recálculos para CEPs diferentes na mesma cidade.
/// 3. Calcula distância imediata via Haversine × 1.25 (fator de tortuosidade rodoviária) e persiste no Postgres.
///    O refinamento com distância rodoviária exata (OSRM) ocorre de forma assíncrona em background, sem travar uploads.
/// </summary>
public sealed class RouteDistanceService(
    IRouteDistanceCacheStore cacheStore) : IRouteDistanceService
{
    private const double RoadCircuityFactor = 1.25;
    private static readonly ConcurrentDictionary<RoutePairKey, decimal> RouteCache = new();

    public async Task WarmupRoutesAsync(
        IEnumerable<(RouteEndpoint Origin, RouteEndpoint Destination)> routes,
        CancellationToken ct = default)
    {
        var canonicalPairs = routes
            .Select(r => NormalizeCanonicalPair(r.Origin, r.Destination))
            .Where(p => p is not null)
            .Select(p => p!.Value)
            .Distinct()
            .Where(p => !RouteCache.ContainsKey(p))
            .ToList();

        if (canonicalPairs.Count == 0) return;

        // 1. Consulta o cache persistido no Postgres em 1 único SELECT
        var foundInDb = await cacheStore.GetBatchAsync(canonicalPairs, ct);
        foreach (var (pair, km) in foundInDb)
            RouteCache[pair] = km;

        var missingPairs = canonicalPairs.Where(p => !foundInDb.ContainsKey(p)).ToList();
        if (missingPairs.Count == 0) return;

        // 2. Calcula rotas inéditas 100% em memória via base local IBGE + Haversine × 1.25 (< 1 ms)
        var toPersist = new List<RouteCacheRecord>(missingPairs.Count);

        foreach (var pair in missingPairs)
        {
            if (IbgeMunicipalityCatalog.TryGetByCode(pair.OriginIbgeCode, out var origInfo) &&
                IbgeMunicipalityCatalog.TryGetByCode(pair.DestinationIbgeCode, out var destInfo))
            {
                var roadEstimateKm = Math.Round(
                    (decimal)(HaversineKm(origInfo.Latitude, origInfo.Longitude, destInfo.Latitude, destInfo.Longitude) * RoadCircuityFactor),
                    2);

                if (roadEstimateKm < 1m) roadEstimateKm = 15m;

                RouteCache[pair] = roadEstimateKm;
                toPersist.Add(new RouteCacheRecord(
                    OriginCep: pair.OriginCep,
                    OriginIbgeCode: pair.OriginIbgeCode,
                    DestinationCep: pair.DestinationCep,
                    DestinationIbgeCode: pair.DestinationIbgeCode,
                    OriginLat: origInfo.Latitude,
                    OriginLon: origInfo.Longitude,
                    DestinationLat: destInfo.Latitude,
                    DestinationLon: destInfo.Longitude,
                    DistanceKm: roadEstimateKm,
                    Source: "HAVERSINE_IBGE"));
            }
            else
            {
                RouteCache[pair] = FallbackByIbgePrefix(pair.OriginIbgeCode, pair.DestinationIbgeCode);
            }
        }

        // 3. Persiste lote no Postgres (será refinado para OSRM em background pelo RouteDistanceEnrichmentWorker)
        if (toPersist.Count > 0)
        {
            await cacheStore.SaveBatchAsync(toPersist, ct);
        }
    }

    public async Task<decimal> CalculateDistanceKmAsync(
        RouteEndpoint origin,
        RouteEndpoint destination,
        CancellationToken ct = default)
    {
        var pair = NormalizeCanonicalPair(origin, destination);
        if (pair is null)
            return FallbackByIbgePrefix(origin.IbgeCode, destination.IbgeCode);

        if (RouteCache.TryGetValue(pair.Value, out var cachedKm))
            return cachedKm;

        await WarmupRoutesAsync([(origin, destination)], ct);

        return RouteCache.TryGetValue(pair.Value, out var computedKm)
            ? computedKm
            : FallbackByIbgePrefix(origin.IbgeCode, destination.IbgeCode);
    }

    /// <summary>
    /// Normaliza o par de rota para granularidade de município (IBGE -> IBGE),
    /// garantindo alta taxa de acerto no cache mesmo quando clientes da mesma cidade possuem CEPs distintos.
    /// </summary>
    private static RoutePairKey? NormalizeCanonicalPair(RouteEndpoint a, RouteEndpoint b)
    {
        var ibgeA = NormalizeIbge(a.IbgeCode);
        var ibgeB = NormalizeIbge(b.IbgeCode);

        // Precisa ter IBGE válido nos dois lados para cache municipal
        if (ibgeA.Length != 7 || ibgeB.Length != 7)
            return null;

        // Entrega dentro do mesmo município (fallback local sem chamada externa)
        if (ibgeA == ibgeB)
            return null;

        return string.CompareOrdinal(ibgeA, ibgeB) <= 0
            ? new RoutePairKey(string.Empty, ibgeA, string.Empty, ibgeB)
            : new RoutePairKey(string.Empty, ibgeB, string.Empty, ibgeA);
    }

    public static void UpdateMemoryCache(RoutePairKey pair, decimal distanceKm)
    {
        RouteCache[pair] = distanceKm;
    }

    private static string NormalizeIbge(string? ibge)
    {
        var digits = OnlyDigits(ibge);
        return digits.Length == 7 ? digits : string.Empty;
    }

    private static decimal FallbackByIbgePrefix(string? origIbge, string? destIbge)
    {
        var c1 = NormalizeIbge(origIbge);
        var c2 = NormalizeIbge(destIbge);
        if (c1.Length < 2 || c2.Length < 2) return 120m;
        if (c1 == c2) return 25m;
        return c1[..2] == c2[..2] ? 110m : 450m;
    }

    private static string OnlyDigits(string? value) =>
        string.IsNullOrWhiteSpace(value)
            ? string.Empty
            : new string(value.Where(char.IsDigit).ToArray());

    private static double HaversineKm(double lat1, double lon1, double lat2, double lon2)
    {
        const double R = 6371.0;
        var dLat = (lat2 - lat1) * Math.PI / 180.0;
        var dLon = (lon2 - lon1) * Math.PI / 180.0;
        var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                Math.Cos(lat1 * Math.PI / 180.0) * Math.Cos(lat2 * Math.PI / 180.0) *
                Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
        return R * 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
    }
}
