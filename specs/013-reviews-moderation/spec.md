# Feature Specification: Ratings, reviews moderation and "آراء عملائنا"

**Feature Branch**: `013-reviews-moderation`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Every product can be rated with stars and a comment. Shoppers see only the stars on products (average and count, also on cards). Comments go to a separate dashboard inbox where the admin sets Approve, Decline or Pending. Approved comments appear in a site section 'آراء عملائنا / What our customers say' with stars and the person's name if logged in, otherwise a system-generated sequential name. See docs/02-product-spec.md §2.9 and §3.6."

## Clarifications

### Session 2026-12-25
- Q: When a customer deletes her account, what happens to the ratings and comments she left? → A: Only the stars stay, tied to nobody, so averages do not jump. Her name and comments are erased and leave the site at once.
- Q: What does the home section "آراء عملائنا" show when few or no reviews are featured? → A: Featured reviews first, then the newest approved reviews of 4 or 5 stars until the section's item count is reached.
- Q: What happens to the reviews a guest left when she signs in or registers? → A: They move into her account, like her bag and favourites. Each keeps its generated name until she edits it. When both rated the same product, the newer review stays.
- Q: Does a delivered order invite her to rate what she bought? → A: Yes. Each product she kept gets a link "قيّمي المنتج" to the rating form on its product page; if she rated it already, the order shows her stars and lets her change them.
- Q: Can a shopper take back a review she sent? → A: Yes. She can delete it in the rating form, and a customer also in My reviews. It leaves the site and the average at once and is gone from the dashboard.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Shopper rates a product (Priority: P1)
In the block "قيّمي المنتج / Rate this product" on the product page she picks 1–5 stars and optionally writes a comment, then submits. The block says beforehand under which name a comment may be published. She sees "شكراً لتقييمكِ / Thanks for your rating". The product's average and count update; her comment is not shown on the product page.

**Why this priority**: Ratings are visible everywhere (cards, product page) and feed sort "top rated".

**Independent Test**: Submit 4★ with a comment as a guest; the product's stored count is +1 and its average is updated; the comment appears in the dashboard inbox as Pending. (The site shows stars from 3 ratings on, as 006 decided.)

**Acceptance Scenarios**:
1. **Given** a signed-in customer, **When** she submits, **Then** the review uses her name ("سارة م.") and is marked "Verified purchase" if she has a delivered order with this product that she did not return.
2. **Given** a guest, **When** she submits, **Then** the review gets a display name like "عميلة ٠٠٤٢ / Customer 0042" from a running sequence, and her next reviews carry the same number.
3. **Given** she already reviewed this product, **When** she opens the block, **Then** it shows her stars and comment; **When** she submits again, **Then** her previous review is updated (stars immediately; a changed comment returns to Pending and leaves the site until it is approved).
4. **Given** a comment with links or over 1,000 characters, **When** she submits, **Then** links are refused and length is limited with a counter; what she typed stays in the form.
5. **Given** a delivered order, **When** the customer opens it in her account, **Then** each product she did not return has a link "قيّمي المنتج / Rate this product" that opens the rating block on its product page, or her stars with a link to change them.
6. **Given** a review of hers, **When** she deletes it and confirms, **Then** it leaves the site, the average and the dashboard, and she may rate the product again.

---

### User Story 2 - Admin moderates comments (Priority: P1)
In Dashboard → Reviews she sees a list with product (image, name), stars, comment, display name, verified badge, date and status; she filters by status (default Pending), stars and product, and sets Approve / Decline / Pending one by one or in bulk. She can feature an approved review on the home page and keep an internal note on a review.

**Why this priority**: No comment reaches the site without it.

**Independent Test**: With three Pending comments, approve one, decline one, leave one; only the first is on `/reviews`, and the declined one's stars are out of its product's average.

