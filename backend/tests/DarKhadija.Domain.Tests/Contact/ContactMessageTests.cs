using DarKhadija.Domain.Contact;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Contact;

/// <summary>T003: every event of a message, from every status (014, plan.md, Rules).</summary>
public sealed class ContactMessageTests
{
    private const int Sara = 3;

    private const int Amal = 7;

    private const int Huda = 8;

    private static readonly DateTime Noon = new(2026, 12, 26, 10, 0, 0, DateTimeKind.Utc);

    private static readonly DateTime Later = Noon.AddHours(5);

    private static readonly Guid SendKey = new("6f1b0a52-5b1d-4d0e-9d6f-0c7d3a0f5a11");

    public static TheoryData<ContactMessageStatus> EveryStatus => [.. Enum.GetValues<ContactMessageStatus>()];

    public static TheoryData<ContactMessageStatus> EveryStatusButNew =>
        [.. Enum.GetValues<ContactMessageStatus>().Where(status => status != ContactMessageStatus.New)];

    public static TheoryData<ContactMessageStatus, ContactMessageStatus> EveryStep
    {
        get
        {
            var steps = new TheoryData<ContactMessageStatus, ContactMessageStatus>();
            foreach (var from in Enum.GetValues<ContactMessageStatus>())
            {
                foreach (var to in Enum.GetValues<ContactMessageStatus>().Where(status => status != from))
                {
                    steps.Add(from, to);
                }
            }

            return steps;
        }
    }

    private static ContactMessage Sent(bool hasBrandEmail = true) => ContactMessage.Send(
        SendKey, Sara, ContactText.Create("منى المصري", "هل يتوفر المقاس الكبير؟", "dk 261223 4821").Value,
        PhoneNumber.Create("01012345678").Value, ContactMessageType.OrderIssue, Language.En, isChecked: true, hasBrandEmail, Noon);

    /// <summary>A message that Amal brought to this status an hour after it was sent.</summary>
    private static ContactMessage At(ContactMessageStatus status)
    {
        var message = Sent();
        Assert.True(message.SetStatus(status, Amal, Noon.AddHours(1)).IsSuccess);
        Assert.Equal(status, message.Status);
        return message;
    }

    private static (int? By, DateTime? At) Handler(ContactMessage message) => (message.HandledByAdminId, message.HandledAt);

    [Fact]
    public void It_starts_new_and_unread_with_nobody_on_it()
    {
        var message = Sent();

        Assert.Equal((SendKey, Sara, "منى المصري", "مني المصري", "+201012345678"),
            (message.SendKey, message.CustomerId, message.Name, message.SearchName, message.Phone.Value));
        Assert.Equal((ContactMessageType.OrderIssue, "DK-261223-4821", "هل يتوفر المقاس الكبير؟", Language.En, true),
            (message.Type, message.OrderNumber, message.Message, message.Locale, message.IsChecked));
        Assert.Equal((ContactMessageStatus.New, Noon, Noon, Noon), (message.Status, message.SentAt, message.StatusSetAt, message.ChangedAt));
        Assert.Equal((null, null, null, null), (message.ReadAt, message.HandledByAdminId, message.HandledAt, message.InternalNote));
    }

    [Fact]
    public void A_name_whose_signs_become_many_letters_still_fits_the_search()
    {
        var name = new string('\uFDFA', 100); // One sign that is eighteen letters.

        var message = ContactMessage.Send(
            SendKey, null, ContactText.Create(name, "هل يتوفر المقاس الكبير؟", null).Value, PhoneNumber.Create("+442071234567").Value,
            ContactMessageType.Inquiry, Language.Ar, isChecked: false, hasBrandEmail: true, Noon);

        Assert.Equal(ContactMessage.MaxSearchNameLength, message.SearchName.Length);
        Assert.Equal((name, null, null, false), (message.Name, message.CustomerId, message.OrderNumber, message.IsChecked));
    }

    [Theory]
    [MemberData(nameof(EveryStatus))]
    public void Reading_it_notes_the_first_time_and_nothing_else(ContactMessageStatus status)
    {
        var message = At(status);
        var (changedAt, handler) = (message.ChangedAt, Handler(message));

        message.Read(Later);
        message.Read(Later.AddDays(1));

        Assert.Equal((Later, status, changedAt, handler), (message.ReadAt, message.Status, message.ChangedAt, Handler(message)));
    }

    [Fact]
    public void Taking_a_new_one_makes_it_hers()
    {
        var message = Sent();

        message.Take(Amal, Later);

        Assert.Equal((ContactMessageStatus.InProgress, Later, Later), (message.Status, message.StatusSetAt, message.ChangedAt));
        Assert.Equal((Amal, Later), Handler(message));
    }

    [Theory]
    [MemberData(nameof(EveryStatusButNew))]
    public void Taking_any_other_changes_nothing(ContactMessageStatus status)
    {
        var message = At(status);
        var (setAt, changedAt, handler) = (message.StatusSetAt, message.ChangedAt, Handler(message));

        message.Take(Huda, Later);

        Assert.Equal((status, setAt, changedAt, handler), (message.Status, message.StatusSetAt, message.ChangedAt, Handler(message)));
        Assert.Equal(Amal, message.HandledByAdminId);
    }

