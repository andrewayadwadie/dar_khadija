using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Settings.Contact;

public sealed record PhoneView(
    int Id, string LabelAr, string LabelEn, string Number, bool IsWhatsApp, bool IsPrimaryWhatsApp, int DisplayOrder)
{
    internal static PhoneView Of(StorePhone phone) => new(
        phone.Id, phone.Label.Ar, phone.Label.En, phone.Number.Value,
        phone.IsWhatsApp, phone.IsPrimaryWhatsApp, phone.DisplayOrder);
}

/// <param name="Id">Null for a new number.</param>
/// <param name="Number">International, or an Egyptian mobile such as 010….</param>
public sealed record PhoneInput(
    int? Id, string LabelAr, string LabelEn, string Number, bool IsWhatsApp, bool IsPrimaryWhatsApp);

public sealed record ListPhones : IQuery<IReadOnlyList<PhoneView>>;

internal sealed class PhoneInputValidator : AbstractValidator<PhoneInput>
{
    public PhoneInputValidator()
    {
        RuleFor(phone => phone.LabelAr).NotEmpty().MaximumLength(StorePhone.MaxLabelLength);
        RuleFor(phone => phone.LabelEn).NotEmpty().MaximumLength(StorePhone.MaxLabelLength);
        RuleFor(phone => phone.Number).Must(number => PhoneNumber.Create(number).IsSuccess)
            .WithMessage("The phone number is not valid.");
        RuleFor(phone => phone.IsPrimaryWhatsApp).Must((phone, isPrimary) => phone.IsWhatsApp || !isPrimary)
            .WithMessage(SettingsErrors.PrimaryNotWhatsApp.Message);
    }
}

internal static class PhoneQueries
{
    public static IOrderedQueryable<StorePhone> InOrder(this IQueryable<StorePhone> phones) =>
        phones.OrderBy(phone => phone.DisplayOrder).ThenBy(phone => phone.Id);

    public static async Task<IReadOnlyList<PhoneView>> ListPhonesAsync(
        this IAppDbContext db, CancellationToken cancellationToken) =>
        [.. (await db.StorePhones.AsNoTracking().InOrder().ToListAsync(cancellationToken)).Select(PhoneView.Of)];
}

internal sealed class ListPhonesHandler(IAppDbContext db) : IQueryHandler<ListPhones, IReadOnlyList<PhoneView>>
{
    public async Task<Result<IReadOnlyList<PhoneView>>> HandleAsync(ListPhones query, CancellationToken cancellationToken) =>
        Result.Success(await db.ListPhonesAsync(cancellationToken));
}

internal static class PhoneChanges
{
    /// <summary>
    /// Makes the numbers exactly these, in this order. The last changes still have to be saved, and the
    /// caller's transaction undoes everything when one is refused.
    /// </summary>
    public static async Task<Result> ReplacePhonesAsync(
        this IAppDbContext db, IReadOnlyList<PhoneInput> wanted, CancellationToken cancellationToken)
    {
        var all = await db.StorePhones.ToListAsync(cancellationToken);
        if (wanted.Any(input => input.Id is { } id && !all.Exists(phone => phone.Id == id)))
        {
            return SettingsErrors.PhoneNotFound;
        }

        var removed = all.FindAll(phone => !wanted.Any(input => input.Id == phone.Id));
        db.StorePhones.RemoveRange(removed);
        all.RemoveAll(removed.Contains);

        // First the old primary number loses its mark: the database never allows two, even for a moment.
        foreach (var phone in all.Where(phone => !wanted.Any(input => input.Id == phone.Id && input.IsPrimaryWhatsApp)))
        {
            phone.GiveUpMark();
        }

        await db.SaveChangesAsync(cancellationToken);

        for (var index = 0; index < wanted.Count; index++)
        {
            var saved = Save(db, all, wanted[index]);
            if (saved.IsFailure)
            {
                return saved.Error;
            }

            saved.Value.MoveTo(index + 1);
        }

        return Result.Success();
    }

    private static Result<StorePhone> Save(IAppDbContext db, List<StorePhone> all, PhoneInput input)
    {
        var label = LocalizedText.Create(input.LabelAr, input.LabelEn, StorePhone.MaxLabelLength).Value;
        var number = PhoneNumber.Create(input.Number).Value;
        if (input.Id is { } id)
        {
            var phone = all.Single(phone => phone.Id == id);
            var changed = phone.Change(all, label, number, input.IsWhatsApp, input.IsPrimaryWhatsApp);
            return changed.IsSuccess ? phone : changed.Error;
        }

        var added = StorePhone.Add(all, label, number, input.IsWhatsApp, input.IsPrimaryWhatsApp);
        if (added.IsSuccess)
        {
            all.Add(added.Value);
            db.StorePhones.Add(added.Value);
        }

        return added;
    }
}
