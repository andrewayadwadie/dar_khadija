using DarKhadija.Domain.Promotions;
using static DarKhadija.Domain.Tests.Promotions.CouponSamples;

namespace DarKhadija.Domain.Tests.Promotions;

/// <summary>T003: what a coupon may say, what stays as it is once it was used, and its status (012, FR-002 to FR-005a).</summary>
public sealed class CouponTests
{
    private static readonly CouponUse Unused = new(HasOrders: false, Uses: 0);

    [Fact]
    public void A_coupon_keeps_its_terms_and_its_one_code()
    {
        var coupon = Single(Terms with
        {
            Name = "  Eid offer ",
            TitleAr = "عرض العيد",
            TitleEn = " Eid offer ",
            MaxDiscount = 300,
            MinSubtotal = 1000,
            MinItems = 2,
            EndsAt = Start.AddDays(5),
            UsageLimit = 500,
            PerCustomerLimit = 1,
            FirstOrderOnly = true,
            ExcludeSaleItems = true,
            ExcludedProductIds = [9, 4, 9],
        }, " eid٢٠ ");

        Assert.Equal(("EID20", null, 1), (coupon.Code, coupon.CodePrefix, coupon.CodesCount));
        Assert.Equal("EID20", Assert.Single(coupon.Codes).Code);
        Assert.Equal(("Eid offer", "عرض العيد", "Eid offer", null), (coupon.Name, coupon.Title?.Ar, coupon.Title?.En, coupon.Description));
        Assert.Equal((CouponType.Percentage, 20m, 300m), (coupon.Type, coupon.Value, coupon.MaxDiscount));
        Assert.Equal((1000m, 2, 500, 1), (coupon.MinSubtotal, coupon.MinItems, coupon.UsageLimit, coupon.PerCustomerLimit));
        Assert.Equal((Start, Start.AddDays(5)), (coupon.StartsAt, coupon.EndsAt));
        Assert.Equal((true, true, true, false), (coupon.FirstOrderOnly, coupon.ExcludeSaleItems, coupon.IsActive, coupon.IsBatch));
        Assert.Equal([4, 9], coupon.ExcludedProductIds);
    }

    [Theory]
    [InlineData(CouponType.Percentage, 1d, true)]
    [InlineData(CouponType.Percentage, 100d, true)]
    [InlineData(CouponType.Percentage, 0d, false)]
    [InlineData(CouponType.Percentage, 101d, false)]
    [InlineData(CouponType.Percentage, 12.5, false)]
    [InlineData(CouponType.Percentage, null, false)]
    [InlineData(CouponType.FixedAmount, 1d, true)]
    [InlineData(CouponType.FixedAmount, 1500d, true)]
    [InlineData(CouponType.FixedAmount, 0d, false)]
    [InlineData(CouponType.FixedAmount, -5d, false)]
    [InlineData(CouponType.FixedAmount, 99.5, false)]
    [InlineData(CouponType.FixedAmount, 1_000_001d, false)]
    [InlineData(CouponType.FixedAmount, null, false)]
    [InlineData(CouponType.FreeShipping, null, true)]
    [InlineData(CouponType.FreeShipping, 10d, false)]
    public void The_value_belongs_to_the_type(CouponType type, double? value, bool isValid)
    {
        var coupon = Coupon.Create(Terms with { Type = type, Value = (decimal?)value }, "EID20", Start);

        Assert.Equal(isValid, coupon.IsSuccess);
        if (!isValid)
        {
            Assert.Equal(["value"], Fields(coupon));
        }
    }

    [Fact]
    public void Only_a_percentage_has_a_maximum()
    {
        Assert.True(Coupon.Create(Terms with { MaxDiscount = 300 }, "EID20", Start).IsSuccess);
        Assert.Equal(["maxDiscount"], Fields(Coupon.Create(Fixed(100) with { MaxDiscount = 300 }, "EID20", Start)));
        Assert.Equal(["maxDiscount"], Fields(Coupon.Create(FreeShipping with { MaxDiscount = 300 }, "EID20", Start)));
    }

