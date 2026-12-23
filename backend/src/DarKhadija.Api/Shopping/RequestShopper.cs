using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Shopping;

namespace DarKhadija.Api.Shopping;

/// <summary>
/// Who is shopping: the signed-in customer, otherwise the guest of the cookie. <see cref="CustomerOrGuestFilter"/>
/// has checked her session and refused one that ended.
/// </summary>
internal sealed class RequestShopper(ICurrentCustomer customer, GuestCookie guest) : IShopper
{
    public ShopperId? Current => customer.Id is { } id ? ShopperId.Customer(id) : guest.Current;

    /// <summary>A customer's lists do not expire, and she needs no guest cookie.</summary>
    public void Keep(ShopperId shopper)
    {
        if (shopper.CustomerId is null)
        {
            guest.Keep(shopper);
        }
    }
}
