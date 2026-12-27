# Feature Specification: Notifications, SEO, performance and launch readiness

**Feature Branch**: `016-notifications-seo-launch`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "WhatsApp notifications for order confirmation and each status change; back-in-stock alerts for sold-out variants; SEO (hreflang, sitemap, robots, structured data, Open Graph); performance budgets; privacy-friendly analytics; error tracking; backups; security hardening; production deployment. See docs/02-product-spec.md §4 and §5 phase 7."

## Clarifications

### Session 2026-12-27
- Q: Where should the live shop run? → A: On one rented Linux server, everything in Docker containers, with SQL Server 2025 Express (free, up to 50 GB per database). The setup names no provider, so the server can stand in Europe or in Egypt.
- Q: When does this feature count as finished, while the WhatsApp account at Meta is not ready? → A: When the shop runs on its real server and domain, closed to the public behind a password and hidden from search engines. One switch opens it later, when WhatsApp works.
- Q: Which WhatsApp messages does a customer get about her order? → A: Five: order received, confirmed, on its way, delivered and cancelled. "Preparing" and returns are seen in her account only, and no message asks her to rate.
- Q: Who may ask for a message when a sold-out size is back? → A: Everyone, for a proven number: signed-in customers with one tap, guests after confirming the number with a WhatsApp code, without making an account.
- Q: How are visits and sales steps measured? → A: With a small open-source tool on our own server, without cookies and without a consent question. No Meta Pixel and no Google Analytics; tracking ads would be a change of its own.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Customer gets WhatsApp updates (Priority: P1)
After placing an order she receives a WhatsApp message with the order number, amount to pay on delivery and a link to the order in her account; she gets another when it is confirmed, shipped, delivered or cancelled, in the language she ordered in.

**Independent Test**: Place an order with a test number and move it through statuses; each message arrives once.

**Acceptance Scenarios**:
1. **Given** an order placed, **When** the outbox processes it, **Then** one confirmation message is sent (no duplicates on retries).
2. **Given** the admin moves the order to Shipped, **When** saved, **Then** a "your order is on the way" message is sent.
3. **Given** the provider fails, **When** retries are exhausted, **Then** the failure is visible in the dashboard order timeline, and staff can send the message again.
4. **Given** Meta took the message but could not deliver it (a number without WhatsApp), **When** its report arrives, **Then** the timeline says so.
5. **Given** the admin moves the order to Preparing or records a return, **When** saved, **Then** no message is sent.
6. **Given** an order placed with a coupon, **When** the first message is sent, **Then** it names the discount and the amount to pay after it.

---

### User Story 2 - Shopper is told when a size is back (Priority: P2)
On a sold-out variant she taps "أبلغيني عند التوفر / Notify me", and gets one message when stock returns. Signed in, she only taps, and it goes to the number of her account. As a guest she types her number and confirms it with a WhatsApp code; no account is made.

**Independent Test**: As a guest, ask for a sold-out size and confirm the number; restock it: one message arrives with a link to this size, and nobody waits for it any more.

**Acceptance Scenarios**:
1. **Given** 12 subscribers for a variant, **When** stock goes from 0 to 5, **Then** all 12 get one message with the product link, and subscriptions close.
2. **Given** a guest typed a number, **When** she has not entered the right code, **Then** nothing is subscribed and that number never gets an alert.
3. **Given** a number with an account and one without, **When** a guest asks for a code, **Then** both get the same answer.
4. **Given** she already asked for this size, **When** she asks again, **Then** she reads the same confirmation and still gets one message.
5. **Given** she waits for a size, **When** she opens the product again, **Then** she sees that, and can take it back.

---

### User Story 3 - Store is found on Google and shares well (Priority: P1)
Every public page has localised titles and descriptions, canonical and hreflang (ar/en, x-default ar), Open Graph/Twitter images; sitemap with all categories, products and pages in both languages; robots rules; structured data (Organization, WebSite with SearchAction, Product, BreadcrumbList).

