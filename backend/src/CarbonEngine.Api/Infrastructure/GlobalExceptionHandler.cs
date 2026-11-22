using CarbonEngine.Core.Security;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace CarbonEngine.Api.Infrastructure;

/// <summary>
/// Tratamento global de exceções via IExceptionHandler retornando ProblemDetails (RFC 7807)
/// sem expor StackTrace em produção e mascarando chaves fiscais nos logs (LGPD / OWASP).
/// </summary>
public sealed class GlobalExceptionHandler(
    ILogger<GlobalExceptionHandler> logger,
    IHostEnvironment environment) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var sanitizedMessage = SefazAccessKeyValidator.MaskKeysInText(exception.Message);

        logger.LogError(
            "Exceção não tratada em {Method} {Path} | Tipo: {ExceptionType} | Mensagem: {SanitizedMessage}",
            httpContext.Request.Method,
            httpContext.Request.Path,
            exception.GetType().Name,
            sanitizedMessage);

        var (statusCode, title, detail) = exception switch
        {
            ArgumentException or FormatException => (
                StatusCodes.Status400BadRequest,
                "Requisição inválida.",
                sanitizedMessage),
            KeyNotFoundException => (
                StatusCodes.Status404NotFound,
                "Recurso não encontrado.",
                sanitizedMessage),
            InvalidOperationException => (
                StatusCodes.Status422UnprocessableEntity,
                "Não foi possível processar a operação de negócio.",
                sanitizedMessage),
            OperationCanceledException => (
                StatusCodes.Status499ClientClosedRequest,
                "Requisição cancelada pelo cliente.",
                "A operação foi interrompida antes da conclusão."),
            _ => (
                StatusCodes.Status500InternalServerError,
                "Erro interno no servidor CarbonEngine.",
                environment.IsDevelopment()
                    ? sanitizedMessage
                    : "Ocorreu um erro inesperado ao processar sua solicitação. Consulte o identificador de rastreio.")
        };

        var problemDetails = new ProblemDetails
        {
            Status = statusCode,
            Title = title,
            Detail = detail,
            Instance = $"{httpContext.Request.Method} {httpContext.Request.Path}"
        };

        problemDetails.Extensions["traceId"] = httpContext.TraceIdentifier;
        problemDetails.Extensions["timestampUtc"] = DateTimeOffset.UtcNow;

        httpContext.Response.StatusCode = statusCode;
        httpContext.Response.ContentType = "application/problem+json";
        await httpContext.Response.WriteAsJsonAsync(problemDetails, cancellationToken);

        return true;
    }
}

