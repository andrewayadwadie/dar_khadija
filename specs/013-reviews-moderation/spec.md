# Feature Specification: Ratings, reviews moderation and "آراء عملائنا"

**Feature Branch**: `013-reviews-moderation`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Every product can be rated with stars and a comment. Shoppers see only the stars on products (average and count, also on cards). Comments go to a separate dashboard inbox where the admin sets Approve, Decline or Pending. Approved comments appear in a site section 'آراء عملائنا / What our customers say' with stars and the person's name if logged in, otherwise a system-generated sequential name. See docs/02-product-spec.md §2.9 and §3.6."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Shopper rates a product (Priority: P1)
On the product page she picks 1–5 stars and optionally writes a comment, then submits. She sees "شكراً لتقييمك / Thanks for your rating". The product's average and count update; her comment is not shown on the product page.

**Why this priority**: Ratings are visible everywhere (cards, product page) and feed sort "top rated".

**Independent Test**: Submit 4★ with a comment as a guest; product count +1 and average updated; the comment appears in the dashboard inbox as Pending.

**Acceptance Scenarios**:
1. **Given** a signed-in customer, **When** she submits, **Then** the review uses her name and is marked "Verified purchase" if she has a delivered order with this product.
2. **Given** a guest, **When** she submits, **Then** the review gets a display name like "عميلة ٠٠٤٢ / Customer 0042" from a running sequence.
3. **Given** she already reviewed this product, **When** she submits again, **Then** her previous review is updated (stars immediately; changed comment returns to Pending).
4. **Given** a comment with links or over 1,000 characters, **When** she submits, **Then** links are refused and length is limited with a counter.

---

### User Story 2 - Admin moderates comments (Priority: P1)
In Dashboard → Reviews she sees a list with product (image, name), stars, comment, display name, verified badge, date and status; she filters by status (default Pending), stars and product, and sets Approve / Decline / Pending one by one or in bulk. She can feature an approved review on the home page.

**Acceptance Scenarios**:
1. **Given** a Pending review, **When** she approves, **Then** it appears in "آراء عملائنا" within a minute.
2. **Given** an Approved review, **When** she sets it back to Pending or Declined, **Then** it disappears from the site.
3. **Given** 20 selected reviews, **When** she bulk-approves, **Then** all change and each action is audit-logged.

---

### User Story 3 - Shopper reads "What our customers say" (Priority: P1)
A home section carousel shows featured approved reviews; the `/reviews` page lists all approved reviews (newest first, filter by stars), each with stars, comment, display name, verified badge, date and a link to the product.

**Acceptance Scenarios**:
1. **Given** 50 approved reviews, **When** she opens `/reviews`, **Then** she sees 12 with Load more and an overall average.

---

### User Story 4 - Customer sees her reviews (Priority: P3)
In account → My reviews she sees her reviews with status (Under review / Published / Not published).

### Edge Cases
- Spam bursts → rate limit (guest: 5 reviews/hour per guest id and IP; customer: 20/day).
- Product deleted → its reviews stay in the dashboard; hidden from site.
- A blocked customer → cannot review.
- Average recalculation under concurrent submissions → consistent.
- Ratings with no comment → counted in average; not shown in the inbox by default (filter "with comment" on).

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: Any shopper MUST be able to rate a product 1–5 with an optional comment (max 1,000 chars, no links).
- **FR-002**: Star ratings MUST count in the product's average and count immediately (decision 1 in ROADMAP); declined reviews' stars MUST be removed from the average.
- **FR-003**: Comments MUST NOT appear on product pages; only aggregate stars (and distribution).
- **FR-004**: Every review with a comment MUST enter the dashboard inbox as Pending.
- **FR-005**: Admins MUST set Approved, Declined or Pending (single and bulk) and MAY feature approved reviews.
- **FR-006**: Approved reviews MUST show on `/reviews` and featured ones in the home section, with stars, comment, display name, verified badge, date and product link.
- **FR-007**: Display name MUST be the customer's name (first name + initial) when signed in, else a sequential generated name in the shopper's language.
- **FR-008**: One review per product per customer (or per guest id); resubmission updates it.
- **FR-009**: Review endpoints MUST be rate-limited and comments sanitised.
- **FR-010**: Verified purchase MUST be set when the customer has a delivered order containing the product.

### Key Entities
- **Review** (product, customer or guest id, display name, sequence number, rating, comment, status, verified, featured, moderated by/at, locale).

## Success Criteria *(mandatory)*
- **SC-001**: Approve-to-visible < 60 s.
- **SC-002**: Admin moderates 50 pending reviews in under 5 minutes using bulk actions.
- **SC-003**: Product average always equals the average of non-declined ratings (reconciliation test).

## Assumptions
- No admin public replies in v1 (internal note only).
- No photo reviews in v1.
