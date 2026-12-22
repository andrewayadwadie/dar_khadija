# Feature Specification: Notifications, SEO, performance and launch readiness

**Feature Branch**: `016-notifications-seo-launch`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "WhatsApp notifications for order confirmation and each status change; back-in-stock alerts for sold-out variants; SEO (hreflang, sitemap, robots, structured data, Open Graph); performance budgets; privacy-friendly analytics; error tracking; backups; security hardening; production deployment. See docs/02-product-spec.md §4 and §5 phase 7."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Customer gets WhatsApp updates (Priority: P1)
After placing an order she receives a WhatsApp message with the order number, total (COD amount) and a tracking link; she gets another when it is confirmed, shipped and delivered, in her language.

**Independent Test**: Place an order with a test number and move it through statuses; each message arrives once.

**Acceptance Scenarios**:
1. **Given** an order placed, **When** the outbox processes it, **Then** one confirmation message is sent (no duplicates on retries).
2. **Given** the admin moves the order to Shipped, **When** saved, **Then** a "your order is on the way" message is sent.
3. **Given** the provider fails, **When** retries are exhausted, **Then** the failure is visible in the dashboard order timeline.

---

### User Story 2 - Shopper is told when a size is back (Priority: P2)
On a sold-out variant she taps "أبلغيني عند التوفر / Notify me", confirms her WhatsApp number (prefilled if signed in), and gets one message when stock returns.

**Acceptance Scenarios**:
1. **Given** 12 subscribers for a variant, **When** stock goes from 0 to 5, **Then** all 12 get one message with the product link, and subscriptions close.

---

### User Story 3 - Store is found on Google and shares well (Priority: P1)
Every public page has localised titles and descriptions, canonical and hreflang (ar/en, x-default ar), Open Graph/Twitter images; sitemap with all categories, products and pages in both languages; robots rules; structured data (Organization, WebSite with SearchAction, Product, BreadcrumbList).

---

### User Story 4 - Store is fast, observable and safe (Priority: P1)
Performance budgets are enforced in CI; errors are tracked with alerts; databases are backed up daily and restore is tested; security headers and dependency scanning are on; production deploy is one pipeline.

---

### User Story 5 - Admin sees and ends her active sessions (Priority: P3)
On her profile she sees every device signed in to her account, with browser, IP address, sign-in time and last activity, and ends any one of them. Deferred from 002, which has only "sign out everywhere".

**Independent Test**: Sign in on two browsers, end one session from the other, and the first is sent to sign-in on its next request.

**Acceptance Scenarios**:
1. **Given** an admin signed in on two devices, **When** she opens her profile, **Then** she sees both sessions, with the current one marked.
2. **Given** that list, **When** she ends the other session, **Then** it is refused from its next request, this one continues, and an audit entry is written.
3. **Given** the id of another admin's session, **When** she tries to end it, **Then** she gets the same "not found" answer as for an id that does not exist.

### Edge Cases
- A session that ended or expired while the list was open → ending it succeeds quietly and the list refreshes.
- Customer opted out of WhatsApp marketing → transactional order messages still sent (order updates are service messages); back-in-stock only when requested.
- Product without images → OG image falls back to brand image.
- Sitemap > 50k URLs → split index.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The system MUST send WhatsApp template messages for order placed, confirmed, shipped, delivered, cancelled, in the order's language, exactly once per event.
- **FR-002**: Shoppers MUST subscribe to back-in-stock alerts per variant; alerts MUST be sent once when stock returns, then closed.
- **FR-003**: All public pages MUST have localised metadata, canonical, hreflang, OG images; a sitemap and robots MUST be generated; structured data MUST be valid.
- **FR-004**: CI MUST enforce Lighthouse budgets (≥ 90 mobile performance on home/category/product) and bundle size budgets.
- **FR-005**: Privacy-friendly analytics MUST track page views and key events (add to bag, begin checkout, order placed, coupon applied, search) without personal data.
- **FR-006**: Errors MUST be tracked in API and both apps with alerts.
- **FR-007**: Database backups MUST run daily with 14-day retention and a tested restore procedure.
- **FR-008**: Security hardening: security headers (CSP, HSTS, frame-ancestors), dependency and secret scanning, admin IP allowlist option.
- **FR-009**: Production deployment MUST be automated with migrations and zero-downtime rollout.
- **FR-010**: An admin MUST be able to list her own active sessions (device, IP address, sign-in time, last activity, whether it is the current one) and end any single one at once. She MUST never see or end another admin's, and no token or hash may be returned.

### Key Entities
- **NotificationLog** (order, type, channel, status, attempts, provider id), **BackInStockSubscription** (variant, phone, customer?, locale, notified at).

## Success Criteria *(mandatory)*
- **SC-001**: 99% of order messages sent within 1 minute of the event.
- **SC-002**: All key pages pass Rich Results test and Lighthouse SEO 100.
- **SC-003**: Restore drill completes in under 1 hour.

## Assumptions
- WhatsApp templates approved by Meta before launch (utility category for order updates).
- Hosting is chosen at the end of the project, before this feature starts (ROADMAP decision 8); the deployment part is finalised then.
- Launch requirement from 009: the API's `ForwardedHeaders:TrustedNetworks` MUST name the host's proxies, and it must be checked on the deployed site that two shoppers have different addresses. Otherwise every shopper shares one limit for new bags, newsletter joins and searches.
