using CarbonEngine.Api.Endpoints;
using CarbonEngine.Api.Hubs;
using CarbonEngine.Api.Pipelines;
using CarbonEngine.Core;
using CarbonEngine.Fiscal.Interfaces;
using CarbonEngine.Fiscal.Parses;
using CarbonEngine.Infrastructure;
using Microsoft.OpenApi.Models;
using CarbonEngine.Fiscal;

var builder = WebApplication.CreateBuilder(args);


// Limite de upload para ZIPs grandes de notas fiscais
builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = 200 * 1024 * 1024; // 200 MB
});

// Registra o middleware de log de requisições HTTP (opcional para capturar status code, tempo e rota)
builder.Services.AddHttpLogging(logging =>
{
    logging.LoggingFields = Microsoft.AspNetCore.HttpLogging.HttpLoggingFields.RequestMethod
                          | Microsoft.AspNetCore.HttpLogging.HttpLoggingFields.RequestPath
                          | Microsoft.AspNetCore.HttpLogging.HttpLoggingFields.ResponseStatusCode
                          | Microsoft.AspNetCore.HttpLogging.HttpLoggingFields.Duration;
});

builder.Services.AddSingleton<IFiscalIngestionQueue>(_ => new FiscalIngestionQueue(capacity: 10_000));
builder.Services.AddHostedService<FiscalIngestionWorker>();
builder.Services.AddFiscalParser();

builder.Services.AddSignalR();

builder.Services.AddCors(o => o.AddDefaultPolicy(p =>
    p.SetIsOriginAllowed(_ => true).AllowAnyHeader().AllowAnyMethod().AllowCredentials()));


// Swagger
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "CarbonEngine API",
        Version = "v1"
    });
});

var app = builder.Build();

// Middleware para logar as chamadas HTTP que chegam na API
app.UseHttpLogging();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(c => c.SwaggerEndpoint("/swagger/v1/swagger.json", "CarbonEngine API v1"));
}

app.UseCors();

app.MapIngestionEndpoints();
app.MapHub<IngestionHub>("/hubs/ingestao");

app.Run();