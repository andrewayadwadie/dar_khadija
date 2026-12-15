namespace DarKhadija.Api.Commands;

/// <summary>Where a server command asks and answers. Tests use their own.</summary>
internal sealed record AdminConsole(Func<string, string?> Ask, Func<string, string?> AskSecret, TextWriter Output)
{
    public static AdminConsole Create() => new(AskLine, AskHidden, Console.Out);

    private static string? AskLine(string question)
    {
        Console.Write($"{question}: ");
        return Console.ReadLine();
    }

    /// <summary>Nothing is shown while typing, so it asks twice. Input from a pipe or a file is read once.</summary>
    private static string? AskHidden(string question)
    {
        if (Console.IsInputRedirected)
        {
            return AskLine(question);
        }

        while (true)
        {
            var first = ReadHidden(question);
            if (ReadHidden($"{question} again") == first)
            {
                return first;
            }

            Console.WriteLine("They are different. Try again.");
        }
    }

    private static string ReadHidden(string question)
    {
        Console.Write($"{question}: ");
        var typed = new Stack<char>();
        while (Console.ReadKey(intercept: true) is { Key: not ConsoleKey.Enter } key)
        {
            if (key.Key == ConsoleKey.Backspace)
            {
                typed.TryPop(out _);
            }
            else if (!char.IsControl(key.KeyChar))
            {
                typed.Push(key.KeyChar);
            }
        }

        Console.WriteLine();
        return string.Concat(typed.Reverse());
    }
}
