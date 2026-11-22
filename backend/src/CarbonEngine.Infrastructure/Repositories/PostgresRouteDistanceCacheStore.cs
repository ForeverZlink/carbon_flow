using CarbonEngine.Core.Interfaces;
using CarbonEngine.Infrastructure.Entities;
using CarbonEngine.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace CarbonEngine.Infrastructure.Repositories;

public sealed class PostgresRouteDistanceCacheStore(CarbonDbContext dbContext) : IRouteDistanceCacheStore
{
    public async Task<Dictionary<RoutePairKey, decimal>> GetBatchAsync(
        IReadOnlyCollection<RoutePairKey> pairs,
        CancellationToken ct = default)
    {
        if (pairs.Count == 0) return [];

        var origIbges = pairs.Select(p => p.OriginIbgeCode).Distinct().ToList();
        var destIbges = pairs.Select(p => p.DestinationIbgeCode).Distinct().ToList();

        var rows = await dbContext.Set<RouteDistanceCacheEntity>()
            .AsNoTracking()
            .Where(r => origIbges.Contains(r.OriginIbgeCode) && destIbges.Contains(r.DestinationIbgeCode))
            .Select(r => new
            {
                r.OriginCep,
                r.OriginIbgeCode,
                r.DestinationCep,
                r.DestinationIbgeCode,
                r.DistanceKm
            })
            .ToListAsync(ct);

        var pairSet = pairs.ToHashSet();
        var result = new Dictionary<RoutePairKey, decimal>();

        // 1. Match exato pela chave completa (incluindo registros novos com CEP vazio por município)
        foreach (var r in rows)
        {
            var exactKey = new RoutePairKey(r.OriginCep, r.OriginIbgeCode, r.DestinationCep, r.DestinationIbgeCode);
            if (pairSet.Contains(exactKey))
            {
                result[exactKey] = r.DistanceKm;
            }
        }

        // 2. Reaproveita registros antigos do banco que tinham CEP preenchido para o mesmo par de municípios (IBGE -> IBGE)
        foreach (var pair in pairs)
        {
            if (result.ContainsKey(pair)) continue;
            var munMatch = rows.FirstOrDefault(r =>
                r.OriginIbgeCode == pair.OriginIbgeCode &&
                r.DestinationIbgeCode == pair.DestinationIbgeCode);
            if (munMatch is not null)
            {
                result[pair] = munMatch.DistanceKm;
            }
        }

        return result;
    }

    public async Task SaveBatchAsync(
        IReadOnlyCollection<RouteCacheRecord> records,
        CancellationToken ct = default)
    {
        if (records.Count == 0) return;

        var now = DateTime.UtcNow;
        foreach (var r in records)
        {
            await dbContext.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO route_distance_cache
                    (origin_cep, origin_ibge_code, destination_cep, destination_ibge_code,
                     origin_lat, origin_lon, destination_lat, destination_lon,
                     distance_km, source, created_at)
                VALUES
                    ({r.OriginCep}, {r.OriginIbgeCode}, {r.DestinationCep}, {r.DestinationIbgeCode},
                     {r.OriginLat}, {r.OriginLon}, {r.DestinationLat}, {r.DestinationLon},
                     {r.DistanceKm}, {r.Source}, {now})
                ON CONFLICT (origin_cep, origin_ibge_code, destination_cep, destination_ibge_code) DO NOTHING;
                """, ct);
        }
    }
}