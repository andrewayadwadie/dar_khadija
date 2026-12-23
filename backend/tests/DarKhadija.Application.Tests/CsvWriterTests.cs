using System.Text;
using DarKhadija.Application.Orders.Admin;

namespace DarKhadija.Application.Tests;

public sealed class CsvWriterTests
{
    [Fact]
    public void Uses_a_UTF8_preamble_and_escapes_quotes_commas_and_line_breaks()
    {
        var csv = new CsvWriter();
        csv.Row("رقم الطلب", "Mona, \"Mimi\"", "one\r\ntwo", null);

        var bytes = csv.ToBytes();
        Assert.Equal(new byte[] { 0xef, 0xbb, 0xbf }, bytes[..3]);
        Assert.Equal("رقم الطلب,\"Mona, \"\"Mimi\"\"\",\"one\r\ntwo\",\r\n", Encoding.UTF8.GetString(bytes[3..]));
    }

    [Theory]
    [InlineData("=name", "'=name")]
    [InlineData("+name", "'+name")]
    [InlineData("-name", "'-name")]
    [InlineData("@name", "'@name")]
    [InlineData("\tname", "'\tname")]
    [InlineData("\nname", "\"'\nname\"")]
    [InlineData("\rname", "\"'\rname\"")]
    [InlineData("  =name", "'  =name")]
    public void Treats_untrusted_cells_as_plain_text(string cell, string expected)
    {
        var csv = new CsvWriter();
        csv.Row(cell);
        Assert.Equal(expected + "\r\n", Encoding.UTF8.GetString(csv.ToBytes()[3..]));
    }

    [Theory]
    [InlineData("+201012345678", "0101 234 5678")]
    [InlineData(null, null)]
    public void Spaced_local_phones_keep_the_leading_zero(string? phone, string? expected) =>
        Assert.Equal(expected, CsvWriter.Phone(phone));
}
