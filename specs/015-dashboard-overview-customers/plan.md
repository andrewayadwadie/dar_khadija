# Implementation Plan: Dashboard overview, customers and reports

> Note from the 011 plan (revised 2026-12-23): there are no `OrderPlaced` / `OrderStatusChanged` events. Clear the overview's cache tag from the order commands, as `IPublicChange` does, or cache it for a short time only.
>
> Note from the 014 plan (revised 2026-12-26): the menu already shows pending reviews (013, `GET /admin/reviews/counts`) and new messages (014, `GET /admin/messages/counts`). Only pending orders are missing (`GET /admin/orders/counts` exists since 011), so `GET /menu-counts` may not be needed. The overview's "needs attention" can also show `emailsFail` of the messages counts.

**Branch**: `015-dashboard-overview-customers` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
Read-only query handlers with SQL aggregates (indexed views avoided; plain grouped queries with good indexes + 2-minute HybridCache), customer admin endpoints, CSV exports, and dashboard pages with charts.

## Technical Context
**Primary Dependencies**: EF Core projections, raw SQL for time-bucketed aggregates (`DATETRUNC` in SQL Server 2022+ with `AT TIME ZONE 'Egypt Standard Time'`), CsvHelper; dashboard: Recharts (or visx), TanStack Table, date-range picker
**Storage**: existing tables; new index Order (PlacedAt) include (Status, Total, Discount, ShipToGovernorateId)

## Constitution Check
VIII (role filtering of KPIs; Owner-only PII export; audit for block) ✓ · X (reconciliation tests) ✓

## Project Structure
```text
backend/src/Application/Admin/
├── Overview/ GetOverview (period) → OverviewDto
├── Customers/ ListCustomers, GetCustomer, BlockCustomer, UnblockCustomer, ExportCustomersCsv
├── Reports/ SalesByPeriod, SalesByCategory, SalesByProduct, SalesByGovernorate, SalesByCoupon, CancellationsReturns, ExportReportCsv
└── Stock/ LowStockReport (reuses 004)
backend/src/Api/Endpoints/Admin/ OverviewEndpoints, CustomersEndpoints, ReportsEndpoints
frontend/apps/dashboard/app/[locale]/(admin)/ page.tsx (overview) · customers/ · customers/[id]/ · reports/{sales,products,categories,governorates,coupons,returns}/ · stock/low/
```

## Contracts (`/api/v1/admin`)
- `GET /overview?from&to` → `{ kpis:{ ordersCount, deliveredRevenue, expectedRevenue, aov, newCustomers, previousPeriod:{...} }, statusCounts:{...}, revenueSeries:[{date, delivered, expected}], attention:{ stalePending:[], lowStock:[], pendingReviews, newMessages, brandEmailMissing }, topProducts:[{id,name,qty,revenue}], topSearches:[], zeroResultSearches:[], topCoupons:[{code, uses, discount}] }` (fields omitted per role)
- `GET /menu-counts` → `{ pendingOrders?, pendingReviews?, newMessages? }` (deferred from 002; fields omitted per role)
- `GET /customers?q&gender&ageMin&ageMax&hasOrders&blocked&from&to&sort&page` · `GET /customers/{id}` · `POST /customers/{id}/block` `{ reason }` · `POST /customers/{id}/unblock` · `GET /customers/export.csv` (Owner)
- `GET /reports/sales?groupBy=day|week|month&from&to` · `/reports/categories` · `/reports/products` · `/reports/governorates` · `/reports/coupons` · `/reports/cancellations` · each with `.csv`

## Design details
- Period boundaries computed in Cairo time then converted to UTC for queries.
- Blocking: sets `IsBlocked`, revokes refresh tokens, audit entry; unblock reverses.
- Overview cache key includes role and period; invalidated by `OrderPlaced`/`OrderStatusChanged` outbox events (tag `overview`).
- Charts: tokens for series colours (primary for expected, secondary for delivered), RTL axis mirroring, numbers formatted by locale.

- Menu counts: a light query of their own, not part of the overview; refreshed after an admin's own change, when the tab gets focus and every minute. Shown in `Sidebar.tsx` from 002.

## Testing
- Integration: seeded dataset → expected KPI JSON snapshot; role-specific omission; block flow revokes tokens; CSV headers bilingual.

## Complexity Tracking
None.
