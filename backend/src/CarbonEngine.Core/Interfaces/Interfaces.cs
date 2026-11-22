namespace CarbonEngine.Core.Interfaces;

public readonly record struct RouteEndpoint(string? Cep, string? IbgeCode);

public readonly record struct RoutePairKey(
    string OriginCep,
    string OriginIbgeCode,
    string DestinationCep,
    string DestinationIbgeCode
);

public sealed record RouteCacheRecord(
    string OriginCep,
    string OriginIbgeCode,
    string DestinationCep,
    string DestinationIbgeCode,
    double OriginLat,
    double OriginLon,
    double DestinationLat,
    double DestinationLon,
    decimal DistanceKm,
    string Source
);

public interface IRouteDistanceService
{
    Task WarmupRoutesAsync(
        IEnumerable<(RouteEndpoint Origin, RouteEndpoint Destination)> routes,
        CancellationToken ct = default);

    Task<decimal> CalculateDistanceKmAsync(
        RouteEndpoint origin,
        RouteEndpoint destination,
        CancellationToken ct = default);
}

public interface IRouteDistanceCacheStore
{
    Task<Dictionary<RoutePairKey, decimal>> GetBatchAsync(
        IReadOnlyCollection<RoutePairKey> pairs,
        CancellationToken ct = default);

    Task SaveBatchAsync(
        IReadOnlyCollection<RouteCacheRecord> records,
        CancellationToken ct = default);
}