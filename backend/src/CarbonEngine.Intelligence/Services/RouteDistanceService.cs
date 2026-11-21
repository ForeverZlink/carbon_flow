namespace CarbonEngine.Intelligence.Services;

public interface IRouteDistanceService
{
    decimal CalculateDistanceKm(string? originIbgeCode, string? destinationIbgeCode);
}

public class RouteDistanceService : IRouteDistanceService
{
    // Coordenadas base (Lat, Lon) por código IBGE de exemplo (Teresópolis, RJ, SP, BH, etc.)
    // Depois você pode carregar um JSON embutido com os 5.570 municípios do IBGE
    private static readonly Dictionary<string, (double Lat, double Lon)> CoordinatesByIbge = new()
    {
        ["3305802"] = (-22.4123, -42.9664), // Teresópolis - RJ
        ["3304557"] = (-22.9068, -43.1729), // Rio de Janeiro - RJ
        ["3303302"] = (-22.8832, -43.1034), // Niterói - RJ
        ["3301702"] = (-22.7858, -43.3116), // Duque de Caxias - RJ
        ["3550308"] = (-23.5505, -46.6333), // São Paulo - SP
        ["3106200"] = (-19.9167, -43.9345)  // Belo Horizonte - MG
    };

    public decimal CalculateDistanceKm(string? originIbgeCode, string? destinationIbgeCode)
    {
        if (string.IsNullOrWhiteSpace(originIbgeCode) || string.IsNullOrWhiteSpace(destinationIbgeCode))
            return 120m; // Fallback médio regional

        if (originIbgeCode == destinationIbgeCode)
            return 25m; // Entrega/devolução intramunicipal

        if (CoordinatesByIbge.TryGetValue(originIbgeCode.Trim(), out var orig) &&
            CoordinatesByIbge.TryGetValue(destinationIbgeCode.Trim(), out var dest))
        {
            // Haversine * 1.25 (fator de tortuosidade rodoviária)
            var straightKm = HaversineKm(orig.Lat, orig.Lon, dest.Lat, dest.Lon);
            return Math.Round((decimal)(straightKm * 1.25), 2);
        }

        // Mesma UF (2 primeiros dígitos do IBGE iguais) vs interestadual
        return originIbgeCode[..2] == destinationIbgeCode[..2] ? 110m : 450m;
    }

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