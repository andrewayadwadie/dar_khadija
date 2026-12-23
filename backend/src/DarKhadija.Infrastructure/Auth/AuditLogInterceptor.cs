using System.Globalization;
using System.Reflection;
using System.Text.Encodings.Web;
using System.Text.Json;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace DarKhadija.Infrastructure.Auth;

/// <summary>
/// Writes an audit entry for every change to an <see cref="IAudited"/> entity, in the same transaction. A change to
/// an <see cref="IAuditedForAdmins"/> entity counts only while an admin is signed in.
/// Must run after the interceptors that set times and turn deletes into updates.
/// </summary>
/// <remarks>
/// It sees tracked changes only. A use case that writes with ExecuteUpdate or ExecuteDelete must add its
/// own entry.
/// </remarks>
internal sealed class AuditLogInterceptor(ICurrentAdmin current, IClock clock) : SaveChangesInterceptor
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping, // Arabic stays readable in the database.
    };

    /// <summary>Set by the database or by saving, so they say nothing about what the admin did.</summary>
    private static readonly HashSet<string> Automatic =
        ["Id", nameof(IAuditable.CreatedAt), nameof(IAuditable.UpdatedAt), "RowVersion"];

    private readonly List<EntityEntry> _added = [];

    public override InterceptionResult<int> SavingChanges(DbContextEventData eventData, InterceptionResult<int> result)
    {
        BeforeSave(eventData.Context!);
        return result;
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        BeforeSave(eventData.Context!);
        return ValueTask.FromResult(result);
    }

    public override int SavedChanges(SaveChangesCompletedEventData eventData, int result)
    {
        if (RecordAdded(eventData.Context!))
        {
            eventData.Context!.SaveChanges();
        }

        return result;
    }

    public override async ValueTask<int> SavedChangesAsync(
        SaveChangesCompletedEventData eventData, int result, CancellationToken cancellationToken = default)
    {
        if (RecordAdded(eventData.Context!))
        {
            await eventData.Context!.SaveChangesAsync(cancellationToken);
        }

        return result;
    }

    public override void SaveChangesFailed(DbContextErrorEventData eventData) => _added.Clear();

    public override Task SaveChangesFailedAsync(
        DbContextErrorEventData eventData, CancellationToken cancellationToken = default)
    {
        _added.Clear();
        return Task.CompletedTask;
    }

    private void BeforeSave(DbContext context)
    {
        _added.Clear();
        var entries = context.ChangeTracker.Entries().ToList();
        if (entries.Exists(entry => entry is
            { Entity: AuditLog, State: EntityState.Modified or EntityState.Deleted }))
        {
            throw new InvalidOperationException("Audit entries are never changed or deleted.");
        }

        foreach (var entry in entries.Where(entry => IsRecorded(entry.Entity)))
        {
            switch (entry.State)
            {
                case EntityState.Added:
                    _added.Add(entry); // Its Id is known only after saving.
                    break;
                case EntityState.Modified when IsSoftDelete(entry):
                case EntityState.Deleted:
                    Record(context, entry, AuditActions.Deleted, Changes(entry, hasOld: true, hasNew: false));
                    break;
                case EntityState.Modified when Changes(entry, hasOld: true, hasNew: true) is { Count: > 0 } changes:
                    Record(context, entry, AuditActions.Updated, changes);
                    break;
            }
        }

        if (_added.Count > 0 && context.Database.CurrentTransaction is null)
        {
            throw new InvalidOperationException(
                "Save new audited rows inside a transaction, or the row could exist without its audit entry.");
        }
    }

    private bool RecordAdded(DbContext context)
    {
        if (_added.Count == 0)
        {
            return false;
        }

        foreach (var entry in _added)
        {
            Record(context, entry, AuditActions.Created, Changes(entry, hasOld: false, hasNew: true));
        }

        _added.Clear();
        return true;
    }

    private void Record(DbContext context, EntityEntry entry, string action, Dictionary<string, object> changes)
    {
        var key = entry.Metadata.FindPrimaryKey()!.Properties
            .Select(property => Convert.ToString(entry.Property(property).CurrentValue, CultureInfo.InvariantCulture));
        context.Add(new AuditLog(
            AuditCategory.Change, action, entry.Metadata.ClrType.Name, string.Join(',', key), current.Id, current.Ip,
            clock.UtcNow, JsonSerializer.Serialize(changes, Json)));
    }

    private static bool IsSoftDelete(EntityEntry entry) =>
        entry.Entity is ISoftDelete { IsDeleted: true }
        && entry.Property(nameof(ISoftDelete.IsDeleted)).OriginalValue is false;

    private static Dictionary<string, object> Changes(EntityEntry entry, bool hasOld, bool hasNew)
    {
        var changes = new Dictionary<string, object>();
        Collect(entry.Properties, entry.ComplexProperties, prefix: "");
        return changes;

        void Collect(
            IEnumerable<PropertyEntry> properties, IEnumerable<ComplexPropertyEntry> groups, string prefix)
        {
            foreach (var property in properties.Where(property => IsRecorded(property.Metadata.PropertyInfo)
                && !Automatic.Contains(property.Metadata.Name)))
            {
                var (old, @new) = (hasOld ? Readable(property, property.OriginalValue) : null,
                    hasNew ? Readable(property, property.CurrentValue) : null);
                if (hasOld && hasNew && Equals(old, @new))
                {
                    continue;
                }

                var change = new Dictionary<string, object?>();
                var isNamedOnly = Has<AuditedWithoutValueAttribute>(property.Metadata.PropertyInfo);
                if (hasOld && !isNamedOnly)
                {
                    change["old"] = old;
                }

                if (hasNew && !isNamedOnly)
                {
                    change["new"] = @new;
                }

                changes[JsonNamingPolicy.CamelCase.ConvertName(prefix + property.Metadata.Name)] = change;
            }

            foreach (var group in groups.Where(group => IsRecorded(group.Metadata.PropertyInfo)))
            {
                Collect(group.Properties, group.ComplexProperties, prefix + group.Metadata.Name);
            }
        }
    }

    private bool IsRecorded(object entity) => entity is IAudited && (entity is not IAuditedForAdmins || current.Id is not null);

    private static bool IsRecorded(PropertyInfo? property) => !Has<NotAuditedAttribute>(property);

    private static bool Has<TAttribute>(PropertyInfo? property) where TAttribute : Attribute =>
        property?.IsDefined(typeof(TAttribute), inherit: true) is true;

    /// <summary>Enums by name, value objects as they are stored, lists as JSON so that they can be compared.</summary>
    private static object? Readable(PropertyEntry property, object? value) => value switch
    {
        null => null,
        Enum name => name.ToString(),
        _ when property.Metadata.GetValueConverter() is { } converter => converter.ConvertToProvider(value),
        string or ValueType => value,
        _ => JsonSerializer.Serialize(value, Json),
    };
}
