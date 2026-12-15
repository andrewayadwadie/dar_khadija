using System.Reflection;
using NetArchTest.Rules;

namespace DarKhadija.ArchitectureTests;

public class DependencyTests
{
    private static readonly Assembly Domain = Assembly.Load("DarKhadija.Domain");
    private static readonly Assembly Application = Assembly.Load("DarKhadija.Application");
    private static readonly Assembly Infrastructure = Assembly.Load("DarKhadija.Infrastructure");
    private static readonly Assembly Api = Assembly.Load("DarKhadija.Api");

    [Fact]
    public void Domain_references_only_the_base_class_library() =>
        Assert.All(Domain.GetReferencedAssemblies(), reference => Assert.StartsWith("System", reference.Name));

    [Fact]
    public void Application_does_not_know_the_outer_layers() =>
        AssertNoDependency(Types.InAssembly(Application).That().HaveNameMatching(".*"),
            "DarKhadija.Infrastructure", "DarKhadija.Api", "Microsoft.AspNetCore", "Microsoft.Data", "StackExchange");

    [Fact]
    public void Infrastructure_does_not_know_the_api() =>
        AssertNoDependency(Types.InAssembly(Infrastructure).That().HaveNameMatching(".*"), "DarKhadija.Api");

    [Fact]
    public void Api_uses_infrastructure_only_in_the_composition_root() =>
        AssertNoDependency(Types.InAssembly(Api).That().ResideInNamespace("DarKhadija.Api"),
            "DarKhadija.Infrastructure", "Microsoft.EntityFrameworkCore", "StackExchange");

    /// <summary>Guards the test above: it would pass without checking anything if the namespaces moved.</summary>
    [Fact]
    public void Api_types_live_in_the_api_namespace_except_the_composition_root()
    {
        Assert.NotEmpty(Types.InAssembly(Api).That().ResideInNamespace("DarKhadija.Api").GetTypes());

        var outside = Api.GetTypes()
            .Where(type => type.FullName is { } name
                && !name.StartsWith("DarKhadija.Api", StringComparison.Ordinal)
                && !name.StartsWith("Microsoft.", StringComparison.Ordinal)
                && !name.StartsWith("System.", StringComparison.Ordinal)
                && !name.StartsWith('<'));
        Assert.All(outside, type => Assert.StartsWith("Program", type.FullName));
    }

    private static void AssertNoDependency(PredicateList types, params string[] forbidden)
    {
        var result = types.ShouldNot().HaveDependencyOnAny(forbidden).GetResult();
        Assert.True(result.IsSuccessful, string.Join(", ", result.FailingTypeNames ?? []));
    }
}
