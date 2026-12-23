using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Settings;

public class SiteSettingsTests
{
    private static readonly DateTime Now = new(2026, 12, 16, 9, 0, 0, DateTimeKind.Utc);

    private readonly SiteSettings _settings = new();

    [Fact]
    public void Return_summaries_are_trimmed_and_cleared_independently_with_the_shipping_version()
    {
        var settings = new SiteSettings();
        var en = new string('a', 300);
        var now = DateTime.UnixEpoch;
        Assert.Null(settings.ReturnSummaryAr);
        Assert.Null(settings.ReturnSummaryEn);

        Assert.True(settings.UpdateShipping(1, null, 5, null, 3, 7, now, "  الاسترجاع  ", $" {en} ").IsSuccess);
        Assert.Equal(("الاسترجاع", en, 2), (settings.ReturnSummaryAr, settings.ReturnSummaryEn, settings.ShippingVersion));

        Assert.Equal("CONCURRENCY_CONFLICT", settings.UpdateShipping(1, null, 5, null, 3, 7, now, null, null).Error.Code);
        Assert.Equal(("الاسترجاع", en, 2), (settings.ReturnSummaryAr, settings.ReturnSummaryEn, settings.ShippingVersion));

        Assert.True(settings.UpdateShipping(2, null, 5, null, 3, 7, now, " ", en).IsSuccess);
        Assert.Equal((null, en, 3), (settings.ReturnSummaryAr, settings.ReturnSummaryEn, settings.ShippingVersion));
    }

    [Theory]
    [InlineData(true, false)]
    [InlineData(false, false)]
    [InlineData(true, true)]
    [InlineData(false, true)]
    public void Invalid_return_summary_leaves_shipping_unchanged(bool arabic, bool markup)
    {
        var settings = new SiteSettings();
        var text = markup ? "<b>Returns</b>" : new string('a', 301);
        var result = settings.UpdateShipping(1, null, 6, null, 3, 7, DateTime.UnixEpoch,
            arabic ? text : null, arabic ? null : text);

        Assert.Equal("VALIDATION_FAILED", result.Error.Code);
        Assert.Equal([arabic ? "returnSummaryAr" : "returnSummaryEn"], result.Error.Fields!.Keys);
        Assert.Equal(1, settings.ShippingVersion);
        Assert.Equal(5, settings.LowStockThreshold);
        Assert.Null(settings.ReturnSummaryAr);
        Assert.Null(settings.ReturnSummaryEn);
    }

    [Fact]
    public void Only_the_low_stock_threshold_starts_with_a_value()
    {
        Assert.Equal(SiteSettings.SingleId, _settings.Id);
        Assert.Equal(5, _settings.LowStockThreshold);
        Assert.Null(_settings.BrandEmail);
        Assert.Null(_settings.FreeShippingThreshold);
        Assert.False(_settings.AnnouncementActive);
    }

    [Fact]
    public void Saving_the_contact_tab_raises_only_its_own_version()
    {
        var (contact, shipping) = (_settings.ContactVersion, _settings.ShippingVersion);

        Assert.True(Save(contact).IsSuccess);

        Assert.Equal(contact + 1, _settings.ContactVersion);
        Assert.Equal(shipping, _settings.ShippingVersion);
        Assert.Equal("hello@darkhadija.com", _settings.BrandEmail!.Value);
        Assert.Equal((7, Now), (_settings.ContactSavedById, _settings.ContactSavedAt));
    }

    [Fact]
    public void Old_version_is_refused_and_changes_nothing()
    {
        var old = _settings.ContactVersion;
        Save(old);

        var result = _settings.UpdateContact(old, null, null, null, null, savedById: 8, Now.AddHours(1));

        Assert.Equal("CONCURRENCY_CONFLICT", result.Error.Code);
        Assert.NotNull(_settings.BrandEmail);
        Assert.Equal(7, _settings.ContactSavedById);
        Assert.Equal(old + 1, _settings.ContactVersion);
    }

    [Fact]
    public void Saving_the_search_engine_tab_raises_only_its_own_version()
    {
        var (contact, seo) = (_settings.ContactVersion, _settings.SeoVersion);
        var title = LocalizedText.Create("دار خديجة", "Dar Khadija", SiteSettings.MaxSeoTitleLength).Value;

        Assert.True(_settings.UpdateSeo(seo, title, null, null, savedById: 7, Now).IsSuccess);
        Assert.Equal("CONCURRENCY_CONFLICT", _settings.UpdateSeo(seo, null, null, null, savedById: 8, Now).Error.Code);

        Assert.Equal(title, _settings.SeoTitle);
        Assert.Equal((contact, seo + 1), (_settings.ContactVersion, _settings.SeoVersion));
        Assert.Equal((7, Now), (_settings.SeoSavedById, _settings.SeoSavedAt));
    }

    private Domain.Common.Result Save(int version) => _settings.UpdateContact(
        version, EmailAddress.Create("hello@darkhadija.com").Value, address: null, mapUrl: null, workingHours: null,
        savedById: 7, Now);
}
