using DarKhadija.Api.IntegrationTests.Fixtures;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Search;

/// <summary>T019: SC-002. Names like a real shop's, close to each other, each searched the way people write them.</summary>
public sealed class SearchRelevanceTests(Backing backing)
{
    private const int Top = 3;

    private static readonly (string Ar, string En)[] Names =
    [
        ("فستان سهرة أسود", "Black evening dress"), ("فستان سهرة كحلي", "Navy evening dress"),
        ("فستان سهرة مطرز", "Embroidered evening dress"), ("فستان مخمل طويل", "Long velvet dress"),
        ("فستان صيفي قصير", "Short summer dress"), ("فستان كاجوال قطن", "Casual cotton dress"),
        ("فستان خطوبة وردي", "Pink engagement dress"), ("فستان شيفون مشجر", "Floral chiffon dress"),
        ("عباية سوداء مطرزة", "Embroidered black abaya"), ("عباية كتان بيج", "Beige linen abaya"),
        ("عباية مفتوحة رمادي", "Grey open abaya"), ("عباية إماراتي فاخرة", "Luxury Emirati abaya"),
        ("عباية استقبال حرير", "Silk reception abaya"), ("جلابية مغربية", "Moroccan jalabiya"),
        ("جلابية بيت قطن", "Cotton home jalabiya"), ("قفطان مغربي ذهبي", "Golden Moroccan kaftan"),
        ("بلوزة ساتان بيضاء", "White satin blouse"), ("بلوزة شيفون بأكمام واسعة", "Wide sleeve chiffon blouse"),
        ("بلوزة كتان أساسية", "Basic linen blouse"), ("قميص أبيض كلاسيكي", "Classic white shirt"),
        ("قميص جينز أزرق", "Blue denim shirt"), ("تنورة بليسيه طويلة", "Long pleated skirt"),
        ("تنورة جلد قصيرة", "Short leather skirt"), ("تنورة ميدي مشجرة", "Floral midi skirt"),
        ("بنطلون واسع أسود", "Black wide trousers"), ("بنطلون جينز كلاسيكي", "Classic denim trousers"),
        ("بنطلون قماش رسمي", "Formal fabric trousers"), ("جاكيت جلد بني", "Brown leather jacket"),
        ("جاكيت جينز قصير", "Short denim jacket"), ("بليزر رسمي كحلي", "Navy formal blazer"),
        ("معطف صوف طويل", "Long wool coat"), ("معطف شتوي بحزام", "Belted winter coat"),
        ("كارديجان تريكو", "Knitted cardigan"), ("بلوفر صوف ناعم", "Soft wool pullover"),
        ("طرحة شيفون سادة", "Plain chiffon scarf"), ("طرحة قطن مطبوعة", "Printed cotton scarf"),
        ("حجاب كريب أسود", "Black crepe hijab"), ("شال كشمير", "Cashmere shawl"),
        ("حقيبة يد جلد", "Leather handbag"), ("حقيبة سهرة لامعة", "Shiny evening bag"),
        ("حذاء كعب عالي", "High heel shoes"), ("صندل صيفي مسطح", "Flat summer sandals"),
    ];

    [Fact]
    public async Task Nine_in_ten_names_are_in_the_first_three_however_they_are_spelled()
    {
        await using var api = await AdminApi.StartAsync(backing, settings: new() { ["Search:ReadsPer10Seconds"] = "100000" });
        var catalog = await StartAsync(await api.SignInAsOwnerAsync(), "Everything");
        var products = new List<(int Id, string Ar, string En)>();
        foreach (var (ar, en) in Names)
        {
            products.Add((Id(await catalog.PublishedAsync(catalog.Body(en) with { NameAr = ar })), ar, en));
        }

        Assert.True(products.Count >= 40);
        var missed = new List<string>();
        var searches = 0;
        foreach (var (id, ar, en) in products)
        {
            foreach (var typed in Spellings(ar).Append(en).Append(en.ToUpperInvariant()).Distinct())
            {
                searches++;
                var page = await api.ReadPublicAsync($"/products?pageSize={Top}&q={Uri.EscapeDataString(typed)}");
                if (!page.GetProperty("items").EnumerateArray().Select(Id).Contains(id))
                {
                    missed.Add(typed);
                }
            }
        }

        Assert.True(missed.Count <= searches * 0.1, $"{missed.Count} of {searches} missed: {string.Join("، ", missed)}");
    }

    /// <summary>As the shop writes it, and as phones and hurried hands do.</summary>
    private static IEnumerable<string> Spellings(string name)
    {
        var plain = name.Replace('أ', 'ا').Replace('إ', 'ا').Replace('آ', 'ا');
        yield return name;
        yield return plain;
        yield return name.Replace('ة', 'ه');
        yield return plain.Replace('ة', 'ه').Replace('ي', 'ى');
        yield return string.Concat(name.Select((letter, at) => at == 1 ? $"{letter}ـــ" : $"{letter}")); // Tatweel.
        yield return string.Join(' ', name.Split(' ').Select(word => word.Insert(1, "\u064E"))); // Fatha.
        yield return string.Join(' ', name.Split(' ').Select(word => "ال" + word));
        yield return string.Join(' ', name.Split(' ').Reverse());

        // Two letters swapped in the first word.
        yield return string.Concat(name.AsSpan(0, 1), name.AsSpan(2, 1), name.AsSpan(1, 1), name.AsSpan(3));
    }
}
