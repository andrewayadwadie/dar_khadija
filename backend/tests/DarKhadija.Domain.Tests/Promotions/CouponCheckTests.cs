using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Shopping;
using static DarKhadija.Domain.Tests.Promotions.CouponSamples;

namespace DarKhadija.Domain.Tests.Promotions;

/// <summary>T004: whether a coupon fits a bag, and the first reason why not (012, FR-009 to FR-010).</summary>
public sealed class CouponCheckTests
{
    private static readonly CouponUsage Unused = new(Uses: 0);

    private static readonly CustomerCouponUsage NewCustomer = new(IsChosen: false, HasOrdered: false, Uses: 0);

    /// <summary>A dress for 1,200 and two scarves for 150 each.</summary>
    private static readonly PricedCart TwoLines = Bag(
        Line(11, 1200, product: 1, category: 10, parent: 1), Line(12, 150, quantity: 2, product: 2, category: 20));

    private static CouponResult Judge(
        CouponTerms terms, PricedCart? bag = null, CouponUsage? usage = null, DateTime? now = null, bool isDeliveryFree = false) =>
        new CouponCheck("EID20", Single(terms), usage ?? Unused, now ?? During).Judge(bag ?? TwoLines, isDeliveryFree);

    private static void AssertWaits(CouponProblem problem, CouponResult result, decimal? remaining = null)
    {
        Assert.Equal((problem, remaining), (result.Problem, result.Remaining));
        Assert.False(result.IsApplied);
        Assert.False(result.WaivesShipping);
        Assert.Equal(0, result.Discount);
        Assert.Empty(result.Shares);
    }

    [Fact]
    public void A_coupon_that_fits_gives_its_discount_with_a_share_per_line()
    {
        var result = Judge(Terms);

        Assert.True(result.IsApplied);
        Assert.Equal((300m, false, false), (result.Discount, result.WaivesShipping, result.CheckedAtCheckout));
        Assert.Equal([(11, 240m), (12, 60m)], result.Shares.OrderBy(share => share.Key).Select(share => (share.Key, share.Value)));
    }

    [Fact]
    public void Free_shipping_waives_the_fee_and_takes_nothing_off_the_lines()
    {
        var result = Judge(FreeShipping);

        Assert.True(result.IsApplied);
        Assert.Equal((0m, true), (result.Discount, result.WaivesShipping));
        Assert.Empty(result.Shares);
    }

    [Fact]
    public void An_unknown_archived_or_switched_off_code_is_not_valid()
    {
        var archived = Single();
        archived.Archive(Start);

        AssertWaits(CouponProblem.Invalid, new CouponCheck("EID20", null, Unused, During).Judge(TwoLines, false));
        AssertWaits(CouponProblem.Invalid, new CouponCheck("EID20", archived, Unused, During).Judge(TwoLines, false));
        AssertWaits(CouponProblem.Invalid, Judge(Terms with { IsActive = false }));
    }

    [Fact]
    public void It_works_from_its_start_until_just_before_its_end()
    {
        var end = Start.AddDays(5);
        var terms = Terms with { EndsAt = end };

        AssertWaits(CouponProblem.NotStarted, Judge(terms, now: Start.AddTicks(-1)));
        Assert.True(Judge(terms, now: Start).IsApplied);
        Assert.True(Judge(terms, now: end.AddTicks(-1)).IsApplied);
        AssertWaits(CouponProblem.Expired, Judge(terms, now: end));
    }

    [Fact]
    public void It_stops_at_its_usage_limit()
    {
        var terms = Terms with { UsageLimit = 5 };

        Assert.True(Judge(terms, usage: new CouponUsage(4)).IsApplied);
        AssertWaits(CouponProblem.UsedUp, Judge(terms, usage: new CouponUsage(5)));
        Assert.True(Judge(Terms, usage: new CouponUsage(1_000_000)).IsApplied);
    }

    [Fact]
    public void A_code_of_a_batch_works_once_and_the_batch_as_often_as_it_has_codes()
    {
        var batch = Batch(count: 3);

        Assert.True(new CouponCheck("EID20", batch, new CouponUsage(2), During).Judge(TwoLines, false).IsApplied);
        AssertWaits(CouponProblem.UsedUp, new CouponCheck("EID20", batch, new CouponUsage(1, IsCodeUsed: true), During).Judge(TwoLines, false));
        AssertWaits(CouponProblem.UsedUp, new CouponCheck("EID20", batch, new CouponUsage(3), During).Judge(TwoLines, false));
        // One code for many is used again and again.
        Assert.True(Judge(Terms, usage: new CouponUsage(1, IsCodeUsed: true)).IsApplied);
    }

    [Theory]
    [InlineData(10, 240)]
    [InlineData(1, 240)]
    [InlineData(20, 60)]
    public void A_category_takes_its_own_lines_and_those_of_its_children(int category, int discount)
    {
        var result = Judge(Terms with { Scope = CouponScope.Categories, CategoryIds = [category] });

        Assert.Equal((discount, 1), (result.Discount, result.Shares.Count));
    }

