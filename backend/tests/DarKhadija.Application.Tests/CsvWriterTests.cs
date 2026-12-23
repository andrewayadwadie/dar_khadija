using System.Text;
using DarKhadija.Application.Orders.Admin;

namespace DarKhadija.Application.Tests;

public sealed class CsvWriterTests
{
    [Fact]
    public void Uses_a_UTF8_preamble_and_escapes_quotes_and_commas()
    {
        var csv = new CsvWriter();
        csv.Row("رقم الطلب", "Mona, \"Mimi\"", null);

        var bytes = csv.ToBytes();
        Assert.Equal(new byte[] { 0xef, 0xbb, 0xbf }, bytes[..3]);
        Assert.Equal("رقم الطلب,\"Mona, \"\"Mimi\"\"\",\r\n", Encoding.UTF8.GetString(bytes[3..]));
    }

    [Theory]
    [InlineData("=name", "'=name")]
    [InlineData("+name", "'+name")]
    [InlineData("-name", "'-name")]
    [InlineData("@name", "'@name")]
    [InlineData("  =name", "'  =name")]
    [InlineData("\u00a0=name", "'\u00a0=name")]
    [InlineData("\t=name", "' =name")]
    [InlineData("\r\n=name", "' =name")]
    [InlineData("＝name", "'＝name")]
    public void Treats_untrusted_cells_as_plain_text(string cell, string expected)
    {
        var csv = new CsvWriter();
        csv.Row(cell);
        Assert.Equal(expected + "\r\n", Encoding.UTF8.GetString(csv.ToBytes()[3..]));
    }

    /// <summary>
    /// Excel splits at the list separator of Windows, which is a semicolon in Arabic (Egypt), and then takes no notice of
    /// our quotes: a line that begins with an order number is not a quoted one.
    /// </summary>
    [Theory]
    [InlineData("Mona;=1+1;x", "Mona =1+1 x")]
    [InlineData("Mona, \"a\";=1+1", "\"Mona, \"\"a\"\" =1+1\"")]
    [InlineData("Mona\t=1+1", "Mona =1+1")]
    [InlineData("Mona\r\n=1+1", "Mona =1+1")]
    [InlineData("Mona\n=1+1", "Mona =1+1")]
    public void No_cell_can_start_another_one_whatever_the_separator(string cell, string expected)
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
