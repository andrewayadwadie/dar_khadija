using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Settings;

public class SiteSettingsTests
{
    private static readonly DateTime Now = new(2026, 12, 16, 9, 0, 0, DateTimeKind.Utc);

    private readonly SiteSettings _settings = new();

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
