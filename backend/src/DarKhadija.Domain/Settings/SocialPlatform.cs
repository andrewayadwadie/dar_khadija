namespace DarKhadija.Domain.Settings;

/// <summary>Decides the icon of a social link. Stored as a number, so never renumber.</summary>
public enum SocialPlatform : byte
{
    Facebook = 1,
    Instagram = 2,
    TikTok = 3,
    X = 4,
    YouTube = 5,
    Snapchat = 6,
    Pinterest = 7,
    Threads = 8,
    Other = 9,
}
