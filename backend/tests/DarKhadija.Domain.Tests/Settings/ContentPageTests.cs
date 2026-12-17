using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Settings;

public class ContentPageTests
{
    private static readonly DateTime Now = new(2026, 12, 16, 9, 0, 0, DateTimeKind.Utc);

    private static readonly PageContent Complete = new()
    {
        TitleAr = "من نحن",
        TitleEn = "About us",
        BodyHtmlAr = "<h2>قصتنا</h2>",
        BodyHtmlEn = "<p>Our story</p>",
    };

    private readonly ContentPage _page = new(PageKeys.About);

    [Fact]
    public void New_page_is_hidden_and_empty()
    {
        Assert.False(_page.IsPublished);
        Assert.Null(_page.PublishedAt);
        Assert.Equal(PageContent.Empty, _page.Draft);
        Assert.False(_page.HasUnpublishedChanges);
    }

    [Fact]
    public void Draft_may_be_incomplete_and_never_changes_the_published_copy()
    {
        Save(Complete);
        Publish();

        Assert.True(Save(new PageContent { TitleAr = "عنوان جديد" }).IsSuccess);

        Assert.Equal("عنوان جديد", _page.Draft.TitleAr);
        Assert.Equal(Complete, _page.Published);
        Assert.True(_page.HasUnpublishedChanges);
    }

    [Fact]
    public void Draft_of_a_page_never_published_stays_hidden()
    {
        Save(Complete);

        Assert.False(_page.IsPublished);
        Assert.Equal(PageContent.Empty, _page.Published);
        Assert.Equal((6, Now), (_page.DraftSavedById, _page.DraftSavedAt));
    }

    [Fact]
    public void Publishing_replaces_what_shoppers_see_and_remembers_who_did_it()
    {
        Save(Complete);

        Assert.True(Publish().IsSuccess);

        Assert.True(_page.IsPublished);
        Assert.Equal(Complete, _page.Published);
        Assert.Equal((7, Now), (_page.PublishedById, _page.PublishedAt));
        Assert.False(_page.HasUnpublishedChanges);
    }

    public static TheoryData<string, string?> Empty() => new()
    {
        { "titleAr", null },
        { "titleEn", null },
        { "bodyHtmlAr", null },
        { "bodyHtmlEn", "" },
        { "bodyHtmlEn", "<p></p>" },
        { "bodyHtmlAr", "<h2> </h2><p>&nbsp;<br>\u200f</p>" },
        { "bodyHtmlAr", "<ul><li><p></p></li></ul>" },
        { "bodyHtmlEn", """<p><img src="https://images.example.com/a.webp" alt="1 > 0"></p>""" },
    };

    [Theory]
    [MemberData(nameof(Empty))]
    public void Publishing_needs_title_and_body_in_both_languages(string field, string? value)
    {
        Save(field switch
        {
            "titleAr" => Complete with { TitleAr = value },
            "titleEn" => Complete with { TitleEn = value },
            "bodyHtmlAr" => Complete with { BodyHtmlAr = value },
            _ => Complete with { BodyHtmlEn = value },
        });

        var result = Publish();

        Assert.Equal("PAGE_INCOMPLETE", result.Error.Code);
        Assert.Equal([field], result.Error.Fields!.Keys);
        Assert.False(_page.IsPublished);
        Assert.Equal(PageContent.Empty, _page.Published);
    }

    [Fact]
    public void Old_version_is_refused_for_both()
    {
        Save(Complete);

        Assert.Equal("CONCURRENCY_CONFLICT", _page.SaveDraft([1], PageContent.Empty, 8, Now).Error.Code);
        Assert.Equal("CONCURRENCY_CONFLICT", _page.Publish([1], 7, Now).Error.Code);
        Assert.Equal(Complete, _page.Draft);
        Assert.False(_page.IsPublished);
    }

    [Fact]
    public void Cleaned_body_over_the_limit_is_refused_and_named()
    {
        var result = Save(Complete with { BodyHtmlEn = new string('a', PageContent.MaxBodyLength + 1) });

        Assert.Equal(["bodyHtmlEn"], result.Error.Fields!.Keys);
        Assert.Equal(PageContent.Empty, _page.Draft);
        Assert.True(Save(Complete with { BodyHtmlEn = new string('a', PageContent.MaxBodyLength) }).IsSuccess);
    }

    [Fact]
    public void Text_is_chosen_by_language()
    {
        Assert.Equal("من نحن", Complete.TitleIn(Language.Ar));
        Assert.Equal("<p>Our story</p>", Complete.BodyHtmlIn(Language.En));
    }

    private Domain.Common.Result Save(PageContent content) => _page.SaveDraft(_page.RowVersion, content, savedById: 6, Now);

    private Domain.Common.Result Publish() => _page.Publish(_page.RowVersion, publishedById: 7, Now);
}
