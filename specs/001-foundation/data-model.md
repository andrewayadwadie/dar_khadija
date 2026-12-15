# Data Model: Foundation

**Date**: 2026-12-15 | **Plan**: [plan.md](./plan.md)

001 has **no business tables and no business seed data**. It defines the conventions that later features build on. Full table definitions live in `docs/05-data-model.md`.

## Base types (Domain)

| Type | Members | Rules |
|---|---|---|
| `Entity<TId>` | `Id` | `int` identity by default, `Guid` for public tokens. Equal when type and `Id` match |
| `AuditableEntity<TId>` | `CreatedAt`, `UpdatedAt` | UTC `datetime2`. Set by the save interceptor through `IClock`, never by callers |
| `ISoftDelete` | `IsDeleted` | Delete becomes an update; a global query filter hides deleted rows |
| `IAggregateRoot` | marker | Only aggregate roots are loaded and saved directly |
| `RowVersion` | `byte[]` | Added only where concurrent edits matter. A conflict returns `CONCURRENCY_CONFLICT` |

## Value objects (Domain)

| Type | Fields | Validation | Storage |
|---|---|---|---|
| `Money` | `Amount` | EGP, zero or more, at most 2 decimal places | `decimal(18,2)` |
| `LocalizedText` | `Ar`, `En` | Both required, trimmed, maximum length set per use | Two columns, `…Ar` and `…En` |
| `PhoneNumber` | `Value` | Valid E.164; Egyptian local input such as `010…` is normalised to `+20…` | `varchar(16)` |
| `Slug` | `Value` | Lower-case Latin letters, digits and single hyphens; at most 200 characters | `varchar(200)`, unique where used |

Creating an invalid value returns a failed `Result` with an error code; it does not throw.

## Result and errors
- `Result` / `Result<T>`: success, or one `Error`.
- `Error`: `Code` (stable, `UPPER_SNAKE_CASE`), `Message` (English, for developers), `Type`.
- `ErrorType` → HTTP status is defined in [contracts/errors.md](./contracts/errors.md).

## Seeding contract
`IDataSeeder` has an `Order` and one asynchronous `Seed` operation.
- Seeders run from lowest to highest `Order`, after migrations, in Development only.
- Each seeder checks for existing rows by natural key, so a second run changes nothing.
- A seeder never overwrites a row an admin has edited.

| Data | Owner |
|---|---|
| First Owner admin (from secrets) | 002 |
| 27 governorates | 003 |
| Colours, sizes, product types | 004 |

## Browser-stored state

| Key | Where | Values | Written by |
|---|---|---|---|
| `dk-locale` | cookie, storefront | `ar`, `en` | `LanguageSwitch` only |
| `dk-admin-locale` | cookie, dashboard | `ar`, `en` | `LanguageSwitch` only |
| `dk-theme` | `localStorage`, each app | `light`, `dark`; missing means follow the device | `ThemeToggle` only |

Any other value is treated as missing.