    [Fact]
    public void Everything_that_is_wrong_is_told_at_once()
    {
        var refused = Coupon.Create(
            Terms with
            {
                Name = " ",
                TitleAr = "عرض",
                DescriptionEn = "Only this week",
                Value = 120,
                MaxDiscount = 0,
                MinSubtotal = 99.5m,
                MinItems = 0,
                EndsAt = Start,
                UsageLimit = 0,
                PerCustomerLimit = -1,
                Scope = CouponScope.Categories,
                ExcludedProductIds = [.. Enumerable.Range(1, Coupon.MaxProducts + 1)],
                OnlyChosenCustomers = true,
            }, "E", Start);

        Assert.Equal(
            ["categoryIds", "code", "customerIds", "descriptionAr", "endsAt", "excludedProductIds", "maxDiscount", "minItems",
                "minSubtotal", "name", "perCustomerLimit", "titleEn", "usageLimit", "value"],
            Fields(refused));
    }

    [Fact]
    public void It_ends_after_it_starts()
    {
        Assert.True(Coupon.Create(Terms with { EndsAt = Start.AddMinutes(1) }, "EID20", Start).IsSuccess);
        Assert.Equal(["endsAt"], Fields(Coupon.Create(Terms with { EndsAt = Start }, "EID20", Start)));
        Assert.Equal(["endsAt"], Fields(Coupon.Create(Terms with { EndsAt = Start.AddDays(-1) }, "EID20", Start)));
    }

    [Fact]
    public void Titles_and_descriptions_are_in_both_languages_or_in_neither()
    {
        Assert.Equal(["titleAr"], Fields(Coupon.Create(Terms with { TitleEn = "Eid offer" }, "EID20", Start)));
        Assert.Equal(["descriptionEn"], Fields(Coupon.Create(Terms with { DescriptionAr = "لأيام قليلة", DescriptionEn = " " }, "EID20", Start)));
        Assert.Equal(["titleEn"], Fields(Coupon.Create(
            Terms with { TitleAr = "عرض", TitleEn = new string('a', Coupon.MaxTitleLength + 1) }, "EID20", Start)));
        Assert.Null(Single(Terms with { TitleAr = " ", TitleEn = "" }).Title);
    }

    [Fact]
    public void A_scope_needs_something_chosen_and_keeps_only_its_own_list()
    {
        var both = Terms with { CategoryIds = [2, 1], ProductIds = [7], ExcludedProductIds = [8] };

        Assert.Equal(["categoryIds"], Fields(Coupon.Create(Terms with { Scope = CouponScope.Categories, ProductIds = [7] }, "EID20", Start)));
        Assert.Equal(["productIds"], Fields(Coupon.Create(Terms with { Scope = CouponScope.Products, CategoryIds = [1] }, "EID20", Start)));
        var byCategory = Single(both with { Scope = CouponScope.Categories });
        Assert.Equal([1, 2], byCategory.CategoryIds);
        Assert.Empty(byCategory.ProductIds);
        var byProduct = Single(both with { Scope = CouponScope.Products });
        Assert.Equal([7], byProduct.ProductIds);
        Assert.Empty(byProduct.CategoryIds);
        var everything = Single(both);
        Assert.Empty(everything.CategoryIds);
        Assert.Empty(everything.ProductIds);
        Assert.Equal([8], everything.ExcludedProductIds);
    }

    [Fact]
    public void Chosen_customers_are_kept_only_when_it_is_for_them()
    {
        var chosen = Single(Terms with { OnlyChosenCustomers = true, CustomerIds = [5, 3, 5] });

        Assert.Equal([3, 5], chosen.Customers.Select(customer => customer.CustomerId).Order());
        Assert.Equal(Start, chosen.CustomersChangedAt);
        var forAll = Single(Terms with { CustomerIds = [5] });
        Assert.Empty(forAll.Customers);
        Assert.Null(forAll.CustomersChangedAt);
        Assert.Equal(["customerIds"], Fields(Coupon.Create(Terms with { OnlyChosenCustomers = true }, "EID20", Start)));
        Assert.Equal(["customerIds"], Fields(Coupon.Create(
            Terms with { OnlyChosenCustomers = true, CustomerIds = [.. Enumerable.Range(1, Coupon.MaxCustomers + 1)] }, "EID20", Start)));
    }

