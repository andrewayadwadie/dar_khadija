using System.Net;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>The test server has no network, so the address comes from <see cref="Browser.AddressHeader"/>.</summary>
internal sealed class CallerAddress : IStartupFilter
{
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
    {
        app.Use((context, rest) =>
        {
            if (IPAddress.TryParse(context.Request.Headers[Browser.AddressHeader].ToString(), out var address))
            {
                context.Connection.RemoteIpAddress = address;
            }

            return rest(context);
        });
        next(app);
    };
}
