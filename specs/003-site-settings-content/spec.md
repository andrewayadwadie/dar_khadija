# Feature Specification: Site settings and editable content

**Feature Branch**: `003-site-settings-content`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "From the dashboard the admin sets the brand email (receives contact form messages), WhatsApp number, phone numbers, address and map link, social media links (add, remove, reorder), about-us content, return/exchange policy, announcement bar, low-stock threshold, governorates with shipping fees, free-shipping threshold, and the order and visibility of home page sections. The storefront footer, contact page and about page show these values. See docs/02-product-spec.md §2.10 and §3.9."

## Clarifications

### Session 2026-12-16
- Q: Which storefront parts should this feature build, given that the footer and home page are also listed in feature 005? → A: 003 builds the footer, floating WhatsApp button, about page and policy pages. Home sections and the announcement bar are managed in the dashboard and tested through the API; 005 shows them on the storefront.
- Q: When the Owner edits the about page or a policy page, can she save unfinished work without shoppers seeing it? → A: Yes. Each page has one draft and one published version. "Save draft" accepts incomplete text; "Publish" needs both languages and replaces what shoppers see. No version history.
- Q: What should happen with a governorate's delivery before the Owner has set its shipping fee? → A: All 27 start inactive with no fee. A governorate can only be activated once its fee and delivery days are set; a fee of 0 is valid and means free delivery. Several can be filled in at once.
- Q: Where does the Owner choose the number that the floating WhatsApp button opens? → A: Only in the phone list. She marks numbers as WhatsApp and picks one of them as primary; with no primary, the button is hidden. There is no separate WhatsApp field.
- Q: The approved design has one save button for the whole contact tab, while this spec gave each phone and social link its own save. Which one holds? → A: The design. The tab is saved as a whole or not at all, and it shows who saved last and when.
- Q: What should shoppers see for a policy or about page that the Owner hasn't published yet? → A: The footer link is hidden and the page address shows "not found". The dashboard lists the pages that are still unpublished.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Owner sets contact details and social links (Priority: P1)
The Owner opens Settings → Contact & social, fills brand email, phone numbers (each with a label and "is WhatsApp", one of them marked primary WhatsApp), address in Arabic and English with a map link, and adds social links (Facebook, Instagram, TikTok, X, YouTube, Snapchat, Pinterest, Threads, other), dragging them into order. The storefront footer updates within a minute (the contact page, built in 014, reads the same values).

**Why this priority**: The storefront footer and contact flows depend on these values.

**Independent Test**: Change the primary WhatsApp number and reorder two social links; reload the storefront footer and see the new number and order.

**Acceptance Scenarios**:
1. **Given** valid values, **When** she saves, **Then** the storefront shows them within 60 seconds in both languages.
2. **Given** an invalid phone or URL, **When** she saves that form, **Then** the field shows a specific error and nothing in that form is saved. Contact details, phone numbers and social links are one form with one save, as in the approved design.
3. **Given** a social link is turned off, **When** the storefront renders, **Then** that icon is hidden but the link is kept in the dashboard.

---

### User Story 2 - Owner edits the about page and policies (Priority: P1)
She edits "من نحن / About us" with a rich-text editor (headings, paragraphs, lists, images) in both languages, and the return/exchange and delivery policy texts.

**Acceptance Scenarios**:
1. **Given** she uploads an image and writes text in both languages, **When** she publishes, **Then** `/ar/about` and `/en/about` show the new content with section animations.
2. **Given** the English content is empty, **When** she tries to publish, **Then** she is told both languages are required.
3. **Given** a published page, **When** she saves a draft with only the Arabic text changed, **Then** the draft is kept and shoppers still see the published version.
4. **Given** the privacy page was never published, **When** a shopper opens the storefront, **Then** the footer has no privacy link and the page address returns "not found"; after she publishes it, both work within 60 seconds.

---

### User Story 3 - Owner manages governorates, shipping fees and thresholds (Priority: P1)
She sees all 27 governorates, sets the shipping fee for each, deactivates the ones not served, sets a free-shipping threshold (optional) and the low-stock threshold (default 5).