    [Fact]
    public void The_time_of_the_customer_list_moves_only_with_the_list()
    {
        var terms = Terms with { OnlyChosenCustomers = true, CustomerIds = [3, 5] };
        var coupon = Single(terms);

        Assert.True(coupon.Change(terms with { Value = 10, CustomerIds = [5, 3] }, "EID20", Unused, During).IsSuccess);
        Assert.Equal(Start, coupon.CustomersChangedAt);

        Assert.True(coupon.Change(terms with { CustomerIds = [5, 6] }, "EID20", Unused, During).IsSuccess);
        Assert.Equal(During, coupon.CustomersChangedAt);
        Assert.Equal([5, 6], coupon.Customers.Select(customer => customer.CustomerId).Order());
    }

    [Fact]
    public void A_batch_has_many_codes_under_one_prefix_and_no_limit_of_its_own()
    {
        var batch = Coupon.CreateBatch(Terms with { PerCustomerLimit = 1 }, " rmd ", 50, Start).Value;

        Assert.Equal((null, "RMD", 50, true), (batch.Code, batch.CodePrefix, batch.CodesCount, batch.IsBatch));
        Assert.Equal(50, batch.Codes.Select(code => code.Code).Distinct().Count());
        Assert.All(batch.Codes, code => Assert.StartsWith("RMD-", code.Code, StringComparison.Ordinal));
        Assert.Equal(["usageLimit"], Fields(Coupon.CreateBatch(Terms with { UsageLimit = 10 }, "RMD", 50, Start)));
    }

    [Theory]
    [InlineData("RM", 1, null)]
    [InlineData("ABCDEFGHIJKLMNO", 1000, null)]
    [InlineData("R", 1, "codePrefix")]
    [InlineData("ABCDEFGHIJKLMNOP", 1, "codePrefix")]
    [InlineData("رمضان", 1, "codePrefix")]
    [InlineData(null, 1, "codePrefix")]
    [InlineData("RMD", 0, "codesCount")]
    [InlineData("RMD", 1001, "codesCount")]
    public void A_prefix_has_2_to_15_characters_and_a_batch_1_to_1000_codes(string? prefix, int count, string? field)
    {
        var batch = Coupon.CreateBatch(Terms, prefix, count, Start);

        Assert.Equal(field is null ? [] : [field], batch.IsSuccess ? [] : Fields(batch));
    }

    [Fact]
    public void The_codes_of_a_batch_never_change()
    {
        var batch = Batch();
        var codes = batch.Codes.Select(code => code.Code).ToList();

        Assert.True(batch.Change(Terms with { Value = 30 }, code: null, Unused, During).IsSuccess);
        Assert.Equal((30m, "RMD", 3), (batch.Value, batch.CodePrefix, batch.CodesCount));
        Assert.Equal(codes, batch.Codes.Select(code => code.Code));
        Assert.Equal(["code"], Fields(batch.Change(Terms, "EID20", Unused, During)));
        Assert.Equal(["usageLimit"], Fields(batch.Change(Terms with { UsageLimit = 5 }, code: null, Unused, During)));
    }

    [Fact]
    public void An_unused_coupon_can_take_another_code_and_type()
    {
        var coupon = Single();

        Assert.True(coupon.Change(Fixed(150), "summer", Unused, During).IsSuccess);

        Assert.Equal((CouponType.FixedAmount, 150m, "SUMMER"), (coupon.Type, coupon.Value, coupon.Code));
        Assert.Equal("SUMMER", Assert.Single(coupon.Codes).Code);
    }

