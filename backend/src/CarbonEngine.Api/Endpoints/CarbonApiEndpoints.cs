using System.Text.Json;
using CarbonEngine.Api.Application.DTOs;
using CarbonEngine.Api.Application.Services;
using CarbonEngine.Api.Application.Validators;
using CarbonEngine.Core.Security;
using Microsoft.AspNetCore.Mvc;

namespace CarbonEngine.Api.Endpoints;

public static class CarbonApiEndpoints
{
    public static void MapCarbonApiEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1");

        // ====================================================================
        // GRUPO A — Dashboard & KPIs de Triplo Impacto
        // ====================================================================
        api.MapGet("/dashboard/kpis", async (
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var kpis = await service.GetDashboardKpisAsync(ct);
            return Results.Ok(kpis);
        })
        .WithName("GetDashboardKpis")
        .WithTags("Grupo A - Dashboard & KPIs")
        .Produces<DashboardKpisResponse>(StatusCodes.Status200OK);

        // ====================================================================
        // GRUPO B — Cadeia Documental (Quadro Interativo) & Auditoria
        // ====================================================================
        api.MapGet("/audits/lineage-blocks", async (
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var blocks = await service.GetLineageBlocksAsync(ct);
            return Results.Ok(blocks);
        })
        .WithName("GetFiscalLineageBlocks")
        .WithTags("Grupo B - Cadeia Documental & Auditoria")
        .Produces<IReadOnlyList<FiscalLineageBlockDto>>(StatusCodes.Status200OK);

        api.MapGet("/audits/returns", async (
            [FromQuery] string? severidade,
            [FromQuery] string? regra,
            [FromQuery] string? clienteCod,
            [FromQuery] decimal? valorMin,
            [FromQuery] decimal? valorMax,
            [FromQuery] string? busca,
            [FromQuery] int? page,
            [FromQuery] int? pageSize,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            int safePage = Math.Max(1, page ?? 1);
            int safePageSize = Math.Clamp(pageSize ?? 20, 1, 100);

            var filter = new ReturnAuditFilterQuery(
                Severidade: severidade,
                Regra: regra,
                ClienteCod: clienteCod,
                ValorMin: valorMin,
                ValorMax: valorMax,
                Busca: busca,
                Page: safePage,
                PageSize: safePageSize
            );

            var response = await service.GetReturnsMatrixAsync(filter, ct);
            return Results.Ok(response);
        })
        .WithName("GetAuditReturnsMatrix")
        .WithTags("Grupo B - Cadeia Documental & Auditoria")
        .Produces<PaginatedReturnsMatrixResponse>(StatusCodes.Status200OK);

        api.MapGet("/audits/returns/{returnNfeId:guid}", async (
            Guid returnNfeId,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var inspection = await service.GetReturnInspectionByIdAsync(returnNfeId, ct);
            return inspection is not null
                ? Results.Ok(inspection)
                : Results.Problem(
                    title: "NF-e de devolução não encontrada.",
                    detail: $"Nenhuma NF-e de devolução ativa localizada para o identificador '{returnNfeId}'.",
                    statusCode: StatusCodes.Status404NotFound);
        })
        .WithName("GetAuditReturnInspectionById")
        .WithTags("Grupo B - Cadeia Documental & Auditoria")
        .Produces<ReturnAuditInspectionDto>(StatusCodes.Status200OK)
        .ProducesProblem(StatusCodes.Status404NotFound);

        api.MapPatch("/audits/items/{auditItemId:guid}/destination", async (
            Guid auditItemId,
            [FromBody] UpdateAuditItemDestinationRequest request,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var validation = UpdateAuditItemDestinationValidator.Validate(request);
            if (!validation.IsValid)
            {
                return Results.ValidationProblem(
                    validation.ToDictionary(),
                    title: "Falha de validação na atualização de destino de descarte.",
                    statusCode: StatusCodes.Status400BadRequest);
            }

            var updatedBlock = await service.UpdateAuditItemDestinationAsync(auditItemId, request, ct);
            return Results.Ok(updatedBlock);
        })
        .WithName("UpdateAuditItemDestination")
        .WithTags("Grupo B - Cadeia Documental & Auditoria")
        .Produces<FiscalLineageBlockDto>(StatusCodes.Status200OK)
        .ProducesValidationProblem(StatusCodes.Status400BadRequest)
        .ProducesProblem(StatusCodes.Status404NotFound);

