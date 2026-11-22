using System.Globalization;
using System.Reflection;
using System.Text;

namespace CarbonEngine.Intelligence.Services;

public readonly record struct IbgeMunicipalityInfo(
    string CodigoIbge,
    string Nome,
    string Uf,
    double Latitude,
    double Longitude
);

/// <summary>
/// Catálogo local em memória dos 5.570 municípios brasileiros (IBGE),
/// carregado uma única vez a partir do recurso embarcado Data/municipios.csv.
/// Resolve código IBGE -> (Nome, UF, Latitude, Longitude) em O(1) (~0 ms, 100% offline).
/// </summary>
public static class IbgeMunicipalityCatalog
{
    private static readonly Dictionary<string, string> CodigoUfToSigla = new(StringComparer.Ordinal)
    {
        ["11"] = "RO", ["12"] = "AC", ["13"] = "AM", ["14"] = "RR", ["15"] = "PA",
        ["16"] = "AP", ["17"] = "TO", ["21"] = "MA", ["22"] = "PI", ["23"] = "CE",
        ["24"] = "RN", ["25"] = "PB", ["26"] = "PE", ["27"] = "AL", ["28"] = "SE",
        ["29"] = "BA", ["31"] = "MG", ["32"] = "ES", ["33"] = "RJ", ["35"] = "SP",
        ["41"] = "PR", ["42"] = "SC", ["43"] = "RS", ["50"] = "MS", ["51"] = "MT",
        ["52"] = "GO", ["53"] = "DF",
    };

    private static readonly Lazy<Dictionary<string, IbgeMunicipalityInfo>> Catalog = new(LoadEmbeddedCsv);

    public static int Count => Catalog.Value.Count;

    public static bool TryGetByCode(string? ibgeCode, out IbgeMunicipalityInfo info)
    {
        if (string.IsNullOrWhiteSpace(ibgeCode))
        {
            info = default;
            return false;
        }

        var digits = new string(ibgeCode.Where(char.IsAsciiDigit).ToArray());
        if (digits.Length != 7)
        {
            info = default;
            return false;
        }

        return Catalog.Value.TryGetValue(digits, out info);
    }

    public static string ResolveName(string? ibgeCode)
    {
        if (TryGetByCode(ibgeCode, out var info))
            return info.Nome;

        return ibgeCode ?? string.Empty;
    }

    private static Dictionary<string, IbgeMunicipalityInfo> LoadEmbeddedCsv()
    {
        var result = new Dictionary<string, IbgeMunicipalityInfo>(5600, StringComparer.Ordinal);
        var assembly = Assembly.GetExecutingAssembly();
        var resourceName = assembly
            .GetManifestResourceNames()
            .FirstOrDefault(n => n.EndsWith("municipios.csv", StringComparison.OrdinalIgnoreCase));

        if (resourceName is null)
            return result;

        using var stream = assembly.GetManifestResourceStream(resourceName);
        if (stream is null)
            return result;

        using var reader = new StreamReader(stream, Encoding.UTF8);
        // Pula cabeçalho: codigo_ibge,nome,latitude,longitude,capital,codigo_uf,siafi_id,ddd,fuso_horario
        _ = reader.ReadLine();

        while (reader.ReadLine() is { } line)
        {
            if (string.IsNullOrWhiteSpace(line)) continue;
            var parts = line.Split(',');
            if (parts.Length < 6) continue;

            var code = parts[0].Trim();
            var nome = parts[1].Trim();
            if (!double.TryParse(parts[2].Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var lat)) continue;
            if (!double.TryParse(parts[3].Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var lon)) continue;
            var ufCode = parts[5].Trim();
            var uf = CodigoUfToSigla.GetValueOrDefault(ufCode, string.Empty);

            if (code.Length == 7 && nome.Length > 0)
            {
                result[code] = new IbgeMunicipalityInfo(code, nome, uf, lat, lon);
            }
        }

        return result;
    }
}

