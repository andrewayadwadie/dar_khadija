namespace DarKhadija.Api.Endpoints;

/// <summary>The endpoints of one feature. Implementations are found automatically.</summary>
internal interface IEndpointGroup
{
    /// <param name="api">The /api/v1 group.</param>
    void Map(IEndpointRouteBuilder api);
}

internal static class EndpointGroupExtensions
{
    public static void MapEndpointGroups(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1");
        var groups = typeof(IEndpointGroup).Assembly.GetTypes()
            .Where(type => type is { IsClass: true, IsAbstract: false } && type.IsAssignableTo(typeof(IEndpointGroup)));

        foreach (var group in groups)
        {
            ((IEndpointGroup)Activator.CreateInstance(group)!).Map(api);
        }
    }
}
