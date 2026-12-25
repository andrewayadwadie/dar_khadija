using System.Security.Cryptography;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.Shopping;

namespace DarKhadija.Domain.Tests.Reviews;

/// <summary>T004: a guest's id opens her bag, so the database has only its hash (013).</summary>
public sealed class GuestKeyTests
{
    private const string Id = "0f8fad5bd9cb469fa16570867728950e";

    private static ShopperId Guest(string id) => ShopperId.ParseGuest(id)!;

    [Fact]
    public void The_same_guest_has_the_same_key_and_another_one_has_not()
    {
        var key = GuestKey.Of(Guest(Id));

        Assert.Equal(key, GuestKey.Of(Guest(Id)));
        Assert.NotEqual(key, GuestKey.Of(ShopperId.NewGuest()));
    }

    [Fact]
    public void It_is_the_sha_256_of_the_random_bits()
    {
        var bytes = GuestKey.Of(Guest(Id)).ToBytes();

        Assert.Equal(GuestKey.Length, bytes.Length);
        Assert.Equal(32, bytes.Length);
        Assert.Equal(SHA256.HashData(Convert.FromHexString(Id)), bytes);
    }

    [Fact]
    public void It_comes_back_from_the_database_as_it_was()
    {
        var key = GuestKey.Of(Guest(Id));

        Assert.Equal(key, GuestKey.FromBytes(key.ToBytes()));
        Assert.Throws<ArgumentException>(() => GuestKey.FromBytes(new byte[31]));
    }

    [Fact]
    public void Its_text_shows_neither_the_id_nor_the_key()
    {
        var key = GuestKey.Of(Guest(Id));

        Assert.DoesNotContain(Id, key.ToString(), StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(Convert.ToHexString(key.ToBytes()), key.ToString(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void A_customer_has_none() => Assert.Throws<InvalidOperationException>(() => GuestKey.Of(ShopperId.Customer(3)));
}
