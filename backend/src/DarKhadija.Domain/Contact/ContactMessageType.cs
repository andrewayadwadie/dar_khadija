namespace DarKhadija.Domain.Contact;

/// <summary>What she writes about, as she chose it in the form.</summary>
public enum ContactMessageType : byte
{
    Inquiry = 1,
    Complaint = 2,
    OrderIssue = 3,
    Other = 4,
}
