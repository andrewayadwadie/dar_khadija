using System.Text;

namespace DarKhadija.Application.Orders.Admin;

/// <summary>UTF-8 CSV with an Excel preamble and plain-text cells.</summary>
public sealed class CsvWriter
{
    private static readonly UTF8Encoding Utf8WithPreamble = new(encoderShouldEmitUTF8Identifier: true);

    private readonly StringBuilder _rows = new();

    public void Row(params string?[] cells)
    {
        for (var column = 0; column < cells.Length; column++)
        {
            if (column > 0)
            {
                _rows.Append(',');
            }

            Append(cells[column] ?? "");
        }

        _rows.Append("\r\n");
    }

    public byte[] ToBytes()
    {
        var preamble = Utf8WithPreamble.GetPreamble();
        var csv = _rows.ToString();
        var bytes = new byte[preamble.Length + Utf8WithPreamble.GetByteCount(csv)];
        preamble.CopyTo(bytes, 0);
        Utf8WithPreamble.GetBytes(csv.AsSpan(), bytes.AsSpan(preamble.Length));
        return bytes;
    }

    /// <summary>Spaces keep Excel from interpreting a national phone number as a number.</summary>
    public static string? Phone(string? e164)
    {
        if (e164 is not { Length: 13 } || !e164.StartsWith("+20", StringComparison.Ordinal))
        {
            return e164;
        }

        return $"0{e164[3..6]} {e164[6..9]} {e164[9..]}";
    }

    private void Append(string cell)
    {
        var quote = cell.AsSpan().IndexOfAny(",\"\r\n") >= 0;
        var afterSpaces = cell.AsSpan().TrimStart(' ');
        var prefix = afterSpaces is ['=' or '+' or '-' or '@' or '\t' or '\r' or '\n', ..];

        if (quote)
        {
            _rows.Append('"');
        }

        if (prefix)
        {
            _rows.Append('\'');
        }

        _rows.Append(quote ? cell.Replace("\"", "\"\"", StringComparison.Ordinal) : cell);

        if (quote)
        {
            _rows.Append('"');
        }
    }
}