**Acceptance Scenarios**:
1. **Given** a Pending review, **When** she approves, **Then** it appears in "آراء عملائنا" within a minute.
2. **Given** an Approved review, **When** she sets it back to Pending or Declined, **Then** it disappears from the site within a minute and is no longer featured.
3. **Given** 20 selected reviews, **When** she bulk-approves, **Then** all change and each action is audit-logged.
4. **Given** the shopper changed her comment after the list was loaded, **When** the admin approves it, **Then** nothing is published; the admin sees that the text changed and reads the new one first. In a bulk action the others still change, and the answer names how many were left out.
5. **Given** a rating without a comment, **When** the admin turns off the filter "with comment", **Then** she sees it and can decline it, which takes its stars out of the average.

---

### User Story 3 - Shopper reads "What our customers say" (Priority: P1)
A home section carousel shows featured approved reviews first and fills the places left with the newest approved reviews of 4 or 5 stars; the `/reviews` page lists all approved reviews (newest first, filter by stars), each with stars, comment, display name, verified badge, date and a link to the product.

**Why this priority**: It is the purpose of moderation: trust for shoppers who do not know the shop.

**Independent Test**: With approved reviews in the database, open the home page and `/ar/reviews` without an account.

**Acceptance Scenarios**:
1. **Given** 50 approved reviews, **When** she opens `/reviews`, **Then** she sees 12 with Load more and an overall average.
2. **Given** an item count of 6, 2 featured reviews and 10 other approved ones of 4 or 5 stars, **When** she opens the home page, **Then** the 2 featured ones come first and the 4 newest of the others follow.
3. **Given** only approved reviews of 1 to 3 stars and none featured, **When** she opens the home page, **Then** the section is hidden, and `/reviews` still lists them.
4. **Given** no approved review at all, **When** she opens `/reviews`, **Then** she sees an empty state that leads to the shop.

---

### User Story 4 - Customer sees her reviews (Priority: P3)
In account → My reviews she sees her reviews with status (Under review / Published / Not published), and can change or delete each one.

**Independent Test**: A customer with one review of each status opens the tab and sees the three states; a rating without a comment shows only its stars.

**Acceptance Scenarios**:
1. **Given** a declined review, **When** she opens My reviews, **Then** she sees "Not published", without a reason and without the internal note.
2. **Given** a review whose product shoppers no longer see, **When** she opens My reviews, **Then** the review is there without a link, and she can still delete it.