    [Fact]
    public void Only_chosen_products_that_are_not_left_out_count()
    {
        Assert.Equal(60, Judge(Terms with { Scope = CouponScope.Products, ProductIds = [2] }).Discount);
        Assert.Equal(60, Judge(Terms with { ExcludedProductIds = [1] }).Discount);
        AssertWaits(CouponProblem.NotApplicable, Judge(Terms with { Scope = CouponScope.Products, ProductIds = [3] }));
        AssertWaits(CouponProblem.NotApplicable, Judge(Terms with { Scope = CouponScope.Categories, CategoryIds = [99] }));
        AssertWaits(CouponProblem.NotApplicable, Judge(Terms with { ExcludedProductIds = [1, 2] }));
        AssertWaits(CouponProblem.NotApplicable, Judge(FreeShipping with { ExcludedProductIds = [1, 2] }));
        // A chosen category with one of its products left out.
        AssertWaits(CouponProblem.NotApplicable, Judge(
            Terms with { Scope = CouponScope.Categories, CategoryIds = [20], ExcludedProductIds = [2] }));
    }

    [Fact]
    public void Products_on_sale_are_left_out_only_when_it_says_so()
    {
        var bag = Bag(Line(11, 1200, product: 1, onSale: true), Line(12, 300, product: 2));

        Assert.Equal(300, Judge(Terms, bag).Discount);
        Assert.Equal(60, Judge(Terms with { ExcludeSaleItems = true }, bag).Discount);
        AssertWaits(CouponProblem.NotApplicable, Judge(Terms with { ExcludeSaleItems = true }, Bag(Line(11, 1200, onSale: true))));
    }

    [Fact]
    public void What_can_only_be_removed_does_not_count()
    {
        AssertWaits(CouponProblem.NotApplicable, Judge(Terms, Bag(Gone(11, 1200))));
        AssertWaits(CouponProblem.NotApplicable, Judge(Terms, Bag()));
        Assert.Equal(60, Judge(Terms, Bag(Gone(11, 1200), Line(12, 300))).Discount);
        AssertWaits(CouponProblem.MinItems, Judge(Terms with { MinItems = 2 }, Bag(Gone(11, 1200, quantity: 4), Line(12, 300))), remaining: 1);
    }

    [Fact]
    public void The_minimums_look_at_the_whole_bag()
    {
        var scarves = Terms with { Scope = CouponScope.Products, ProductIds = [2] };

        Assert.Equal(60, Judge(scarves with { MinSubtotal = 1500 }).Discount);
        AssertWaits(CouponProblem.MinSubtotal, Judge(scarves with { MinSubtotal = 1501 }), remaining: 1);
        Assert.Equal(60, Judge(scarves with { MinItems = 3 }).Discount);
        AssertWaits(CouponProblem.MinItems, Judge(scarves with { MinItems = 5 }), remaining: 2);
        AssertWaits(CouponProblem.MinSubtotal, Judge(Terms with { MinSubtotal = 1500 }, Bag(Line(11, 1249.50m))), remaining: 250.50m);
    }

    [Fact]
    public void Free_shipping_waits_while_delivery_is_free_anyway()
    {
        AssertWaits(CouponProblem.DeliveryFree, Judge(FreeShipping, isDeliveryFree: true));
        Assert.True(Judge(Terms, isDeliveryFree: true).IsApplied);
    }

    [Fact]
    public void Chosen_customers_first_orders_and_the_limit_per_customer()
    {
        var chosen = Terms with { OnlyChosenCustomers = true, CustomerIds = [3] };
        var first = Terms with { FirstOrderOnly = true };
        var twice = Terms with { PerCustomerLimit = 2 };

        AssertWaits(CouponProblem.NotForYou, Judge(chosen, usage: new CouponUsage(0, Customer: NewCustomer)));
        Assert.True(Judge(chosen, usage: new CouponUsage(0, Customer: NewCustomer with { IsChosen = true })).IsApplied);
        Assert.True(Judge(first, usage: new CouponUsage(0, Customer: NewCustomer)).IsApplied);
        AssertWaits(CouponProblem.FirstOrderOnly, Judge(first, usage: new CouponUsage(0, Customer: NewCustomer with { HasOrdered = true })));
        Assert.True(Judge(twice, usage: new CouponUsage(9, Customer: NewCustomer with { HasOrdered = true, Uses = 1 })).IsApplied);
        AssertWaits(CouponProblem.CustomerLimit, Judge(twice, usage: new CouponUsage(9, Customer: NewCustomer with { HasOrdered = true, Uses = 2 })));
        Assert.True(Judge(Terms, usage: new CouponUsage(9, Customer: NewCustomer with { HasOrdered = true, Uses = 9 })).IsApplied);
    }

