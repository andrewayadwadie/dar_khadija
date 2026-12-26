namespace DarKhadija.Application.Abstractions;

/// <summary>Where the staff's dashboard is, for links in emails.</summary>
/// <param name="Value">Without a slash at the end, such as "https://admin.example.com".</param>
public sealed record DashboardAddress(string Value)
{
    /// <param name="path">Starts with a slash. The staff's emails are in Arabic, and so are the pages they open.</param>
    public string To(string path) => $"{Value}/ar{path}";
}