### Edge Cases
- Spam bursts → rate limit (guest: 5 an hour; customer: 20 a day; one internet address: 30 an hour, because mobile networks share addresses, as in 010). A refused try says when she can try again and keeps what she typed.
- Product deleted, archived or hidden → its reviews stay in the dashboard; hidden from site, also from the overall average.
- A blocked customer → cannot review (she cannot sign in); her earlier reviews stay and are moderated like any other.
- A guest with reviews signs in or registers → they become hers in the same step and keep their status and generated name. Two reviews of one product → the one changed last stays and the other is removed with its stars, so the product counts her once.
- A customer deletes her account → her comments and names are erased in the same step and leave the site within a minute; her stars still count, without a link to her. If she registers again, she is new and may rate the same products again.
- Average recalculation under concurrent submissions → consistent. Two submissions of the same shopper for one product at once → one review.
- Ratings with no comment → counted in average; not shown in the inbox by default (filter "with comment" on).
- She changes only the stars → the status stays. She sends a new comment after a declined one → Pending again, and her stars count again. She removes the comment → the rating counts like one without a comment.
- A comment of spaces only → no comment. HTML in a comment is shown as plain text. Line breaks are kept.
- She returns the product after her review → the verified badge goes; an order delivered after her review → the badge comes. The site may show the old state for about ten minutes.
- A shopper rates a product while an admin edits it in the dashboard → the admin's save is not refused because of the rating.
- A guest whose cookie is gone (after 30 days or cleared) → a new guest with a new number; her old reviews stay as they are.
- The comment is in one language → it is shown as written on both languages of the site, in its own direction.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: Any shopper MUST be able to rate a product that shoppers can see 1–5 with an optional comment (max 1,000 chars, no links: web addresses and email addresses).
- **FR-002**: Star ratings MUST count in the product's average and count immediately (decision 1 in ROADMAP); declined reviews' stars MUST be removed from the average, and count again when the review is no longer declined. The site shows a change within a minute.
- **FR-003**: Comments MUST NOT appear on product pages; only aggregate stars. The rating block adds the distribution (how many gave 5, 4, 3, 2, 1), from 3 ratings on like the average.
- **FR-004**: Every review with a comment MUST enter the dashboard inbox as Pending.
- **FR-005**: Admins with the reviews permission (Owner, Manager) MUST set Approved, Declined or Pending (single and bulk, at most 100 at once) and MAY feature approved reviews that have a comment. Leaving Approved ends featuring. A decision applies only to the text the admin saw; if it changed since, the decision is refused.
- **FR-006**: Approved reviews with a comment MUST show on `/reviews`, whatever their stars. The home section MUST show the featured ones first (newest featured first), then the newest approved ones of 4 or 5 stars, up to the section's item count (003: 3–12); with none it is hidden. Both show stars, comment, display name, verified badge, date and product link.
- **FR-007**: Display name MUST be the customer's name (first name + initial) when signed in, else a sequential generated name in the language of the page. One guest keeps one number. The name is the one she had when she sent the review.
- **FR-008**: One review per product per customer (or per guest id); resubmission updates it.
- **FR-009**: Review endpoints MUST be rate-limited and comments sanitised. A comment, a name and an internet address are never written to the logs, a cache key or the audit log, and the address is not stored with the review.
- **FR-010**: Verified purchase MUST be shown when the customer has a delivered order with the product on a line she did not return. It is worked out from her orders and never stored; the site follows a delivery or a return within about ten minutes.
- **FR-011**: Deleting an account MUST erase the comment, display name and internal note of each of her reviews and its link to her, and keep only product, stars and dates. A declined review stays out of the average.
- **FR-012**: Signing in or registering MUST move the guest's reviews into the account together with her bag and favourites (010). A moved review shows her own name only after she edits it.
- **FR-013**: A delivered order in the account MUST offer the rating block for each product with a line she did not return, once per product, and only while shoppers can see the product.
- **FR-014**: A shopper MUST be able to delete her own review (guest: in the rating block; customer: also in My reviews). The row is removed, not hidden.
- **FR-015**: The overall average on `/reviews` MUST be the average of every rating that counts, with or without a comment, over the products shoppers can see, shown with its count and from 3 ratings on. It does not change with the star filter.
- **FR-016**: My reviews MUST list the customer's own reviews with their status, newest first, and never the internal note or who moderated.
- **FR-017**: The dashboard MUST show how many reviews are Pending, next to the menu entry and on the status tabs.

### Key Entities
- **Review** (product, customer or guest id or neither after an account was deleted, display name or guest number, rating, comment, status, featured and since when, internal note, moderated by/at, when she last sent it). Verified is worked out from the orders, not stored.
- **Product rating** (average, count, and the count of each star value): always worked out from the product's reviews that are not declined.

## Success Criteria *(mandatory)*
- **SC-001**: Approve-to-visible < 60 s.
- **SC-002**: Admin moderates 50 pending reviews in under 5 minutes using bulk actions.
- **SC-003**: Product average always equals the average of non-declined ratings (reconciliation test), also after a merge, a deletion by the shopper and a deleted account.
- **SC-004**: With 10,000 reviews of one shop and 500 of one product, sending a rating is answered in under 300 ms (p95) and `/reviews` data in under 200 ms.

## Assumptions
- No admin public replies in v1 (internal note only).
- No photo reviews in v1.
- Admins never edit a shopper's text and never delete a review; Declined is enough.
- A customer cannot choose to hide her name; the block tells her the name before she sends (first name + initial only).
- There is no design image for these screens. They use the exception of constitution principle V: existing design-system parts, new parts in docs/03 and the gallery first, and Andrew approves the screens from screenshots: the rating block on the product page, the home section "آراء عملائنا", `/reviews`, My reviews, the rating card on a delivered order, and in the dashboard the reviews inbox with its drawer and the count next to the menu entry.
- She gets no message when her review is approved or declined; messages to customers come in 016.
- The overview figure "pending reviews" and a customer's reviews on her dashboard page come in 015.