    [Theory]
    [MemberData(nameof(EveryStep))]
    public void Every_status_can_follow_every_other_but_spam_leads_only_back_to_new(ContactMessageStatus from, ContactMessageStatus to)
    {
        var message = At(from);
        var (setAt, changedAt, handler) = (message.StatusSetAt, message.ChangedAt, Handler(message));

        var set = message.SetStatus(to, Huda, Later);

        if (from == ContactMessageStatus.Spam && to != ContactMessageStatus.New)
        {
            Assert.Equal("MESSAGE_IS_SPAM", set.Error.Code);
            Assert.Equal((from, setAt, changedAt, handler), (message.Status, message.StatusSetAt, message.ChangedAt, Handler(message)));
            return;
        }

        Assert.True(set.IsSuccess);
        Assert.Equal((to, Later, Later), (message.Status, message.StatusSetAt, message.ChangedAt));
        Assert.Equal(
            to == ContactMessageStatus.New ? (null, null)
                : from == ContactMessageStatus.New ? (Huda, Later) // Nobody had it.
                : handler, // It stays with Amal.
            Handler(message));
    }

    [Theory]
    [MemberData(nameof(EveryStatus))]
    public void Setting_the_status_it_has_changes_nothing(ContactMessageStatus status)
    {
        var message = At(status);
        var (setAt, changedAt, handler) = (message.StatusSetAt, message.ChangedAt, Handler(message));

        Assert.True(message.SetStatus(status, Huda, Later).IsSuccess);

        // Otherwise pressing Spam again would keep it another 30 days.
        Assert.Equal((status, setAt, changedAt, handler), (message.Status, message.StatusSetAt, message.ChangedAt, Handler(message)));
    }

    [Theory]
    [MemberData(nameof(EveryStatus))]
    public void A_note_moves_only_the_time_of_the_last_change(ContactMessageStatus status)
    {
        var message = At(status);
        var (setAt, handler) = (message.StatusSetAt, Handler(message));

        Assert.True(message.WriteNote("  Called her\r\ntwice ", Later).IsSuccess);

        Assert.Equal(("Called her\ntwice", Later), (message.InternalNote, message.ChangedAt));
        Assert.Equal((status, setAt, handler), (message.Status, message.StatusSetAt, Handler(message)));

        Assert.True(message.WriteNote("  ", Later.AddHours(1)).IsSuccess);
        Assert.Equal((null, Later.AddHours(1)), (message.InternalNote, message.ChangedAt));
    }

    [Fact]
    public void A_note_has_at_most_500_characters()
    {
        var message = Sent();
        Assert.True(message.WriteNote(new string('x', 500), Later).IsSuccess);

        var refused = message.WriteNote(new string('y', 501), Later.AddHours(1));

        Assert.Equal(["note"], refused.Error.Fields!.Keys);
        Assert.Equal((new string('x', 500), Later), (message.InternalNote, message.ChangedAt));
    }

    [Fact]
    public void Spam_goes_30_days_after_it_was_marked()
    {
        var message = At(ContactMessageStatus.Spam);
        var end = message.StatusSetAt.AddDays(30);
        Assert.True(message.WriteNote("Same text as yesterday", Later).IsSuccess); // A note does not keep it longer.

        Assert.False(message.IsOld(end.AddSeconds(-1)));
        Assert.True(message.IsOld(end.AddSeconds(1)));
    }

    [Theory]
    [InlineData(ContactMessageStatus.Replied)]
    [InlineData(ContactMessageStatus.Closed)]
    public void A_finished_one_goes_12_months_after_its_last_change(ContactMessageStatus status)
    {
        var message = At(status);
        Assert.True(message.WriteNote("She called again", Later).IsSuccess);
        message.Read(Later.AddDays(3)); // Reading does not count.

        Assert.False(message.IsOld(message.StatusSetAt.AddMonths(12).AddSeconds(1)));
        Assert.False(message.IsOld(Later.AddMonths(12).AddSeconds(-1)));
        Assert.True(message.IsOld(Later.AddMonths(12).AddSeconds(1)));
    }

    [Theory]
    [InlineData(ContactMessageStatus.New)]
    [InlineData(ContactMessageStatus.InProgress)]
    public void One_that_still_waits_never_goes_by_age(ContactMessageStatus status) => Assert.False(At(status).IsOld(Noon.AddYears(50)));

    [Fact]
    public void Its_email_waits_is_sent_and_stays_sent()
    {
        var email = Sent().Email;
        Assert.Equal((ContactEmailState.Waiting, null), (email.State, email.SentAt));

        email.MarkSent(Later);
        email.GiveUp();
        email.MarkWithoutAddress();

        Assert.Equal((ContactEmailState.Sent, Later), (email.State, email.SentAt));
    }

    [Fact]
    public void Its_email_can_fail_or_have_nowhere_to_go()
    {
        var failed = Sent().Email;
        failed.GiveUp();
        Assert.Equal((ContactEmailState.Failed, null), (failed.State, failed.SentAt));

        var later = Sent().Email;
        later.MarkWithoutAddress(); // The brand email was taken out before it went.
        Assert.Equal((ContactEmailState.NoAddress, null), (later.State, later.SentAt));

        Assert.Equal((ContactEmailState.NoAddress, null), (Sent(hasBrandEmail: false).Email.State, Sent(hasBrandEmail: false).Email.SentAt));
    }
}
