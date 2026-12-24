using System.Net;
using Amazon.Runtime;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Promotions;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using StackExchange.Redis;
using ErrorType = DarKhadija.Domain.Common.ErrorType;

namespace DarKhadija.Infrastructure;

internal sealed class ExceptionTranslator : IExceptionTranslator
{
    private static readonly Error Conflict = new(
        "CONCURRENCY_CONFLICT", "The record was changed by someone else. Reload and try again.", ErrorType.Conflict);

    private static readonly Error Unavailable = new(
        "SERVICE_UNAVAILABLE", "A required service is not available.", ErrorType.Unavailable);

    public Error? Translate(Exception exception)
    {
        // EF Core wraps the original error, for example after its last retry.
        for (var current = exception; current is not null; current = current.InnerException)
        {
            switch (current)
            {
                case DbUpdateConcurrencyException:
                    return Conflict;
                case SqlException { Number: 2601 or 2627 } duplicate
                    when duplicate.Message.Contains("IX_Customers_PhoneE164", StringComparison.Ordinal):
                    return CustomerErrors.PhoneTaken;
                case SqlException { Number: 2601 or 2627 } duplicate
                    when duplicate.Message.Contains("IX_CouponCodes_Code", StringComparison.Ordinal):
                    return CouponErrors.CodeTaken;
                case SqlException { Number: 2601 or 2627 }: // Someone else took a unique value first.
                    return Conflict;
                case SqlException sql when IsConnectionFailure(sql):
                case RedisConnectionException or RedisTimeoutException:
                case AmazonServiceException { StatusCode: 0 or >= HttpStatusCode.InternalServerError }: // Image storage
                    return Unavailable;
            }
        }

        return null;
    }

    private static bool IsConnectionFailure(SqlException exception) =>
        exception.Class >= 20 // The connection is broken or was never made.
        || exception.Number
            is -2 // Timeout
            or 4060 // Database does not exist yet or is closed
            or 18456; // Login refused, also while the server is starting
}
