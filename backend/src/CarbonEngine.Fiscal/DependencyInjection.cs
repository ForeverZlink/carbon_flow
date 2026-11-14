using CarbonEngine.Core;
using CarbonEngine.Fiscal.Engine;
using CarbonEngine.Fiscal.Interfaces;
using CarbonEngine.Fiscal.Parses;
using Microsoft.Extensions.DependencyInjection;

namespace CarbonEngine.Fiscal;

public static class DependencyInjection
{
    public static IServiceCollection AddFiscalParser(this IServiceCollection services)
    {
        services.AddSingleton<IFiscalDocumentEngine, NFE55Engine>();
        services.AddSingleton<IFiscalDocumentEngine, CTE57Engine>();
        services.AddSingleton<IFiscalDocumentParser, FiscalDocumentParser>();

        return services;
    }
}