**Independent Test**: Every address in the sitemap answers in both languages with its own canonical, its partner in the other language, a picture for sharing and valid structured data.

**Acceptance Scenarios**:
1. **Given** a visible product, category or published page, **When** the sitemap is read, **Then** it is there in both languages; hidden ones are not.
2. **Given** a product link, **When** it is shared in WhatsApp, **Then** the preview shows its picture, name and description in the language of the link.
3. **Given** the bag, account, checkout or search, **When** a search engine reads them, **Then** they ask not to be indexed.

---

### User Story 4 - Store is fast, observable and safe (Priority: P1)
Performance budgets are enforced in CI; errors are tracked with alerts; databases are backed up daily and restore is tested; security headers and dependency scanning are on; production deploy is one pipeline.

**Independent Test**: On an empty Linux machine, set up the shop, release twice while it is used, close and open it, and restore last night's backup: no request fails, a stranger sees nothing while it is closed, and the restored shop has every order up to the last hour.

**Acceptance Scenarios**:
1. **Given** the shop is live but closed, **When** a stranger or a search engine opens any page of the storefront, **Then** nothing of the shop is shown and nothing may be indexed.
2. **Given** the closed shop, **When** someone enters the shared password, **Then** the whole storefront works for them as for a shopper.
3. **Given** the closed shop, **When** it is opened with the switch, **Then** the password is gone, and robots and sitemap invite search engines, without a new release.
4. **Given** a release that does not start, **When** it is deployed, **Then** the old one keeps serving and the failure is reported.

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
- The order moved on while a message was waiting (WhatsApp was down) → an outdated message is not sent; the newest one is.
- A blocked customer's open orders go on (015) → she still gets their messages.
- Stock returns for a product that is hidden or archived → nothing is sent until it can be bought.
- She never agreed to news by WhatsApp (the newsletter of 005) → she still gets the messages about her orders, which belong to the purchase, and alerts only for the sizes she asked for. Asking for one does not sign her up for news.
- Product without images → OG image falls back to brand image.
- Sitemap > 50k URLs → split index.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The system MUST send WhatsApp template messages for order placed, confirmed, shipped, delivered and cancelled, and for no other change, in the order's language, exactly once per event. The one accepted exception: when WhatsApp's answer is lost and no delivery report comes within 10 minutes, the message is sent again, because one she never got is worse than one she gets twice. The first one holds the order number, the amount to pay on delivery and, with a coupon, the discount. Every message links to the order in her account, which asks her to sign in when she is not. Reports about delivery and failure are shown to staff on the order; whether she read it is not recorded.
- **FR-002**: Shoppers MUST be able to subscribe to back-in-stock alerts per variant, only for a proven number: the one of her account, or a guest's after a WhatsApp code under the limits of the sign-in codes (010). An alert MUST be sent once when the variant can be bought again, then closed. A number has at most 20 open alerts. An alert that waited 6 months is deleted unsent, a sent one after 30 days, and deleting an account deletes hers.
- **FR-003**: All public pages MUST have localised metadata, canonical, hreflang, OG images; a sitemap and robots MUST be generated; structured data MUST be valid. The sitemap holds the home page, categories, products, `/new`, `/best-sellers`, `/reviews`, `/contact` and the published pages; the bag, favourites, checkout, account, sign-in and search are not indexed.
- **FR-004**: CI MUST enforce Lighthouse budgets (≥ 90 mobile performance on home/category/product) and bundle size budgets.
- **FR-005**: Analytics on our own server MUST count page views and key events (add to bag, begin checkout, order placed, coupon applied, search) without cookies, without personal data and without sending anything to another company. Search words, order numbers, coupon codes and anything else a shopper typed MUST NOT reach it, also not inside a page address. The shop MUST work the same when it is blocked or down.
- **FR-006**: Errors MUST be tracked in API and both apps with alerts, also when a message or email was given up for good. Reports follow the rules of the log files: no names, phones, addresses, notes, codes or search words.
- **FR-007**: Database backups MUST run daily with 14-day retention and a tested restore procedure. They MUST be encrypted and kept away from the server, so that losing the server does not lose them. Changes since the last daily one MUST be saved every hour, so that at most one hour of orders is lost.
- **FR-008**: Security hardening: security headers (CSP, HSTS, frame-ancestors), dependency and secret scanning, admin IP allowlist option (off until the Owner fills it). The CSP MUST let the bot check of the contact form (014) work, also when she comes to it from another page of the shop.
- **FR-009**: Production runs on one Linux server in Docker containers. Deployment MUST be automated, run the migrations first and replace the API and both apps without downtime; a failed release MUST leave the old one running. Restarting the server itself or updating the database may take the shop offline for a few minutes. Nothing in the setup may depend on one provider.
- **FR-010**: An admin MUST be able to list her own active sessions (device, IP address, sign-in time, last activity, whether it is the current one) and end any single one at once. She MUST never see or end another admin's, and no token or hash may be returned.
- **FR-011**: The live storefront MUST be able to stand closed: a shared password in front of every page, `noindex` for search engines, and a switch that opens it without a new release. The dashboard keeps its own sign-in. What other services call (health checks, WhatsApp delivery reports) MUST work while it is closed.
- **FR-012**: Until the real WhatsApp account exists, the live shop MUST be able to send its codes and messages to one mailbox of the shop instead, so that signing in, ordering and every message can be tried there. The switch MUST refuse to open the shop in this state.

