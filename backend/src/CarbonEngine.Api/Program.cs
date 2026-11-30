using System.Threading.RateLimiting;
using CarbonEngine.Api.Application.Services;
using CarbonEngine.Api.Endpoints;
using CarbonEngine.Api.Hubs;
using CarbonEngine.Api.Infrastructure;
using CarbonEngine.Api.Pipelines;
using CarbonEngine.Api.Services;
using CarbonEngine.Core;
using CarbonEngine.Core.Interfaces;
using CarbonEngine.Core.Queues;
using CarbonEngine.Fiscal;
using CarbonEngine.Fiscal.Interfaces;
using CarbonEngine.Fiscal.Parses;
using CarbonEngine.Infrastructure;
using CarbonEngine.Infrastructure.Persistence;
using CarbonEngine.Infrastructure.Repositories;
using CarbonEngine.Intelligence.Services;
using CarbonEngine.Queues;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);

// Limite de upload alinhado ao endpoint de ingestão (50 MB máx. contra exaustão de memória)
builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = 50 * 1024 * 1024; // 50 MB
});

// Registra o middleware de log de requisições HTTP (status code, tempo e rota sem vazar payload XML)
builder.Services.AddHttpLogging(logging =>
{
    logging.LoggingFields = Microsoft.AspNetCore.HttpLogging.HttpLoggingFields.RequestMethod
                          | Microsoft.AspNetCore.HttpLogging.HttpLoggingFields.RequestPath
                          | Microsoft.AspNetCore.HttpLogging.HttpLoggingFields.ResponseStatusCode
                          | Microsoft.AspNetCore.HttpLogging.HttpLoggingFields.Duration;
});

// Tratamento global de erros via IExceptionHandler (RFC 7807 ProblemDetails sem expor StackTrace em produção)
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

// Cache em memória para parâmetros científicos e fatores de emissão
builder.Services.AddMemoryCache();

// Filas, Repositórios, Workers e Serviços de Domínio existentes (mantidos intactos)
builder.Services.AddSingleton<IFiscalIngestionQueue>(_ => new FiscalIngestionQueue(capacity: 2_500));
builder.Services.AddScoped<IFiscalDocumentRepository, FiscalDocumentRepository>();
builder.Services.AddHostedService<FiscalIngestionWorker>();
builder.Services.AddFiscalParser();
builder.Services.AddSingleton<IReturnAuditQueue, ReturnAuditQueue>();
builder.Services.AddHostedService<FiscalAuditWorker>();
builder.Services.AddScoped<IAuditRepository, AuditRepository>();
builder.Services.AddScoped<IAuditOrchestrator, AuditOrchestrator>();
builder.Services.AddSingleton<ReturnAuditAnalyzer>();
builder.Services.AddScoped<ReturnAuditProcessor>();
builder.Services.AddScoped<IRouteDistanceCacheStore, PostgresRouteDistanceCacheStore>();
builder.Services.AddScoped<IRouteDistanceService, RouteDistanceService>();
builder.Services.AddHttpClient("OsrmEnrichment");
builder.Services.AddHostedService<RouteDistanceEnrichmentWorker>();

// Camada Application (DTOs, Validators, Services, SSE Broadcaster)
builder.Services.AddSingleton<IDockRefusalSseBroadcaster, DockRefusalSseBroadcaster>();
builder.Services.AddScoped<ICarbonApplicationService, CarbonApplicationService>();

builder.Services.AddSignalR();

// CORS restritivo (OWASP A05): aceita apenas origens explícitas em Cors:AllowedOrigins e loopback local (quando habilitado)
var configuredOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
var allowedOriginSet = new HashSet<string>(
    configuredOrigins.Where(o => !string.IsNullOrWhiteSpace(o)).Select(o => o.Trim().TrimEnd('/')),
    StringComparer.OrdinalIgnoreCase);
var allowLoopbackOrigins = builder.Environment.IsDevelopment() ||
    builder.Configuration.GetValue<bool>("Cors:AllowLoopback", true);

