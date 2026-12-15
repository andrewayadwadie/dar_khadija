using DarKhadija.Domain.Admins;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using IPasswordHasher = DarKhadija.Application.Abstractions.Auth.IPasswordHasher;

namespace DarKhadija.Infrastructure.Auth;

/// <summary>PBKDF2 with SHA-512. The cost is stored in each hash, so raising it keeps old passwords working.</summary>
internal sealed class AdminPasswordHasher : IPasswordHasher
{
    private const int Iterations = 210_000;

    private readonly PasswordHasher<AdminUser> _hasher =
        new(Options.Create(new PasswordHasherOptions { IterationCount = Iterations }));

    private readonly string _nobody;

    public AdminPasswordHasher() => _nobody = Hash(Guid.NewGuid().ToString());

    // The hasher never looks at the user.
    public string Hash(string password) => _hasher.HashPassword(null!, password);

    public bool Verify(string? hash, string password) =>
        _hasher.VerifyHashedPassword(null!, hash ?? _nobody, password) != PasswordVerificationResult.Failed
        && hash is not null;
}
