namespace DarKhadija.Api.IntegrationTests.Fixtures;

internal static class Governorates
{
    /// <summary>Delivers to these governorates, by their place in the list (Cairo is 0), and to no others. Gives every id.</summary>
    public static async Task<int[]> DeliverToAsync(this Browser owner, params int[] places)
    {
        var shipping = (await owner.GetAsync("/settings")).Ok().Json.GetProperty("shipping");
        int[] ids = [.. shipping.GetProperty("governorates").EnumerateArray().Select(row => row.GetProperty("id").GetInt32())];
        (await owner.PutAsync("/settings/shipping", new ShippingBody(Version: shipping.GetProperty("version").GetInt32())
        {
            Governorates = [.. ids.Select((id, place) => new GovernorateBody(id, 50, 1, 3, places.Contains(place)))],
        })).Ok();
        return ids;
    }
}