builder.Services.AddCors(o => o.AddDefaultPolicy(p =>
    p.SetIsOriginAllowed(origin =>
    {
        if (string.IsNullOrWhiteSpace(origin)) return false;
        var normalized = origin.Trim().TrimEnd('/');
        if (allowedOriginSet.Contains(normalized)) return true;
        if (allowLoopbackOrigins &&
            Uri.TryCreate(normalized, UriKind.Absolute, out var uri) &&
            (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps) &&
            uri.IsLoopback)
        {
            return true;
        }
        return false;
    })
    .AllowAnyHeader()
    .AllowAnyMethod()
    .AllowCredentials()));

// Suporte opcional e seguro a proxy reverso (Cloudflare / Nginx / Render) para Rate Limiting fiel por IP real
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.ForwardLimit = 1;
});

// Rate Limiting nativo (.NET 9): política ampla para leitura + política restrita para upload/reprocessamento pesado
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    options.OnRejected = async (context, cancellationToken) =>
    {
        context.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        context.HttpContext.Response.ContentType = "application/problem+json";

        if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
        {
            context.HttpContext.Response.Headers.RetryAfter =
                ((int)Math.Ceiling(retryAfter.TotalSeconds)).ToString();
        }

        var problem = new ProblemDetails
        {
            Status = StatusCodes.Status429TooManyRequests,
            Title = "Limite de requisições excedido (Rate Limit).",
            Detail = "Muitas operações em sequência. Aguarde alguns segundos antes de tentar novamente."
        };

        await context.HttpContext.Response.WriteAsJsonAsync(problem, cancellationToken);
    };

    // Limite global por IP (folgado para navegação e polling temporário: 180 req/min)
    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
    {
        if (HttpMethods.IsOptions(httpContext.Request.Method))
        {
            return RateLimitPartition.GetNoLimiter("cors-preflight");
        }

        var ip = httpContext.Connection.RemoteIpAddress?.ToString() ?? "local";
        return RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: $"global:{ip}",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 180,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            });
    });

    // Política estrita para operações pesadas de I/O e CPU (upload de .ZIP e reprocessamento histórico)
    options.AddPolicy("HeavyOperations", httpContext =>
    {
        var ip = httpContext.Connection.RemoteIpAddress?.ToString() ?? "local";
        return RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: $"heavy:{ip}",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 6,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            });
    });
});

builder.Services.AddDbContext<CarbonDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("POSTGRES_CONNECTION"))
           .UseSnakeCaseNamingConvention());

// Swagger / OpenAPI
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "CarbonEngine API",
        Version = "v1",
        Description = "Web API B2B para Processamento Fiscal (NF-e 55 / CT-e 57), Auditoria de Integridade (R01-R12) e Mitigação de Escopo 3."
    });
});

var app = builder.Build();

// Garante tabelas auxiliares (secondary_receivers, system_settings) e seeds multi-estado no Postgres
await app.EnsureAuxiliaryTablesAndSeedsAsync();

// Middleware global de ProblemDetails (RFC 7807)
app.UseExceptionHandler();

// Só confia em X-Forwarded-For quando explicitamente atrás de proxy reverso controlado (evita spoofing de IP)
if (app.Configuration.GetValue<bool>("Security:TrustForwardedHeaders", false))
{
    app.UseForwardedHeaders();
}

// Middleware para logar as chamadas HTTP que chegam na API
app.UseHttpLogging();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(c => c.SwaggerEndpoint("/swagger/v1/swagger.json", "CarbonEngine API v1"));
}

app.UseCors();

// Validação de integridade e autenticidade HMAC-SHA256 nas rotas /api/*
app.UseMiddleware<HmacAuthMiddleware>();

// Rate Limiting global e por política ("HeavyOperations")
app.UseRateLimiter();

// Endpoints existentes e novos endpoints v1 (Grupos A, B, C, D, E e F)
app.MapIngestionEndpoints();
app.MapCarbonApiEndpoints();
app.MapHub<IngestionHub>("/hubs/ingestao");

app.Run();