using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Api.IntegrationTests.Search;
using DarKhadija.Application.Abstractions.Auth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>
/// T047: SC-002a, a sign-in that merges a full bag, and SC-001 of 009 again now that a customer's bag is in SQL. Filling the shop takes
/// minutes, so it runs only with CUSTOMER_SPEED=1, and alone. The whole request is timed, not only the merge.
/// </summary>
public sealed class CustomerSpeedTests(Backing backing, ITestOutputHelper output)
{
    private const int Customers = 20;
    private const int Lines = 30;
    private const int Favorites = 200;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Merging_30_lines_and_adding_to_them_is_quick_in_a_shop_of_20000_products()
    {
        Assert.SkipUnless(Environment.GetEnvironmentVariable("CUSTOMER_SPEED") == "1", "Set CUSTOMER_SPEED=1 to measure.");
        var messages = new FakeOtpSender();
        await using var api = await AdminApi.StartAsync(backing, services: all => all.AddSingleton<IOtpSender>(messages));
        await SearchSpeedTests.FillAsync(api, await api.SignInAsOwnerAsync());
        var bags = await Speed.BagsAsync(api, Customers, Lines);
        var liked = await api.WithDbAsync(db => db.Products
            .OrderBy(product => product.Id).Select(product => product.Id).Take(Favorites * 2).ToListAsync(Token));

        List<double> registering = [], joining = [], plain = [], adding = [], reading = [];
        foreach (var (bag, number) in bags.Select((bag, index) => (bag, index)))
        {
            var phone = $"010123456{number:00}";
            Shopper Device() => new(api, ip: $"10.1.0.{number + 1}"); // Each customer has an address of her own, or its limit of codes ends the test.

            // A new customer: everything the guest had is written into the empty account.
            var laptop = Device();
            await FillAsync(laptop, bag, liked.Take(Favorites));
            var token = (await ProveAsync(laptop, phone)).Answer.Text("registrationToken");
            registering.Add(await Speed.TimeAsync(() => laptop.RegisterAsync(token)));
            Assert.Equal(Lines, (await laptop.CartAsync()).Length);

            foreach (var variant in bag)
            {
                adding.Add(await Speed.TimeAsync(() => laptop.AddAsync(variant)));
            }

            for (var read = 0; read < 10; read++)
            {
                reading.Add(await Speed.TimeAsync(() => laptop.BagAsync()));
            }

            // Another device brings the same 30 lines: 15 are added to her own, 15 come back.
            foreach (var variant in bag.Skip(Lines / 2))
            {
                (await laptop.RemoveAsync(variant)).Ok();
            }

            var mobile = Device();
            await FillAsync(mobile, bag, liked.Skip(Favorites / 2).Take(Favorites));
            joining.Add((await ProveAsync(mobile, phone)).Took);
            Assert.Equal(
                bag.Select((variant, index) => (variant, index < Lines / 2 ? 3 : 1)).Order(), (await mobile.CartAsync()).Order());
            Assert.Equal(Favorites, (await mobile.FavoritesAsync()).Length);

            // Nothing to merge: what the sign-in itself costs.
            plain.Add((await ProveAsync(Device(), phone)).Took);
        }

        var registered = output.Report("registering with a guest bag of 30 lines and 200 favourites", registering);
        var joined = output.Report("signing in, 30 lines and 200 favourites joined with the account's", joining);
        output.Report("signing in with nothing to merge", plain);
        var added = output.Report("one more piece with 30 lines in the bag", adding);
        output.Report("reading a bag of 30 lines", reading);

        Assert.InRange(registered, 0, 300); // SC-002a
        Assert.InRange(joined, 0, 300);
        Assert.InRange(added, 0, 150); // SC-001 of 009

        async Task<(Answer Answer, double Took)> ProveAsync(Shopper shopper, string phone)
        {
            api.Clock.Advance(TimeSpan.FromMinutes(1)); // A phone gets one code a minute.
            var challenge = (await shopper.SendCodeAsync(phone)).Ok().Text("challengeId");
            var answer = default(Answer)!;
            var took = await Speed.TimeAsync(async () => answer = await shopper.VerifyAsync(challenge, messages.Code));
            return (answer, took);
        }
    }

    private static async Task FillAsync(Shopper guest, List<int> bag, IEnumerable<int> liked)
    {
        foreach (var variant in bag)
        {
            (await guest.AddAsync(variant)).Ok();
        }

        await guest.KeepFavoritesAsync(liked);
    }
}