### Key Entities
- **OrderNotification** (order, type, state, provider id, reason of a failure): one per order and type. **BackInStockAlert** (variant, proven phone, locale, state, asked at): it belongs to a number, not to an account.

## Success Criteria *(mandatory)*
- **SC-001**: 99% of order messages sent within 1 minute of the event.
- **SC-002**: All key pages have valid structured data and Lighthouse SEO 100, checked in CI on an open shop. Google's own Rich Results test cannot pass the password, so it runs on the day the shop opens.
- **SC-003**: Restore drill completes in under 1 hour.
- **SC-004**: While a release replaces the running shop, no request fails, and a page that was already open goes on working.
- **SC-005**: 99% of back-in-stock alerts are handed to WhatsApp within 5 minutes after the size can be bought again.

## Assumptions
- Screens without a design image use the exception of constitution principle V, are built from existing parts and are approved from screenshots: "Notify me" on the product page with its dialog, the messages in the order's timeline, and the error pages of both apps. The sessions list follows the image of the profile in `docs/design/002`, with the IP address in the place of the city, which is not known.
- She cannot answer the order messages: nobody reads that number. Every message says so and names the way to reach the shop.
- Before the opening the Owner adds to the privacy page that visits are counted without cookies, that the shop can block an account (015), and which numbers are kept for back-in-stock alerts.
- This feature is finished with the shop live but closed. The real WhatsApp account, Meta's approval of the templates (utility category for order updates) and a first real message belong to the opening, not to this feature; until then messages are tested against a fake Meta, as in 010. SC-001 is measured then.
- The Owner rents the server and owns the domain while this feature is built. Passwords and keys are entered there by the Owner in person, never in a chat or the repository.
- The country and provider of the server are chosen when it is rented. Egypt's data protection law (151/2020) treats storing personal data abroad as a transfer that needs a permit, so the Owner asks a lawyer before that choice; it also concerns backups and the services that stay abroad (WhatsApp, Cloudflare, email).
- Launch requirement from 009: the API's `ForwardedHeaders:TrustedNetworks` MUST name the host's proxies, and it must be checked on the deployed site that two shoppers have different addresses. Otherwise every shopper shares one limit for new bags, newsletter joins and searches.
