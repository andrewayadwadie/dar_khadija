using DarKhadija.Api.Auth;
using DarKhadija.Api.Commands;
using DarKhadija.Api.Endpoints;
using DarKhadija.Api.Middleware;
using DarKhadija.Api.OpenApi;
using DarKhadija.Application;
using DarKhadija.Infrastructure;
using Microsoft.AspNetCore.Cors.Infrastructure;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.FileProviders;
using Scalar.AspNetCore;
using Serilog;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(options => options.AddServerHeader = false);

builder.Services.AddSerilog((services, logging) => logging
    .ReadFrom.Configuration(builder.Configuration)
    .ReadFrom.Services(services)
    .Enrich.FromLogContext(), preserveStaticLogger: true);

builder.Services.AddApplication();
builder.Services.AddInfrastructure();
if (builder.Environment.IsDevelopment())
{
    builder.Services.AddDatabaseInitializer();
}

builder.Services.AddAdminAuth();
builder.Services.AddApiOpenApi();
builder.Services.AddRateLimiter(options =>
{
    options.UseApiErrors();
    options.AddAdminPolicies();
    options.AddSearchPolicies();
});
builder.Services.AddResponseCompression();
builder.Services.Configure<ForwardedHeadersOptions>(options =>
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto);
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy => Allow(policy, "Cors:Origins"));
    // Separate, so a page of the storefront can never read an answer meant for an admin.
    options.AddPolicy(AdminAuth.CorsPolicy, policy => Allow(policy, "Cors:AdminOrigins"));
});

var app = builder.Build();

if (args is ["admin", .. var command])
{
    return await AdminCommands.RunAsync(app.Services, command, AdminConsole.Create());
}

app.Services.CheckAuthKeys();

app.UseForwardedHeaders();
app.UseCorrelationId();
// Without its own logger it would write to the static one, which is not set up here.
app.UseSerilogRequestLogging(options => options.Logger = app.Services.GetRequiredService<Serilog.ILogger>());
app.UseResponseCompression();
app.UseApiErrors();
app.UseCors();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

if (app.Environment.IsDevelopment() && app.Services.LocalUploadsFolder() is { } uploads)
{
    // In production the images come from R2, never from this API.
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = new PhysicalFileProvider(uploads),
        RequestPath = "/uploads",
        OnPrepareResponse = file => file.Context.Response.Headers.XContentTypeOptions = "nosniff",
    });
}

app.MapHealth();
app.MapEndpointGroups();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

await app.RunAsync();
return 0;

void Allow(CorsPolicyBuilder policy, string setting) => policy
    .WithOrigins(builder.Configuration.GetSection(setting).Get<string[]>() ?? [])
    .AllowAnyHeader()
    .AllowAnyMethod()
    .AllowCredentials()
    .WithExposedHeaders(CorrelationId.HeaderName, "Retry-After");
