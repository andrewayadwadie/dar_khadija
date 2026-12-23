using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Settings.Governorates;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Settings;

/// <inheritdoc cref="Contact.ContactSettings"/>
/// <param name="FreeShippingThreshold">Null when no order ships free.</param>
/// <param name="MaxOrderTotal">The most an order may cost with shipping. Null for no maximum.</param>
/// <param name="MaxOpenOrders">How many orders of one customer may be on their way at once.</param>
/// <param name="Governorates">All 27, in the order shoppers see the active ones.</param>
public sealed record ShippingSettings(
    decimal? FreeShippingThreshold, int LowStockThreshold, decimal? MaxOrderTotal, int MaxOpenOrders,
    IReadOnlyList<GovernorateView> Governorates,
    int Version, DateTime? SavedAt, string? SavedBy, string? ReturnSummaryAr, string? ReturnSummaryEn);

/// <param name="Id">Governorates are never added or removed, so every one has an id.</param>
public sealed record GovernorateInput(
    int Id, decimal? ShippingFee, int? DeliveryDaysMin, int? DeliveryDaysMax, bool IsActive);

/// <summary>
/// Replaces the whole shipping tab: thresholds, order limits, return summaries and every governorate, in order. All of it or nothing;
/// when governorates are refused, each one is named by its place in the list.
/// </summary>
public sealed record UpdateShipping(
    decimal? FreeShippingThreshold, int LowStockThreshold, decimal? MaxOrderTotal, int MaxOpenOrders,
    IReadOnlyList<GovernorateInput> Governorates,
    int Version, string? ReturnSummaryAr = null, string? ReturnSummaryEn = null) : ICommand<AdminSettings>, IPublicSettingsChange;

internal sealed class UpdateShippingValidator : AbstractValidator<UpdateShipping>
{
    private const string AmountMessage = "More than zero with at most two decimals, or empty for none.";

    public UpdateShippingValidator()
    {
        RuleFor(command => command.FreeShippingThreshold).Must(IsAmountOrNone).WithMessage(AmountMessage);
        RuleFor(command => command.MaxOrderTotal).Must(IsAmountOrNone).WithMessage(AmountMessage);
        RuleFor(command => command.MaxOpenOrders)
            .InclusiveBetween(SiteSettings.MinOpenOrders, SiteSettings.MostOpenOrders);
        RuleFor(command => command.LowStockThreshold)
            .InclusiveBetween(SiteSettings.MinLowStockThreshold, SiteSettings.MaxLowStockThreshold);

        RuleFor(command => command.ReturnSummaryAr).Must(SiteSettings.IsValidReturnSummary)
            .WithMessage(SiteSettings.ReturnSummaryValidationMessage);
        RuleFor(command => command.ReturnSummaryEn).Must(SiteSettings.IsValidReturnSummary)
            .WithMessage(SiteSettings.ReturnSummaryValidationMessage);

        // A list that is left out is a mistake, not a request to change nothing.
        RuleFor(command => command.Governorates).Cascade(CascadeMode.Stop).NotNull()
            .Must(all => all.Select(governorate => governorate?.Id).Distinct().Count() == all.Count)
            .WithMessage("A governorate is named twice.");
        RuleForEach(command => command.Governorates).NotNull().SetValidator(new GovernorateInputValidator());
    }

    private static bool IsAmountOrNone(decimal? amount) =>
        amount is null || (amount > 0 && Money.Create(amount.Value).IsSuccess);
}

internal sealed class GovernorateInputValidator : AbstractValidator<GovernorateInput>
{
    private const string DaysMessage = "Delivery days are 1 to 30, the shortest first.";

    public GovernorateInputValidator()
    {
        RuleFor(governorate => governorate.ShippingFee)
            .Must(fee => fee is null || Money.Create(fee.Value).IsSuccess)
            .WithMessage("Zero or more, with at most two decimals.");
        RuleFor(governorate => governorate.DeliveryDaysMin)
            .InclusiveBetween(Governorate.MinDeliveryDays, Governorate.MaxDeliveryDays).WithMessage(DaysMessage);
        RuleFor(governorate => governorate.DeliveryDaysMax)
            .InclusiveBetween(Governorate.MinDeliveryDays, Governorate.MaxDeliveryDays).WithMessage(DaysMessage)
            .GreaterThanOrEqualTo(governorate => governorate.DeliveryDaysMin).WithMessage(DaysMessage);

        // Both or neither.
        RuleFor(governorate => governorate.DeliveryDaysMin).NotNull().WithMessage(DaysMessage)
            .When(governorate => governorate.DeliveryDaysMax is not null);
        RuleFor(governorate => governorate.DeliveryDaysMax).NotNull().WithMessage(DaysMessage)
            .When(governorate => governorate.DeliveryDaysMin is not null);
    }
}

internal sealed class UpdateShippingHandler(
    IAppDbContext db, ISettingsLock settingsLock, ICurrentAdmin current, IClock clock)
    : ICommandHandler<UpdateShipping, AdminSettings>
{
    public async Task<Result<AdminSettings>> HandleAsync(UpdateShipping command, CancellationToken cancellationToken)
    {
        var settings = await settingsLock.LockAsync(cancellationToken);
        var updated = settings.UpdateShipping(
            command.Version,
            command.FreeShippingThreshold is { } amount ? Money.Create(amount).Value : null,
            (byte)command.LowStockThreshold,
            command.MaxOrderTotal is { } most ? Money.Create(most).Value : null,
            (byte)command.MaxOpenOrders,
            current.Id, clock.UtcNow, command.ReturnSummaryAr, command.ReturnSummaryEn);
        if (updated.IsFailure)
        {
            return updated.Error;
        }

        var governorates = await db.Governorates.ToListAsync(cancellationToken);
        var changed = Change(governorates, command.Governorates);
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        var ordered = DisplayOrder.Apply(
            governorates, [.. command.Governorates.Select((input, index) => new ItemPosition(input.Id, index + 1))]);
        if (ordered.IsFailure)
        {
            return ordered.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return await db.ReadAdminSettingsAsync(cancellationToken);
    }

    /// <summary>Tries every governorate, so that one answer names all those that need a fee or days.</summary>
    private static Result Change(List<Governorate> governorates, IReadOnlyList<GovernorateInput> inputs)
    {
        var byId = governorates.ToDictionary(governorate => governorate.Id);
        List<string> incomplete = [];
        foreach (var (input, index) in inputs.Select((input, index) => (input, index)))
        {
            if (!byId.TryGetValue(input.Id, out var governorate))
            {
                return SettingsErrors.GovernorateNotFound;
            }

            var result = governorate.Change(
                input.ShippingFee is { } fee ? Money.Create(fee).Value : null,
                (byte?)input.DeliveryDaysMin, (byte?)input.DeliveryDaysMax, input.IsActive);
            if (result.IsFailure && result.Error.Code == "GOVERNORATE_INCOMPLETE")
            {
                incomplete.AddRange(result.Error.Fields!.Keys.Select(field => $"governorates[{index}].{field}"));
            }
            else if (result.IsFailure)
            {
                return result.Error;
            }
        }

        return incomplete.Count == 0 ? Result.Success() : SettingsErrors.GovernorateIncomplete(incomplete);
    }
}
