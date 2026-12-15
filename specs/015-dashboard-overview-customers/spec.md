# Feature Specification: Dashboard overview, customers and reports

**Feature Branch**: `015-dashboard-overview-customers`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Dashboard home with today's and this month's orders and revenue, orders by status, low-stock variants, pending reviews, new messages, top products, top searches and coupon performance. Customers list with details (orders, reviews, addresses), block/unblock. Simple sales reports with export. See docs/02-product-spec.md §3.2, §3.7."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Owner sees the business at a glance (Priority: P1)
After signing in she sees KPI cards (orders today, revenue today — delivered and expected COD —, this month vs last month, average order value, new customers), an orders-by-status strip linking to filtered orders, a revenue chart for the last 30 days, "needs attention" lists (pending orders older than 24 h, low-stock variants, pending reviews, new messages, missing brand email) and top products and searches.

**Why this priority**: The first screen admins use every day.

**Independent Test**: With seeded orders, KPIs match SQL calculations; clicking "Pending (7)" opens the filtered orders list.

**Acceptance Scenarios**:
1. **Given** a date range picker (today, 7 days, 30 days, this month, custom), **When** she changes it, **Then** all cards and charts update.
2. **Given** an OrdersStaff admin, **When** she opens the overview, **Then** she sees order KPIs only (no revenue or catalogue).

---

### User Story 2 - Manager manages customers (Priority: P1)
Customers list with search (name, phone, email), filters (gender, age range, has orders, blocked, registered date), columns (name, phone, orders count, total spent, last order, registered). Customer detail shows profile, addresses, orders, reviews, coupons used, and a block/unblock action with reason.

**Acceptance Scenarios**:
1. **Given** a customer is blocked, **When** she tries to sign in or order, **Then** she is refused (010/011).
2. **Given** the list, **When** she exports CSV, **Then** the file includes the filtered customers (Owner only, because of personal data).

---

### User Story 3 - Owner reads sales reports (Priority: P2)
Reports: sales by day/week/month, by category, by product, by governorate, by coupon; cancellations and returns rate; export CSV.

---

### User Story 4 - Manager acts on low stock (Priority: P2)
Low-stock report: variants at or below threshold and sold-out ones, with quick "adjust stock" action.

### Edge Cases
- Revenue definition: "Delivered revenue" counts Delivered orders; "Expected" counts Confirmed → Shipped; Cancelled/Returned excluded.
- Times are in Cairo; day boundaries in Cairo time.
- Large ranges (1 year) → aggregated by month.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The overview MUST show KPIs, status counts, revenue chart, attention lists, top products, top searches and top coupons for a chosen period, respecting role permissions.
- **FR-002**: Admins MUST list, search, filter and view customers with their orders, reviews, addresses and coupon usage.
- **FR-003**: Owner/Manager MUST block and unblock customers with a reason (audit-logged).
- **FR-004**: Reports MUST cover sales by period, category, product, governorate and coupon, with CSV export.
- **FR-005**: Customer CSV export MUST be Owner-only.
- **FR-006**: Low-stock report MUST list variants under threshold and sold out, with quick adjust.

### Key Entities
Reads Orders, OrderItems, Customers, Reviews, ContactMessages, SearchLog, Coupons/Redemptions, Variants.

## Success Criteria *(mandatory)*
- **SC-001**: Overview loads in < 1 s p95 for a 30-day range with 50k orders.
- **SC-002**: KPI numbers match reconciliation queries exactly.

## Assumptions
- No external analytics in the dashboard (storefront analytics in 016).
