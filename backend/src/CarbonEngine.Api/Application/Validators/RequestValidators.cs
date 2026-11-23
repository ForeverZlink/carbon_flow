using CarbonEngine.Api.Application.DTOs;
using CarbonEngine.Core.Security;

namespace CarbonEngine.Api.Application.Validators;

public sealed record ValidationFailureItem(string PropertyName, string ErrorMessage);

public sealed record RequestValidationResult(IReadOnlyList<ValidationFailureItem> Errors)
{
    public bool IsValid => Errors.Count == 0;

    public IDictionary<string, string[]> ToDictionary() =>
        Errors
            .GroupBy(e => e.PropertyName)
            .ToDictionary(
                g => g.Key,
                g => g.Select(e => e.ErrorMessage).ToArray());
}

/// <summary>
/// Validador FluentValidation-style para registro de recusa na doca (POST /api/v1/dock-refusals).
/// </summary>
public static class CreateDockRefusalValidator
{
    public static RequestValidationResult Validate(
        CreateDockRefusalRequest? request,
        IReadOnlyDictionary<string, decimal>? saleItemsByCProd = null)
    {
        var errors = new List<ValidationFailureItem>();

        if (request is null)
        {
            errors.Add(new ValidationFailureItem("body", "Payload de requisição obrigatório."));
            return new RequestValidationResult(errors);
        }

        // 1. nfSaidaChave deve ter 44 dígitos numéricos e DV Módulo 11 válido
        var keyResult = SefazAccessKeyValidator.Validate(request.NfSaidaChave);
        if (!keyResult.IsValid)
        {
            errors.Add(new ValidationFailureItem(
                "nfSaidaChave",
                keyResult.ErrorMessage ?? "Chave de acesso de 44 dígitos inválida."));
        }

        // 2. tempC entre -25 e 45
        if (request.TempC < -25m || request.TempC > 45m)
        {
            errors.Add(new ValidationFailureItem(
                "tempC",
                $"Temperatura aferida ({request.TempC}°C) fora da faixa operacional permitida (-25°C a 45°C)."));
        }

        // 3. Motivo obrigatório
        if (string.IsNullOrWhiteSpace(request.Motivo))
        {
            errors.Add(new ValidationFailureItem("motivo", "O motivo da recusa na doca é obrigatório."));
        }

        // 4. Itens e quantidades (qtdKg > 0 e qtdKg <= OriginalSaleItem.QCom)
        if (request.Itens is null || request.Itens.Count == 0)
        {
            errors.Add(new ValidationFailureItem("itens", "Informe ao menos um item recusado na doca."));
        }
        else
        {
            for (int i = 0; i < request.Itens.Count; i++)
            {
                var item = request.Itens[i];
                var prefix = $"itens[{i}]";

                if (string.IsNullOrWhiteSpace(item.CProd))
                {
                    errors.Add(new ValidationFailureItem($"{prefix}.cProd", "O código do produto (cProd) é obrigatório."));
                }

                if (item.QtdKg <= 0m)
                {
                    errors.Add(new ValidationFailureItem(
                        $"{prefix}.qtdKg",
                        $"A quantidade recusada do item '{item.CProd}' deve ser maior que zero."));
                }
                else if (saleItemsByCProd is not null && !string.IsNullOrWhiteSpace(item.CProd))
                {
                    if (!saleItemsByCProd.TryGetValue(item.CProd.Trim(), out var maxQCom))
                    {
                        errors.Add(new ValidationFailureItem(
                            $"{prefix}.cProd",
                            $"O produto '{item.CProd}' não pertence à NF-e de saída informada."));
                    }
                    else if (item.QtdKg > maxQCom)
                    {
                        errors.Add(new ValidationFailureItem(
                            $"{prefix}.qtdKg",
                            $"A quantidade recusada ({item.QtdKg:N2} kg) do item '{item.CProd}' excede a quantidade vendida na NF-e original ({maxQCom:N2})."));
                    }
                }
            }
        }

        return new RequestValidationResult(errors);
    }
}

/// <summary>
/// Validador para PATCH /api/v1/audits/items/{auditItemId}/destination.
/// </summary>
public static class UpdateAuditItemDestinationValidator
{
    private static readonly HashSet<string> AllowedDestinations = new(StringComparer.OrdinalIgnoreCase)
    {
        "Composting",
        "FoodBankDonation",
        "DiscountRedirection",
        "Landfill",
        "StoreDisposalNoReturn",
        "Donation",
        "COMPOSTING",
        "FOOD_BANK_DONATION",
        "REDIRECT_DISCOUNT",
        "LANDFILL",
        "STORE_DISPOSAL_NO_RETURN"
    };

    public static RequestValidationResult Validate(UpdateAuditItemDestinationRequest? request)
    {
        var errors = new List<ValidationFailureItem>();

        if (request is null)
        {
            errors.Add(new ValidationFailureItem("body", "Payload obrigatório."));
            return new RequestValidationResult(errors);
        }

        if (string.IsNullOrWhiteSpace(request.DisposalDestination) ||
            !AllowedDestinations.Contains(request.DisposalDestination.Trim()))
        {
            errors.Add(new ValidationFailureItem(
                "disposalDestination",
                "Destino inválido. Valores permitidos: 'Composting', 'FoodBankDonation', 'DiscountRedirection' ou 'Landfill'."));
        }

        if (request.UsabilityPercent is < 0 or > 100)
        {
            errors.Add(new ValidationFailureItem(
                "usabilityPercent",
                "O percentual de aproveitamento deve estar entre 0 e 100."));
        }

        return new RequestValidationResult(errors);
    }
}

/// <summary>
/// Validador para PUT /api/v1/parameters/emission-factors/{id}.
/// </summary>
public static class UpdateEmissionFactorValidator
{
    public static RequestValidationResult Validate(UpdateEmissionFactorRequest? request)
    {
        var errors = new List<ValidationFailureItem>();

        if (request is null)
        {
            errors.Add(new ValidationFailureItem("body", "Payload obrigatório."));
            return new RequestValidationResult(errors);
        }

        if (request.ProductionCo2ePerKg < 0m || request.ProductionCo2ePerKg > 500m)
        {
            errors.Add(new ValidationFailureItem(
                "productionCo2ePerKg",
                "Fator de emissão de produção deve estar entre 0 e 500 kg CO2e/kg."));
        }

        if (request.LandfillCo2ePerKg < 0m || request.LandfillCo2ePerKg > 100m)
        {
            errors.Add(new ValidationFailureItem(
                "landfillCo2ePerKg",
                "Fator de emissão de aterro deve estar entre 0 e 100 kg CO2e/kg."));
        }

        if (request.CompostingCo2ePerKg < 0m || request.CompostingCo2ePerKg > 100m)
        {
            errors.Add(new ValidationFailureItem(
                "compostingCo2ePerKg",
                "Fator de emissão de compostagem deve estar entre 0 e 100 kg CO2e/kg."));
        }

        if (request.AverageWeightPerBoxKg is <= 0m or > 2000m)
        {
            errors.Add(new ValidationFailureItem(
                "averageWeightPerBoxKg",
                "Peso médio por caixa deve ser maior que zero e menor ou igual a 2000 kg."));
        }

        if (string.IsNullOrWhiteSpace(request.SourceReference) || request.SourceReference.Trim().Length > 200)
        {
            errors.Add(new ValidationFailureItem(
                "sourceReference",
                "A referência científica (sourceReference) é obrigatória e deve ter até 200 caracteres."));
        }

        return new RequestValidationResult(errors);
    }
}