    [Fact]
    public void The_limit_per_customer_counts_over_every_code_of_a_batch()
    {
        var usage = new CouponUsage(1, IsCodeUsed: false, NewCustomer with { HasOrdered = true, Uses = 1 });

        AssertWaits(CouponProblem.CustomerLimit,
            new CouponCheck("EID20", Batch(Terms with { PerCustomerLimit = 1 }), usage, During).Judge(TwoLines, false));
        Assert.True(new CouponCheck("EID20", Batch(), usage, During).Judge(TwoLines, false).IsApplied);
    }

    [Fact]
    public void A_guest_is_told_what_is_checked_once_she_signs_in()
    {
        Assert.True(Judge(Terms with { OnlyChosenCustomers = true, CustomerIds = [3] }).CheckedAtCheckout);
        Assert.True(Judge(Terms with { FirstOrderOnly = true }).CheckedAtCheckout);
        var limited = Judge(Terms with { PerCustomerLimit = 1 });
        Assert.Equal((true, true), (limited.IsApplied, limited.CheckedAtCheckout));
        Assert.False(Judge(Terms).CheckedAtCheckout);
        Assert.False(Judge(Terms with { PerCustomerLimit = 1 }, usage: new CouponUsage(0, Customer: NewCustomer)).CheckedAtCheckout);
    }

    /// <summary>Everything is wrong at first; each step puts the reason right that was just given.</summary>
    [Fact]
    public void The_first_reason_in_the_order_of_the_rules_is_given()
    {
        var end = Start.AddDays(5);
        var terms = FreeShipping with
        {
            EndsAt = end,
            UsageLimit = 1,
            Scope = CouponScope.Products,
            ProductIds = [7],
            MinSubtotal = 1000,
            MinItems = 3,
            OnlyChosenCustomers = true,
            CustomerIds = [3],
            FirstOrderOnly = true,
            PerCustomerLimit = 1,
            IsActive = false,
        };
        var her = new CustomerCouponUsage(IsChosen: false, HasOrdered: true, Uses: 1);
        var used = new CouponUsage(1, Customer: her);
        var free = new CouponUsage(0, Customer: her);
        var active = terms with { IsActive = true };
        var other = Bag(Line(1, 100));
        var small = Bag(Line(1, 100, product: 7));
        var few = Bag(Line(1, 1000, product: 7));
        var enough = Bag(Line(1, 1000, quantity: 3, product: 7));

        Assert.Equal(
            [
                CouponProblem.Invalid, CouponProblem.NotStarted, CouponProblem.Expired, CouponProblem.UsedUp,
                CouponProblem.NotApplicable, CouponProblem.MinSubtotal, CouponProblem.MinItems, CouponProblem.DeliveryFree,
                CouponProblem.NotForYou, CouponProblem.FirstOrderOnly, CouponProblem.CustomerLimit, null,
            ],
            new CouponProblem?[]
            {
                Judge(terms, other, used, Start.AddDays(-1), true).Problem,
                Judge(active, other, used, Start.AddDays(-1), true).Problem,
                Judge(active, other, used, end, true).Problem,
                Judge(active, other, used, During, true).Problem,
                Judge(active, other, free, During, true).Problem,
                Judge(active, small, free, During, true).Problem,
                Judge(active, few, free, During, true).Problem,
                Judge(active, enough, free, During, true).Problem,
                Judge(active, enough, free, During).Problem,
                Judge(active, enough, free with { Customer = her with { IsChosen = true } }, During).Problem,
                Judge(active, enough, free with { Customer = her with { IsChosen = true, HasOrdered = false } }, During).Problem,
                Judge(active, enough, free with { Customer = new CustomerCouponUsage(IsChosen: true, HasOrdered: false, Uses: 0) }, During).Problem,
            });
    }

    /// <summary>SC-004: the frontends translate the code, so it is the same for a refusal and for a coupon that waits.</summary>
    [Fact]
    public void Every_reason_has_a_code_of_its_own()
    {
        var errors = Enum.GetValues<CouponProblem>().Select(problem => CouponErrors.For(problem, remaining: 5)).ToList();

        Assert.Equal(
            [
                "COUPON_INVALID", "COUPON_NOT_STARTED", "COUPON_EXPIRED", "COUPON_USED_UP", "COUPON_NOT_APPLICABLE", "COUPON_MIN_SUBTOTAL",
                "COUPON_MIN_ITEMS", "COUPON_DELIVERY_FREE", "COUPON_NOT_FOR_YOU", "COUPON_FIRST_ORDER_ONLY", "COUPON_CUSTOMER_LIMIT",
            ],
            errors.Select(error => error.Code));
        Assert.All(errors, error => Assert.Equal((DarKhadija.Domain.Common.ErrorType.Conflict, 5m), (error.Type, error.Remaining)));
    }
}
