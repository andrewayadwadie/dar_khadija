using DarKhadija.Api.Endpoints;
using DarKhadija.Api.Middleware;
using DarKhadija.Api.OpenApi;
using DarKhadija.Application;
using DarKhadija.Infrastructure;
using Microsoft.AspNetCore.HttpOverrides;
using Scalar.AspNetCore;
using Serilog;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(options => options.AddServerHeader = false);

builder.Services.AddSerilog((services, logging) => logging
    .ReadFrom.Configuration(builder.Configuration)
    .Enrich.FromLogContext(), preserveStaticLogger: true);

builder.Services.AddApplication();
builder.Services.AddInfrastructure();
if (builder.Environment.IsDevelopment())
{
    builder.Services.AddDatabaseInitializer();
}

builder.Services.AddApiOpenApi();
builder.Services.AddRateLimiter(options => options.UseApiErrors()); // Policies arrive with the endpoints that need them.
builder.Services.AddResponseCompression();
builder.Services.Configure<ForwardedHeadersOptions>(options =>
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto);
builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy
    .WithOrigins(builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? [])
    .AllowAnyHeader()
    .AllowAnyMethod()
    .AllowCredentials()
    .WithExposedHeaders(CorrelationId.HeaderName, "Retry-After")));

var app = builder.Build();

app.UseForwardedHeaders();
app.UseCorrelationId();
app.UseSerilogRequestLogging();
app.UseResponseCompression();
app.UseApiErrors();
app.UseCors();
app.UseRateLimiter();

app.MapHealth();
app.MapEndpointGroups();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

await app.RunAsync();
