namespace DarKhadija.Domain.Settings;

/// <summary>
/// When an active announcement is shown: from its start, if any, until just before its end, if any. Checked
/// at every read, so a cached answer still starts and ends on time.
/// </summary>
public sealed record AnnouncementWindow(DateTime? StartsAt, DateTime? EndsAt)
{
    public bool Contains(DateTime moment) =>
        (StartsAt is not { } start || start <= moment) && (EndsAt is not { } end || moment < end);
}