        api.MapPost("/audits/{auditId:guid}/dock-checkin", async (
            Guid auditId,
            [FromBody] DockCheckinRequest request,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(request.PhysicalStatus))
            {
                return Results.Problem(
                    title: "Status físico obrigatório.",
                    detail: "Informe a situação física aferida na portaria/doca.",
                    statusCode: StatusCodes.Status400BadRequest);
            }

            var result = await service.RegisterDockCheckinAsync(auditId, request, ct);
            return Results.Ok(result);
        })
        .WithName("RegisterDockCheckin")
        .WithTags("Grupo B - Cadeia Documental & Auditoria")
        .Produces<DockCheckinResponse>(StatusCodes.Status200OK)
        .ProducesProblem(StatusCodes.Status400BadRequest)
        .ProducesProblem(StatusCodes.Status404NotFound);

        api.MapGet("/audits/dock-checkins", async (
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var list = await service.GetDockCheckinsAsync(ct);
            return Results.Ok(list);
        })
        .WithName("GetDockCheckins")
        .WithTags("Grupo B - Cadeia Documental & Auditoria")
        .Produces<IReadOnlyList<DockCheckinDto>>(StatusCodes.Status200OK);

        // ====================================================================
        // GRUPO C — Busca de NF-e de Saída e Registro de Recusa na Doca
        // ====================================================================
        api.MapGet("/nfe-saida/by-key/{accessKey44}", async (
            string accessKey44,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var keyValidation = SefazAccessKeyValidator.Validate(accessKey44);
            if (!keyValidation.IsValid)
            {
                return Results.Problem(
                    title: "Chave de acesso SEFAZ inválida (Módulo 11).",
                    detail: keyValidation.ErrorMessage,
                    statusCode: StatusCodes.Status400BadRequest);
            }

            var nfe = await service.GetNfeSaidaByKeyAsync(accessKey44.Trim(), ct);
            if (nfe is null)
            {
                return Results.Problem(
                    title: "NF-e de saída não encontrada.",
                    detail: $"Nenhuma NF-e de saída (FinNFe=1) localizada para a chave {SefazAccessKeyValidator.MaskAccessKey(accessKey44)}.",
                    statusCode: StatusCodes.Status404NotFound);
            }

            return Results.Ok(nfe);
        })
        .WithName("GetNfeSaidaByAccessKey")
        .WithTags("Grupo C - NF-e de Saída & Recusa na Doca")
        .Produces<NfeSaidaByKeyResponse>(StatusCodes.Status200OK)
        .ProducesProblem(StatusCodes.Status400BadRequest)
        .ProducesProblem(StatusCodes.Status404NotFound);

        api.MapPost("/dock-refusals", async (
            [FromBody] CreateDockRefusalRequest request,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var (response, validation) = await service.RegisterDockRefusalAsync(request, ct);
            if (!validation.IsValid || response is null)
            {
                return Results.ValidationProblem(
                    validation.ToDictionary(),
                    title: "Erro de validação no registro de recusa na doca.",
                    statusCode: StatusCodes.Status400BadRequest);
            }

            return Results.Created($"/api/v1/audits/lineage-blocks", response);
        })
        .WithName("CreateDockRefusal")
        .WithTags("Grupo C - NF-e de Saída & Recusa na Doca")
        .Produces<DockRefusalCreatedResponse>(StatusCodes.Status201Created)
        .ProducesValidationProblem(StatusCodes.Status400BadRequest);

        // Endpoint Server-Sent Events (SSE) para notificações em tempo real (DEMO_RECUSA_DOCA)
        api.MapGet("/dock-refusals/stream", async (
            HttpContext httpContext,
            [FromServices] IDockRefusalSseBroadcaster broadcaster,
            CancellationToken ct) =>
        {
            httpContext.Response.Headers.ContentType = "text/event-stream";
            httpContext.Response.Headers.CacheControl = "no-cache";
            httpContext.Response.Headers.Connection = "keep-alive";

            await foreach (var evt in broadcaster.SubscribeAsync(ct))
            {
                var json = JsonSerializer.Serialize(evt);
                await httpContext.Response.WriteAsync($"event: DEMO_RECUSA_DOCA\ndata: {json}\n\n", ct);
                await httpContext.Response.Body.FlushAsync(ct);
            }
        })
        .WithName("StreamDockRefusalsSse")
        .WithTags("Grupo C - NF-e de Saída & Recusa na Doca");

        // ====================================================================
        // GRUPO D — Mapa Geoespacial, Relógio de Vida Útil (Q10=2) e Isócrona
        // ====================================================================
        api.MapGet("/map/isochrone", async (
            [FromQuery] double? lat,
            [FromQuery] double? lon,
            [FromQuery] string? ncm,
            [FromQuery] decimal? tempAtualC,
            [FromQuery] decimal? horasDecorridas,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            double safeLat = lat ?? -22.9099;
            double safeLon = lon ?? -47.0626;
            if (safeLat is < -90 or > 90 || safeLon is < -180 or > 180)
            {
                return Results.Problem(
                    title: "Coordenadas geográficas inválidas.",
                    detail: "Latitude deve estar entre -90 e 90 e Longitude entre -180 e 180.",
                    statusCode: StatusCodes.Status400BadRequest);
            }

            decimal safeTemp = Math.Clamp(tempAtualC ?? 11.4m, -25m, 45m);
            decimal safeElapsed = Math.Max(0m, horasDecorridas ?? 2.0m);

            var response = await service.GetIsochroneMapAsync(
                safeLat,
                safeLon,
                ncm,
                safeTemp,
                safeElapsed,
                ct);

            return Results.Ok(response);
        })
        .WithName("GetMapIsochrone")
        .WithTags("Grupo D - Mapa Geoespacial & Isócrona Q10=2")
        .Produces<IsochroneMapResponse>(StatusCodes.Status200OK)
        .ProducesProblem(StatusCodes.Status400BadRequest);

        // ====================================================================
        // GRUPO E — Parâmetros Científicos e Fatores
        // ====================================================================
        api.MapGet("/parameters", async (
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var parameters = await service.GetParametersAsync(ct);
            return Results.Ok(parameters);
        })
        .WithName("GetSystemParameters")
        .WithTags("Grupo E - Parâmetros Científicos & Fatores")
        .Produces<SystemParametersResponse>(StatusCodes.Status200OK);

        api.MapPost("/parameters/emission-factors", async (
            [FromBody] CreateEmissionFactorRequest request,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(request.NcmPrefix) || string.IsNullOrWhiteSpace(request.CategoryName))
            {
                return Results.Problem(
                    title: "Dados obrigatórios ausentes.",
                    detail: "Informe o prefixo NCM e o nome da categoria.",
                    statusCode: StatusCodes.Status400BadRequest);
            }

            var created = await service.CreateEmissionFactorAsync(request, ct);
            return Results.Created($"/api/v1/parameters/emission-factors/{created.Id}", created);
        })
        .WithName("CreateEmissionFactor")
        .WithTags("Grupo E - Parâmetros Científicos & Fatores")
        .Produces<EmissionFactorDto>(StatusCodes.Status201Created);

        api.MapPut("/parameters/emission-factors/{id:guid}", async (
            Guid id,
            [FromBody] UpdateEmissionFactorRequest request,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var validation = UpdateEmissionFactorValidator.Validate(request);
            if (!validation.IsValid)
            {
                return Results.ValidationProblem(
                    validation.ToDictionary(),
                    title: "Parâmetros de fator de emissão inválidos.",
                    statusCode: StatusCodes.Status400BadRequest);
            }

            var updated = await service.UpdateEmissionFactorAsync(id, request, ct);
            if (updated is null)
            {
                return Results.Problem(
                    title: "Fator de emissão não encontrado.",
                    detail: $"Nenhum registro localizado em 'emission_factors' com o Id '{id}'.",
                    statusCode: StatusCodes.Status404NotFound);
            }

            return Results.Ok(updated);
        })
        .WithName("UpdateEmissionFactorById")
        .WithTags("Grupo E - Parâmetros Científicos & Fatores")
        .Produces<EmissionFactorDto>(StatusCodes.Status200OK)
        .ProducesValidationProblem(StatusCodes.Status400BadRequest)
        .ProducesProblem(StatusCodes.Status404NotFound);

        api.MapDelete("/parameters/emission-factors/{id:guid}", async (
            Guid id,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var removed = await service.DeleteEmissionFactorAsync(id, ct);
            return removed ? Results.NoContent() : Results.NotFound();
        })
        .WithName("DeleteEmissionFactorById")
        .WithTags("Grupo E - Parâmetros Científicos & Fatores");

        api.MapPost("/parameters/transport-factors", async (
            [FromBody] UpsertTransportEmissionFactorRequest request,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(request.Code) || string.IsNullOrWhiteSpace(request.Description))
            {
                return Results.Problem(
                    title: "Dados obrigatórios ausentes.",
                    detail: "Informe o código e a descrição do fator de transporte.",
                    statusCode: StatusCodes.Status400BadRequest);
            }

            var created = await service.CreateTransportFactorAsync(request, ct);
            return Results.Created($"/api/v1/parameters/transport-factors/{created.Id}", created);
        })
        .WithName("CreateTransportFactor")
        .WithTags("Grupo E - Parâmetros Científicos & Fatores")
        .Produces<TransportEmissionFactorDto>(StatusCodes.Status201Created);

        api.MapPut("/parameters/transport-factors/{id:guid}", async (
            Guid id,
            [FromBody] UpsertTransportEmissionFactorRequest request,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var updated = await service.UpdateTransportFactorAsync(id, request, ct);
            return updated is not null ? Results.Ok(updated) : Results.NotFound();
        })
        .WithName("UpdateTransportFactorById")
        .WithTags("Grupo E - Parâmetros Científicos & Fatores")
        .Produces<TransportEmissionFactorDto>(StatusCodes.Status200OK);

        api.MapDelete("/parameters/transport-factors/{id:guid}", async (
            Guid id,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var removed = await service.DeleteTransportFactorAsync(id, ct);
            return removed ? Results.NoContent() : Results.NotFound();
        })
        .WithName("DeleteTransportFactorById")
        .WithTags("Grupo E - Parâmetros Científicos & Fatores");

        api.MapPost("/parameters/stop-words", async (
            [FromBody] UpsertAuditStopWordRequest request,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(request.Word))
            {
                return Results.Problem(
                    title: "Palavra obrigatória.",
                    detail: "Informe a StopWord a ser cadastrada.",
                    statusCode: StatusCodes.Status400BadRequest);
            }

            var created = await service.CreateStopWordAsync(request, ct);
            return Results.Created($"/api/v1/parameters/stop-words/{created.Id}", created);
        })
        .WithName("CreateAuditStopWord")
        .WithTags("Grupo E - Parâmetros Científicos & Fatores")
        .Produces<AuditStopWordDto>(StatusCodes.Status201Created);

        api.MapPut("/parameters/stop-words/{id:guid}", async (
            Guid id,
            [FromBody] UpsertAuditStopWordRequest request,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var updated = await service.UpdateStopWordAsync(id, request, ct);
            return updated is not null ? Results.Ok(updated) : Results.NotFound();
        })
        .WithName("UpdateAuditStopWordById")
        .WithTags("Grupo E - Parâmetros Científicos & Fatores")
        .Produces<AuditStopWordDto>(StatusCodes.Status200OK);

        api.MapDelete("/parameters/stop-words/{id:guid}", async (
            Guid id,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var removed = await service.DeleteStopWordAsync(id, ct);
            return removed ? Results.NoContent() : Results.NotFound();
        })
        .WithName("DeleteAuditStopWordById")
        .WithTags("Grupo E - Parâmetros Científicos & Fatores");

        api.MapPut("/parameters/settings", async (
            [FromBody] SystemSettingsDto request,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var updated = await service.UpdateSystemSettingsAsync(request, ct);
            return Results.Ok(updated);
        })
        .WithName("UpdateSystemSettings")
        .WithTags("Grupo E - Parâmetros Científicos & Fatores")
        .Produces<SystemSettingsDto>(StatusCodes.Status200OK);

        api.MapGet("/receivers", async (
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var list = await service.GetReceiversAsync(ct);
            return Results.Ok(list);
        })
        .WithName("GetSecondaryReceivers")
        .WithTags("Grupo D - Mapa Geoespacial & Isócrona Q10=2")
        .Produces<IReadOnlyList<ReceiverDto>>(StatusCodes.Status200OK);

        api.MapPost("/receivers", async (
            [FromBody] UpsertReceiverRequest request,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(request.Nome) || string.IsNullOrWhiteSpace(request.RegiaoDoca))
            {
                return Results.Problem(
                    title: "Dados obrigatórios ausentes.",
                    detail: "Informe o nome e a região/cidade do receptor.",
                    statusCode: StatusCodes.Status400BadRequest);
            }

            var created = await service.CreateReceiverAsync(request, ct);
            return Results.Created($"/api/v1/receivers/{created.Id}", created);
        })
        .WithName("CreateSecondaryReceiver")
        .WithTags("Grupo D - Mapa Geoespacial & Isócrona Q10=2")
        .Produces<ReceiverDto>(StatusCodes.Status201Created);

        api.MapPut("/receivers/{id:guid}", async (
            Guid id,
            [FromBody] UpsertReceiverRequest request,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var updated = await service.UpdateReceiverAsync(id, request, ct);
            return updated is not null ? Results.Ok(updated) : Results.NotFound();
        })
        .WithName("UpdateSecondaryReceiver")
        .WithTags("Grupo D - Mapa Geoespacial & Isócrona Q10=2")
        .Produces<ReceiverDto>(StatusCodes.Status200OK);

        api.MapDelete("/receivers/{id:guid}", async (
            Guid id,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var removed = await service.DeleteReceiverAsync(id, ct);
            return removed ? Results.NoContent() : Results.NotFound();
        })
        .WithName("DeleteSecondaryReceiver")
        .WithTags("Grupo D - Mapa Geoespacial & Isócrona Q10=2");

        api.MapPost("/parameters/reprocess-history", async (
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var result = await service.ReprocessAuditHistoryAsync(ct);
            return Results.Ok(result);
        })
        .RequireRateLimiting("HeavyOperations")
        .WithName("ReprocessAuditHistory")
        .WithTags("Grupo E - Parâmetros Científicos & Fatores")
        .Produces<ReprocessHistoryResponse>(StatusCodes.Status200OK);

        // ====================================================================
        // GRUPO F — Documentos Fiscais Importados (Listagem Paginada & XML)
        // ====================================================================
        api.MapGet("/ingestao/documents", async (
            [FromQuery] string? busca,
            [FromQuery] string? tipo,
            [FromQuery] Guid? blocoId,
            [FromQuery] DateOnly? dataInicio,
            [FromQuery] DateOnly? dataFim,
            [FromQuery] int? page,
            [FromQuery] int? pageSize,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var filter = new ImportedDocumentsFilterQuery(
                Busca: busca,
                Tipo: tipo,
                BlocoId: blocoId,
                DataInicio: dataInicio,
                DataFim: dataFim,
                Page: Math.Max(1, page ?? 1),
                PageSize: Math.Clamp(pageSize ?? 15, 1, 100)
            );

            var response = await service.GetImportedDocumentsAsync(filter, ct);
            return Results.Ok(response);
        })
        .WithName("GetImportedFiscalDocuments")
        .WithTags("Grupo F - Documentos Fiscais Importados")
        .Produces<PaginatedImportedDocumentsResponse>(StatusCodes.Status200OK);

        api.MapGet("/ingestao/documents/{documentId:guid}", async (
            Guid documentId,
            [FromServices] ICarbonApplicationService service,
            CancellationToken ct) =>
        {
            var detail = await service.GetImportedDocumentDetailAsync(documentId, ct);
            return detail is not null
                ? Results.Ok(detail)
                : Results.Problem(
                    title: "Documento fiscal não encontrado.",
                    detail: $"Nenhum XML (NF-e 55 / CT-e 57) encontrado para o identificador '{documentId}'.",
                    statusCode: StatusCodes.Status404NotFound);
        })
        .WithName("GetImportedFiscalDocumentDetail")
        .WithTags("Grupo F - Documentos Fiscais Importados")
        .Produces<ImportedDocumentDetailDto>(StatusCodes.Status200OK)
        .ProducesProblem(StatusCodes.Status404NotFound);
    }
}