**Acceptance Scenarios**:
1. **Given** Aswan is deactivated, **When** a customer checks out, **Then** Aswan is not offered.
2. **Given** a free-shipping threshold of 1,500 EGP, **When** a cart subtotal before discounts reaches it (012), **Then** shipping is free.
3. **Given** a governorate with no fee or no delivery days, **When** she tries to activate it, **Then** she is told what is missing and it stays inactive.
4. **Given** several governorates are selected, **When** she sets one fee and delivery estimate for them, **Then** all of them are updated in one save.

---

### User Story 4 - Owner controls the announcement bar and home sections (Priority: P2)
She writes the announcement text in both languages with an optional link and on/off toggle, and reorders/shows/hides home sections (hero, best sellers, category rows, new in, customer reviews, promo band, newsletter), editing each section's title and settings (e.g. hero image, button text and link, number of new-in products).

**Acceptance Scenarios**:
1. **Given** she drags "Customer reviews" above "New in", **When** the home sections are read through the API, **Then** they come back in the new order.
2. **Given** she hides the promo band, **When** the home sections are read through the public API, **Then** it is not in the list, and the dashboard still shows it as hidden.

---

### User Story 5 - Manager views settings (Priority: P3)
Managers can view but not change settings.

### Edge Cases
- Brand email missing → contact form still saves messages to the inbox; overview shows a warning "Brand email is not set".
- Two phone numbers marked WhatsApp → the one marked "primary WhatsApp" is used for the floating WhatsApp button.
- No primary WhatsApp number (none chosen, or it was deleted or unmarked) → the floating button is hidden and the dashboard settings show a warning.
- Very long announcement text → truncated with ellipsis on mobile, full on hover/focus (display built in 005).
- Rich-text paste from Word → cleaned to allowed tags only (XSS-safe).

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: Owner MUST be able to set brand email, address (ar/en), map URL, working hours (ar/en).
- **FR-002**: Owner MUST manage a list of phone numbers (label ar/en, number, is WhatsApp, primary WhatsApp, order). At most one number is primary, and only a WhatsApp number can be; choosing another moves the mark. The floating WhatsApp button uses the primary number.
- **FR-003**: Owner MUST manage social links (platform, URL, active, order via drag and drop).
- **FR-004**: Owner MUST edit About-us content and policy pages (returns & exchange, delivery, privacy, terms) as sanitised rich text in both languages, with images. Each page MUST keep one draft and one published version: saving a draft accepts incomplete content and never changes the storefront; publishing requires title and body in both languages and replaces the published version. A page that was never published MUST have no footer link and return "not found"; the dashboard MUST list unpublished pages.
- **FR-005**: Owner MUST manage governorates (name ar/en, shipping fee, delivery estimate days min–max, active, order) and the free-shipping threshold. All 27 MUST start inactive with no fee; activation requires a fee (0 or more) and delivery days. She MUST be able to set the fee and delivery days of several governorates in one save.
- **FR-006**: Owner MUST set the low-stock threshold (1–50, default 5).
- **FR-007**: Owner MUST manage the announcement bar (text ar/en, link, active, optional start/end dates).
- **FR-008**: Owner MUST order, show/hide and configure home sections.
- **FR-009**: Owner MUST set store-wide SEO defaults (title, description per language, default share image).
- **FR-010**: The storefront MUST read public settings through one public endpoint and reflect changes within 60 seconds (immediate cache invalidation preferred).
- **FR-011**: All URLs and emails MUST be validated; phones normalised to international format.
- **FR-012**: Every change MUST be audit-logged.
- **FR-013**: This feature MUST build the storefront footer, floating WhatsApp button, about page and policy pages. Showing the announcement bar and home sections on the storefront is out of scope (005); the contact page is out of scope (014). Here their data MUST be available and tested through the public API.

### Key Entities
- **SiteSettings** (single record): brand email, address, map, hours, thresholds, announcement, SEO defaults. (The require-2FA flag is in SecuritySettings, built in 002.)
- **PhoneNumber**, **SocialLink**, **ContentPage** (key: about, returns, delivery, privacy, terms; draft and published content ar/en; images; published date), **Governorate**, **HomeSection** (type, visible, order, title ar/en, config).

## Success Criteria *(mandatory)*
- **SC-001**: A settings change appears on the storefront in under 60 s (target: under 5 s).
- **SC-002**: The Owner can update all contact info in under 3 minutes without help.
- **SC-003**: No stored XSS possible through rich content (security test).

## Assumptions
- Newsletter sign-up stores emails/phones only (no sending) until a provider is chosen.
- Cash on delivery only, so no payment settings.
