using DarKhadija.Application.Problems;

namespace DarKhadija.Application.Tests.Problems;

/// <summary>T054: what leaves the shop for the error tracker names nobody (016 FR-006).</summary>
public sealed class ProblemTextTests
{
    [Theory]
    // Email addresses
    [InlineData("No account for nada.ali+shop@example.com.eg here", "No account for [email] here")]
    // Digits in both scripts, also written as people write a phone number
    [InlineData("Undeliverable to 201012345678", "Undeliverable to [number]")]
    [InlineData("Undeliverable to +20 101 234 5678.", "Undeliverable to [number].")]
    [InlineData("Undeliverable to 0101-234-5678", "Undeliverable to [number]")]
    [InlineData("Code ٤٨٢٩١٣ is wrong", "Code [number] is wrong")]
    [InlineData("Status 503 after 1200 ms at try 3", "Status 503 after 1200 ms at try 3")]
    // Addresses with a query
    [InlineData("GET /ar/search?q=dress&color=3 failed", "GET /ar/search failed")]
    [InlineData("Failed to fetch https://shop.example/api/v1/products?q=sara#top now", "Failed to fetch https://shop.example/api/v1/products now")]
    [InlineData("Loading '/ar/c/x?utm_source=a' failed", "Loading '/ar/c/x' failed")]
    [InlineData("Is it there? Nobody knows", "Is it there? Nobody knows")]
    // What a parser quotes from her text, and everything in Arabic: our own messages are in English
    [InlineData("Unexpected token 'S', \"Sara lives\" is not valid JSON", "Unexpected token 'S', [text] is not valid JSON")]
    [InlineData("The input string 'سارة محمود، المعادي' was not in a correct format.", "The input string '[text]' was not in a correct format.")]
    [InlineData("Nothing at /ar/p/%D8%B3%D8%A7%D8%B1%D8%A9 today", "Nothing at /ar/p/[text] today")]
    // Names of code stay
    [InlineData("Cannot read properties of undefined (reading 'price')", "Cannot read properties of undefined (reading 'price')")]
    [InlineData("Minified React error #418; visit https://react.dev/errors/418?args[]=Sara", "Minified React error #418; visit https://react.dev/errors/418")]
    public void Takes_out_what_may_be_personal(string text, string clean) => Assert.Equal(clean, ProblemText.Clean(text));

    [Fact]
    public void Takes_the_value_out_of_a_refused_duplicate_of_the_database()
    {
        var clean = ProblemText.Clean(
            "Cannot insert duplicate key row in object 'dbo.Customers' with unique index 'IX_Customers_PhoneE164'. " +
            "The duplicate key value is (+201012345678, Sara (Maadi), nada@example.com).\nThe statement has been terminated.");

        Assert.Equal(
            "Cannot insert duplicate key row in object 'dbo.Customers' with unique index 'IX_Customers_PhoneE164'. " +
            "The duplicate key value is [text] The statement has been terminated.",
            clean);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  \r\n ")]
    public void Says_that_there_is_no_text(string? text) => Assert.Equal("(no text)", ProblemText.Clean(text));

    [Fact]
    public void Is_one_line_of_at_most_500_characters()
    {
        var clean = ProblemText.Clean("first\r\n[12:00:00 ERR] forged\u001b[31m\t" + new string('x', 20_000));

        Assert.Equal(ProblemText.MaxLength, clean.Length);
        Assert.StartsWith("first [12:00:00 ERR] forged [31m xxx", clean);
    }

    [Theory]
    [InlineData("/ar/account/orders/[number]", "/ar/account/orders/[number]")]
    [InlineData("/[locale]/(shop)/p/[slug]", "/[locale]/(shop)/p/[slug]")]
    [InlineData("/ar/search?q=sara", "/ar/search")]
    [InlineData("/ar/p/01012345678", "/ar/p/[number]")]
    [InlineData("سارة", "[text]")]
    [InlineData(null, "(no text)")]
    public void Cleans_the_page_too(string? page, string clean) => Assert.Equal(clean, ProblemText.Clean(page));

    [Fact]
    public void Reads_only_places_in_our_code_from_a_stack_of_Chrome()
    {
        var stack = ProblemPlaces.Read(
            """
            Error: No price for Sara, 01012345678
                at PriceBlock (https://shop.example/_next/static/chunks/0a1234567b.js?dpl=abc:1:45678)
                at async Object.onClick [as press] (https://shop.example/_next/static/chunks/main.js:12:9)
                at https://shop.example/_next/static/chunks/other.js:3:4
                at eval (https://shop.example/ar/account/orders/DK-261227-0007:1:20)
                at سارة (https://shop.example/a.js:1:2)
                at <anonymous>
            """);

        Assert.Equal(
            [
                new ProblemPlace("PriceBlock", "/_next/static/chunks/0a1234567b.js", 1, 45678),
                new ProblemPlace("async Object.onClick [as press]", "/_next/static/chunks/main.js", 12, 9),
                new ProblemPlace(null, "/_next/static/chunks/other.js", 3, 4),
                new ProblemPlace(null, "/a.js", 1, 2),
            ],
            stack);
    }

    [Fact]
    public void Reads_the_stacks_of_Safari_Firefox_and_Node()
    {
        Assert.Equal(
            [new ProblemPlace("addToBag", "/_next/static/chunks/a.js", 1, 200), new ProblemPlace(null, "/_next/static/chunks/b.js", 2, 3)],
            ProblemPlaces.Read("addToBag@https://shop.example/_next/static/chunks/a.js:1:200\n@https://shop.example/_next/static/chunks/b.js:2:3\n[native code]"));
        Assert.Equal(
            [new ProblemPlace("getProduct", "/app/.next/server/chunks/[root]_x.js", 5, 77)],
            ProblemPlaces.Read("Error: x\n    at getProduct (/app/.next/server/chunks/[root]_x.js:5:77)\n    at node:internal/process/task_queues:105:5"));
    }

    [Fact]
    public void A_stack_has_at_most_30_places()
    {
        var stack = ProblemPlaces.Read(string.Concat(Enumerable.Repeat("    at f (https://shop.example/a.js:1:2)\n", 400)));

        Assert.Equal(ProblemPlaces.MaxPlaces, stack.Count);
        Assert.Empty(ProblemPlaces.Read(null));
        Assert.Empty(ProblemPlaces.Read("at at at (((:1:1"));
    }
}