    [Fact]
    public void A_used_coupon_keeps_its_code_and_type_and_a_limit_that_covers_its_uses()
    {
        var coupon = Single(Terms with { UsageLimit = 20 });
        var used = new CouponUse(HasOrders: true, Uses: 12);

        Assert.Equal("COUPON_LOCKED", coupon.Change(Terms, "SUMMER", used, During).Error.Code);
        Assert.Equal("COUPON_LOCKED", coupon.Change(Fixed(20), "EID20", used, During).Error.Code);
        // Its only order was cancelled: nothing was used, but the order still names the code.
        Assert.Equal("COUPON_LOCKED", coupon.Change(Terms, "SUMMER", new CouponUse(HasOrders: true, Uses: 0), During).Error.Code);
        Assert.Equal("COUPON_LIMIT_BELOW_USES", coupon.Change(Terms with { UsageLimit = 11 }, "EID20", used, During).Error.Code);
        Assert.Equal((20m, 20, "EID20"), (coupon.Value, coupon.UsageLimit, coupon.Code));

        Assert.True(coupon.Change(Terms with { Value = 25, UsageLimit = 12 }, " eid20", used, During).IsSuccess);
        Assert.Equal((25m, 12), (coupon.Value, coupon.UsageLimit));
        Assert.True(coupon.Change(Terms with { UsageLimit = null }, "EID20", used, During).IsSuccess);
        Assert.Null(coupon.UsageLimit);
    }

    [Fact]
    public void A_refused_change_changes_nothing()
    {
        var coupon = Single();

        Assert.Equal(["value"], Fields(coupon.Change(Terms with { Name = "Other", Value = 0 }, "SUMMER", Unused, During)));

        Assert.Equal(("Eid offer", 20m, "EID20"), (coupon.Name, coupon.Value, coupon.Code));
    }

    [Fact]
    public void An_archived_coupon_cannot_change()
    {
        var coupon = Single();
        Assert.True(coupon.SetActive(false).IsSuccess);
        Assert.False(coupon.IsActive);
        Assert.True(coupon.Archive(During).IsSuccess);

        Assert.Equal(During, coupon.ArchivedAt);
        Assert.Equal("COUPON_ARCHIVED", coupon.Change(Terms, "EID20", Unused, During).Error.Code);
        Assert.Equal("COUPON_ARCHIVED", coupon.SetActive(true).Error.Code);
        Assert.Equal("COUPON_ARCHIVED", coupon.Archive(During.AddDays(1)).Error.Code);
        Assert.Equal(During, coupon.ArchivedAt);
    }

    /// <summary>Every combination: the first that is true, in the order of FR-003.</summary>
    [Fact]
    public void The_first_status_that_is_true_is_shown()
    {
        var end = Start.AddDays(5);
        foreach (var isArchived in new[] { false, true })
        foreach (var isActive in new[] { false, true })
        foreach (var isUsedUp in new[] { false, true })
        foreach (var now in new[] { Start.AddTicks(-1), Start, end.AddTicks(-1), end })
        {
            var coupon = Single(Terms with { EndsAt = end, UsageLimit = 5, IsActive = isActive });
            if (isArchived)
            {
                coupon.Archive(Start);
            }

            var expected = isArchived ? CouponStatus.Archived
                : !isActive ? CouponStatus.Disabled
                : now == end ? CouponStatus.Expired
                : isUsedUp ? CouponStatus.Exhausted
                : now < Start ? CouponStatus.Scheduled
                : CouponStatus.Active;

            Assert.Equal(expected, coupon.StatusAt(now, isUsedUp ? 5 : 4));
        }
    }

    [Fact]
    public void Without_an_end_or_a_limit_it_goes_on()
    {
        Assert.Equal(CouponStatus.Active, Single().StatusAt(Start.AddYears(10), uses: 1_000_000));
        Assert.Equal(CouponStatus.Active, Batch(count: 3).StatusAt(During, uses: 2));
        Assert.Equal(CouponStatus.Exhausted, Batch(count: 3).StatusAt(During, uses: 3));
    }
}
