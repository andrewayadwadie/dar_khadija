using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.BackInStock;

/// <summary>She does not wait for this size any more (016, FR-002). Fine also when she never did.</summary>
public sealed record CancelAlert(int VariantId) : ICommand<Unit>, IWithoutTransaction;

internal sealed class CancelAlertHandler(IAppDbContext db, AlertDesk desk) : ICommandHandler<CancelAlert, Unit>
{
    public async Task<Result<Unit>> HandleAsync(CancelAlert command, CancellationToken cancellationToken)
    {
        if (await desk.FindPhoneAsync(cancellationToken) is { } phone)
        {
            await db.BackInStockAlerts.WaitingFor(phone).Where(alert => alert.VariantId == command.VariantId)
                .ExecuteDeleteAsync(cancellationToken);
        }

        return new Unit();
    }
}
