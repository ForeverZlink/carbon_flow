using System.IO.Compression;
using System.Xml;
using CarbonEngine.Core.Domain;
using CarbonEngine.Core.Queues;
using CarbonEngine.Core.Security;
using CarbonEngine.Infrastructure;
using CarbonEngine.Infrastructure.Entities;
using CarbonEngine.Infrastructure.Persistence;
using CarbonEngine.Queues;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CarbonEngine.Api.Endpoints;

public static class IngestionEndpoints
{
    private const long MaxUploadBytes = 50L * 1024 * 1024;         // tamanho máx. do .zip (proteção anti-DoS)
    private const long MaxEntryBytes = 5L * 1024 * 1024;           // por XML descompactado
    private const long MaxTotalBytes = 100L * 1024 * 1024;         // soma descompactada por lote em memória
    private const int MaxEntries = 5_000;

    public static void MapIngestionEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/v1/ingestao/upload-zip", async (
            IFormFile? file,
            [FromForm] Guid? loteId,
            [FromServices] IFiscalIngestionQueue queue,
            CancellationToken ct) =>
        {
            if (file is null || file.Length == 0)
                return Results.BadRequest(new { error = "Arquivo ZIP não fornecido." });

            if (!file.FileName.EndsWith(".zip", StringComparison.OrdinalIgnoreCase))
                return Results.BadRequest(new { error = "O arquivo deve ser um .ZIP contendo XMLs fiscais." });

            // O cliente pode gerar o loteId, entrar no grupo do SignalR e só depois subir o arquivo
            var lote = loteId is { } id && id != Guid.Empty ? id : Guid.NewGuid();

            int enfileirados = 0;
            int ignorados = 0;
            long totalBytes = 0;

            try
            {
                await using var stream = file.OpenReadStream();
                using var archive = new ZipArchive(stream, ZipArchiveMode.Read);

                if (archive.Entries.Count > MaxEntries)
                    return Results.BadRequest(new { error = $"ZIP com entradas demais (máx. {MaxEntries})." });

                // Filtra antes para já saber o TotalNoLote exato
                var validEntries = archive.Entries.Where(IsXmlValido).ToList();
                ignorados = archive.Entries.Count - validEntries.Count;
                int totalNoLote = validEntries.Count;

                if (totalNoLote == 0)
                    return Results.BadRequest(new { error = "Nenhum XML encontrado no ZIP." });

                // Pré-valida tamanho declarado antes de começar a enfileirar
                var oversized = validEntries.FirstOrDefault(e => e.Length > MaxEntryBytes);
                if (oversized is not null)
                    return Results.BadRequest(new { error = $"'{oversized.FullName}' excede {MaxEntryBytes / 1024 / 1024} MB." });

                foreach (var entry in validEntries)
                {
                    ct.ThrowIfCancellationRequested();

                    // Lê limitando o que realmente é descompactado (entry.Length pode mentir)
                    var content = await ReadLimitedAsync(entry, MaxEntryBytes, ct);

                    totalBytes += content.Length;
                    if (totalBytes > MaxTotalBytes)
                        return Results.BadRequest(new { error = "Conteúdo descompactado excede o limite do lote." });

                    // Validação obrigatória OWASP contra XXE e XML Bomb / DoS
                    var xmlReaderSettings = new XmlReaderSettings
                    {
                        DtdProcessing = DtdProcessing.Prohibit,
                        XmlResolver = null,
                        MaxCharactersInDocument = 5_000_000
                    };
                    try
                    {
                        using var xmlStream = new MemoryStream(content, writable: false);
                        using var xmlReader = XmlReader.Create(xmlStream, xmlReaderSettings);
                        while (xmlReader.Read()) { }
                    }
                    catch (XmlException)
                    {
                        ignorados++;
                        continue;
                    }

                    // Channel bounded: se o worker estiver lento, aqui espera (backpressure)
                    await queue.EnqueueAsync(new FiscalXmlItem(
                        LoteId: lote,
                        FileName: entry.FullName,
                        Content: content,
                        TotalNoLote: totalNoLote), ct);

                    enfileirados++;
                }
            }
            catch (InvalidDataException ex)
            {
                return Results.BadRequest(new { error = $"ZIP inválido ou corrompido: {ex.Message}" });
            }

            return Results.Accepted($"/api/v1/ingestao/lotes/{lote}", new
            {
                loteId = lote,
                totalEnfileirados = enfileirados,
                ignorados,
                mensagem = "Lote recebido. Conecte ao SignalR para telemetria em tempo real."
            });
        })
        .DisableAntiforgery()
        .RequireRateLimiting("HeavyOperations")
        .WithMetadata(new RequestSizeLimitAttribute(MaxUploadBytes))
        .WithMetadata(new RequestFormLimitsAttribute { MultipartBodyLengthLimit = MaxUploadBytes });

        // Endpoint leve para polling temporário pós-upload (encerra no cliente assim que concluido == true)
        app.MapGet("/api/v1/ingestao/status", async (
            [FromServices] IFiscalIngestionQueue ingestionQueue,
            [FromServices] IReturnAuditQueue auditQueue,
            [FromServices] CarbonDbContext dbContext,
            CancellationToken ct) =>
        {
            int xmlsNaFila = ingestionQueue.PendingCount;
            int auditoriasNaFila = auditQueue.PendingCount;
            int auditoriasPendentesBanco = await dbContext.AuditEntities
                .AsNoTracking()
                .CountAsync(a => a.Active && a.ProcessingStatus != ProcessingStatus.Completed && a.ProcessingStatus != ProcessingStatus.Failed, ct);

            int totalPendentes = xmlsNaFila + auditoriasNaFila + auditoriasPendentesBanco;

            return Results.Ok(new
            {
                xmlsNaFila,
                auditoriasNaFila,
                auditoriasPendentesBanco,
                totalPendentes,
                concluido = totalPendentes == 0,
                verificadoEmUtc = DateTimeOffset.UtcNow
            });
        })
        .WithName("GetIngestionQueueStatus")
        .WithTags("Grupo F - Documentos Fiscais Importados");
    }

    private static bool IsXmlValido(ZipArchiveEntry entry)
    {
        if (string.IsNullOrEmpty(entry.Name)) return false; // diretório
        if (entry.FullName.StartsWith("__MACOSX/", StringComparison.OrdinalIgnoreCase)) return false;
        if (entry.Name.StartsWith("._", StringComparison.Ordinal)) return false;
        if (entry.Length == 0) return false;
        return entry.Name.EndsWith(".xml", StringComparison.OrdinalIgnoreCase);
    }

    private static async Task<byte[]> ReadLimitedAsync(ZipArchiveEntry entry, long limit, CancellationToken ct)
    {
        await using var entryStream = entry.Open();
        using var ms = new MemoryStream((int)Math.Min(entry.Length, limit));

        var buffer = new byte[81920];
        long total = 0;
        int read;

        while ((read = await entryStream.ReadAsync(buffer, ct)) > 0)
        {
            total += read;
            if (total > limit)
                throw new InvalidDataException($"'{entry.FullName}' excede o limite descompactado.");
            ms.Write(buffer, 0, read);
        }

        return ms.ToArray();
    }
}