# Feature Specification: Site settings and editable content

**Feature Branch**: `003-site-settings-content`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "From the dashboard the admin sets the brand email (receives contact form messages), WhatsApp number, phone numbers, address and map link, social media links (add, remove, reorder), about-us content, return/exchange policy, announcement bar, low-stock threshold, governorates with shipping fees, free-shipping threshold, and the order and visibility of home page sections. The storefront footer, contact page and about page show these values. See docs/02-product-spec.md §2.10 and §3.9."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Owner sets contact details and social links (Priority: P1)
The Owner opens Settings → Contact & social, fills brand email, WhatsApp number, phone numbers (each with a label and "is WhatsApp"), address in Arabic and English with a map link, and adds social links (Facebook, Instagram, TikTok, X, YouTube, Snapchat, Pinterest, Threads, other), dragging them into order. The storefront footer and contact page update within a minute.

**Why this priority**: The storefront footer and contact flows depend on these values.

**Independent Test**: Change the WhatsApp number and reorder two social links; reload the storefront footer and see the new number and order.

**Acceptance Scenarios**:
1. **Given** valid values, **When** she saves, **Then** the storefront shows them within 60 seconds in both languages.
2. **Given** an invalid phone or URL, **When** she saves, **Then** the field shows a specific error and nothing is saved.
3. **Given** a social link is turned off, **When** the storefront renders, **Then** that icon is hidden but the link is kept in the dashboard.

---

### User Story 2 - Owner edits the about page and policies (Priority: P1)
She edits "من نحن / About us" with a rich-text editor (headings, paragraphs, lists, images) in both languages, and the return/exchange and delivery policy texts.

**Acceptance Scenarios**:
1. **Given** she uploads an image and writes text in both languages, **When** she publishes, **Then** `/ar/about` and `/en/about` show the new content with section animations.
2. **Given** the English content is empty, **When** she tries to publish, **Then** she is told both languages are required.

---

### User Story 3 - Owner manages governorates, shipping fees and thresholds (Priority: P1)
She sees all 27 governorates, sets the shipping fee for each, deactivates the ones not served, sets a free-shipping threshold (optional) and the low-stock threshold (default 5).

**Acceptance Scenarios**:
1. **Given** Aswan is deactivated, **When** a customer checks out, **Then** Aswan is not offered.
2. **Given** a free-shipping threshold of 1,500 EGP, **When** a cart subtotal after discounts reaches it, **Then** shipping is free.

---

### User Story 4 - Owner controls the announcement bar and home sections (Priority: P2)
She writes the announcement text in both languages with an optional link and on/off toggle, and reorders/shows/hides home sections (hero, best sellers, category rows, new in, customer reviews, promo band, newsletter), editing each section's title and settings (e.g. hero image, button text and link, number of new-in products).

**Acceptance Scenarios**:
1. **Given** she drags "Customer reviews" above "New in", **When** the home page reloads, **Then** the order changed.
2. **Given** she hides the promo band, **When** the home page reloads, **Then** it is gone.

---

### User Story 5 - Manager views settings (Priority: P3)
Managers can view but not change settings.

### Edge Cases
- Brand email missing → contact form still saves messages to the inbox; overview shows a warning "Brand email is not set".
- Two phone numbers marked WhatsApp → the one marked "primary WhatsApp" is used for the floating WhatsApp button.
- Very long announcement text → truncated with ellipsis on mobile, full on hover/focus.
- Rich-text paste from Word → cleaned to allowed tags only (XSS-safe).

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: Owner MUST be able to set brand email, primary WhatsApp number, address (ar/en), map URL, working hours (ar/en).
- **FR-002**: Owner MUST manage a list of phone numbers (label ar/en, number, is WhatsApp, order).
- **FR-003**: Owner MUST manage social links (platform, URL, active, order via drag and drop).
- **FR-004**: Owner MUST edit About-us content and policy pages (returns & exchange, delivery, privacy, terms) as sanitised rich text in both languages, with images.
- **FR-005**: Owner MUST manage governorates (name ar/en, shipping fee, delivery estimate days min–max, active, order) and the free-shipping threshold.
- **FR-006**: Owner MUST set the low-stock threshold (1–50, default 5).
- **FR-007**: Owner MUST manage the announcement bar (text ar/en, link, active, optional start/end dates).
- **FR-008**: Owner MUST order, show/hide and configure home sections.
- **FR-009**: Owner MUST set store-wide SEO defaults (title, description per language, default share image).
- **FR-010**: The storefront MUST read public settings through one public endpoint and reflect changes within 60 seconds (immediate cache invalidation preferred).
- **FR-011**: All URLs and emails MUST be validated; phones normalised to international format.
- **FR-012**: Every change MUST be audit-logged.

### Key Entities
- **SiteSettings** (single record): brand email, WhatsApp, address, map, hours, thresholds, announcement, SEO defaults, require-2FA flag.
- **PhoneNumber**, **SocialLink**, **ContentPage** (key: about, returns, delivery, privacy, terms; content ar/en; images), **Governorate**, **HomeSection** (type, visible, order, title ar/en, config).

## Success Criteria *(mandatory)*
- **SC-001**: A settings change appears on the storefront in under 60 s (target: under 5 s).
- **SC-002**: The Owner can update all contact info in under 3 minutes without help.
- **SC-003**: No stored XSS possible through rich content (security test).

## Assumptions
- Newsletter sign-up stores emails/phones only (no sending) until a provider is chosen.
- Cash on delivery only, so no payment settings.
