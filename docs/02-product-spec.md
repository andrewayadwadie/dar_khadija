# Dar Khadija — Product Specification

Version 1 · 14 Dec 2026 · Owner: Andrew
Status legend: **[A]** = Andrew's requirement · **[S]** = Claude's suggestion (keep, change or drop)

---

## 1. Overview
Two apps on one backend:

| App | Users | Purpose |
|---|---|---|
| Storefront (Next.js) | Shoppers (guests and registered customers) | Browse, search, filter, favourite, cart, order (COD), track orders, review |
| Dashboard (Next.js + React) | Admin staff | Manage catalogue, ordering, orders, reviews, customers, messages and site settings |
| API (.NET) | Both apps | Single source of truth, REST `/api/v1` |

Languages: Arabic (default, RTL) and English (LTR) **[A]**. Themes: light (default) and dark (from the design system). Responsive on desktop, tablet and mobile **[A]**.

---

## 2. Storefront features

### 2.1 Home page
- **[A]** Each category marked for home has a row in dashboard order with **"عرضي الكل / See all"** linking to its category. It shows up to the category's limit (4–24, default 8). A main category shows its own products first, then products from active sub-categories in dashboard order. Empty rows are hidden.
- **[A]** A **Best sellers (الأكثر مبيعاً)** row uses the separate best-seller order. **See all** opens the paged `/best-sellers` list.
- **[A]** **"آراء عملائنا / What our customers say"** is a manually operated carousel for approved reviews (comment, stars, display name). Feature 013 supplies the reviews. It is hidden while empty.
- **[S]** Category tiles show active main categories with products shoppers can see, in dashboard order, with a picture or hanger icon and the product count. The section starts directly after the hero.
- **[S]** The hero shows the dashboard's title, picture and one primary action. Without a picture it shows the brand mark and pattern. **New in / وصل حديثاً** shows the latest first-time publications. A promo band appears when it has a title.
- **[S]** The newsletter accepts an Egyptian mobile number for WhatsApp news. It stores the first consent time and locale, and repeat joins get the same confirmation.
- **[S]** Announcement bar text editable from the dashboard (e.g. free-shipping threshold).
- **[S]** All eight sections can be shown, hidden, ordered and retitled from the dashboard. On mobile, product rows snap sideways with two cards and a preview of the next one.

### 2.2 Categories and category page
- **[A]** Categories contain products. Category order and product order inside each category are set in the dashboard (drag and drop).
- **[S]** Optional parent/child categories (e.g. Dresses → Evening dresses), max two levels.
- Category page: breadcrumbs, title + result count, quick-filter chips, filter drawer, sort, product grid (2 / 3 / 4 columns by breakpoint), "Load more" or infinite scroll.
- Built in 006: `/c/[slug]` lists the category and its active children in dashboard order, with breadcrumbs, title + count, sub-category chips, sort, the quick chips In stock / On sale / New (combined with AND), the grid and "Load more" (24 a page; a real link to `?page=n+1`). Sold-out products come last under every sort. Sort, chips and page live in the address (`sort`, `inStock`, `onSale`, `new`, `page`). An old slug redirects permanently to the current one; a hidden or unknown category shows a not-found page listing the categories. `/new` (every published product, newest first) and `/best-sellers` share the same listing. The filter drawer and its counts come in 008 (§2.5).

### 2.3 Product card (outside the product page) **[A]**
From the card the shopper can:
- open the product page,
- flip through the product's images via thumbnails/dots on the card (hover on desktop, swipe on mobile),
- add to favourites (heart),
- add to cart (quick add; if the product has variants, open a small size/colour picker sheet),
- see the product's star rating (show only when ≥ 3 ratings, per design system).
- **[S]** Badges: New, Sale −x%, Best seller, Low stock, Sold out (max two on the image).
- **[S]** Colour dots (up to 4).
- Built in 006: one product with a single choice goes straight to the bag; one with sizes or colours opens the picker (a bottom sheet on touch screens, a popover on desktop) that shows only active choices and refuses sold-out ones. The server checks stock as part of the add itself. A sold-out card offers "Notify me" (a link to the product page until that feature exists). The heart and the bag are kept on the server (see §2.6). Low stock is the product's total stock, shown only while above 0 and below the low-stock setting, and that count is the only stock number a shopper ever sees.

### 2.4 Product page **[A]**

Feature 007 delivers the localized, server-rendered page at `/{locale}/p/{slug}`.

- Show the name, description, price with compare-at price and discount, favourite, and a primary Add to bag action. Show the rating average and count from 3 ratings. Checkout adds Buy now in 011, the rating form and storage arrive in 013, and the WhatsApp back-in-stock alert in 016: customers ask with one tap, guests confirm their number with a code.
- Show product and colour × size availability. Unavailable choices stay visible and are marked and announced as unavailable. Show a warning such as "بقي ٣ قطع فقط / Only 3 left" only when the selected variant has between 1 and the configured threshold minus 1 pieces (default threshold 5). Before selection, show the overall In stock or Sold out status. On the product page a sold-out choice can still be chosen, to ask for a WhatsApp message when it is back; "Notify me" then takes the place of adding to the bag (016).
- Cap the quantity stepper at the disclosed low-stock count, or at 10 for normal stock. The page refreshes its display from the availability API. Every add, from the page or from a card, is checked by the server against live stock and the line limit as it is saved (009). A refusal leaves the bag as it was and returns an error code without a stock count. The bag checks stock again whenever it is read, and checkout (011) when the order is placed.
- The gallery displays colour-linked photos, thumbnails, desktop hover zoom, mobile swipe, full-screen pinch/zoom and an optional final video. Colours without linked photos show the full gallery.
- Details include the description, fabric, care, fit and model information. Size & fit includes the size guide, also available in a drawer beside the size picker. Delivery & returns shows the delivery estimate and the Owner's optional summary for the page language. Link to the full policy when it is published. The Owner can save, reopen and clear either summary independently in dashboard Shipping.
- Localized tags appear as read-only chips in 007. Feature 008 links each chip to `/{locale}/search?tag={slug}` and filters results by that exact tag.
- Share uses the device share sheet where supported, with WhatsApp and copy link available as fallback. On mobile, show a sticky Add to bag action when the main one scrolls out of view.
- Show up to 12 similar shopper-visible products from the same category or with at least one shared tag. Exclude the current product and rank by in-stock status, shared tag count, same category, best seller, newest publication date, then ascending product ID. Show a separate recently viewed row from this device.
- Provide per-language SEO, canonical and hreflang URLs, an Open Graph image, and Product and BreadcrumbList JSON-LD. Preserve existing product URLs and redirects that use the reserved words `best-sellers` and `cards`.

### 2.5 Search, sort and filters
- **[A]** Advanced live search with **debounce** ("bounce algorithm"): results update as the shopper types, after ~300 ms pause, minimum 2 characters, previous request cancelled.
- **[S]** Search matches name, tags, hidden keywords, category, colour, material and description in both languages, with **Arabic normalisation** (أ/إ/آ → ا, ة → ه, ى → ي, remove tashkeel and tatweel) and typo tolerance ("هل تقصدين / Did you mean"). Results ranked: exact name > name prefix > every word in the name > tag/keyword > category/colour/material > description, then best seller and newest. Show a suggestions dropdown (up to 6 products, 3 categories and popular searches) and a full results page. Fewer than 2 characters counts as no text; `/search` without text lists every visible product.
- **[S]** Popular searches in the dropdown are a short bilingual list the admin chooses. Text typed by shoppers is never shown to other shoppers.
- **[S]** Synonyms: the admin joins words that mean the same ("abaya", "عباية"), and a search for one finds the other without editing products.
- **[S]** Searches are logged for the dashboard ("what people search for", "searches with no results"): when the results page opens with text, when she opens a suggestion, or when she stops for 2 seconds on an empty dropdown, and once per visit for the same text. The count is of direct matches, so a corrected typo appears under no results. No visitor id, customer or IP address is kept, text that looks like a phone number or an email address is not logged, and logs are deleted after 12 months.
- **[A]** Sort: price high → low, price low → high. **[S]** plus: newest, best selling, top rated, recommended (default = dashboard order; relevance when she searched for text).
- **[A]** Filters: price (range slider), category, type, age, new (the product's "new until" date is today or later in Cairo, the same filter as the 006 chip).
- **[S]** Extra filters: size, colour, availability (in stock only), on sale, rating (4★ and up, from 3 ratings), fabric/material, occasion (everyday, evening, wedding, Ramadan/Eid), season, fit, best sellers. Each option shows its live count.
- Colour and size show only what she can buy now: one variant in stock must have both the chosen colour and the chosen size.
- One filter drawer serves the category, search, new and best-sellers pages. Its choices apply with "عرض {n} نتيجة / Show {n} results"; the quick chips act at once.
- Applied filters show as removable chips; filters and sort live in the URL query so links are shareable.

### 2.6 Favourites and cart **[A]**
- Everyone (guest or logged-in) has favourites and a cart. Guests get them in 009, customer accounts in 010.
- Guests are identified by a `guest_id` cookie (HttpOnly, 30-day sliding), set by the first add or heart. Guest favourites and cart live in **Redis** (TTL 30 days).
- Limits: 30 different lines, 10 pieces in a line and 200 favourites. Reaching one is explained in a message.
- **[S]** (010) On login/registration, guest favourites and cart **merge** into the customer's (quantities added, capped by stock and the limits). Logged-in carts and favourites are kept in SQL Server. After logout she starts with a new, empty guest bag.
- The bag opens as a drawer from the header's bag icon and as a page (`/cart`). An add never opens the drawer by itself.
- The bag always shows current prices and stock. What changed since she added a line is said on that line: the price changed, the quantity was reduced to what is left, it sold out, or it is no longer available. Sold-out and unavailable lines leave the subtotal and can only be removed. A notice stays until she closes the drawer, leaves the bag page or changes the line.
- A reduced quantity is the one place, besides the low-stock count, where a shopper may learn how many are left. A refused add or increase never says.
- The bag shows a subtotal and no grand total until checkout (011). Shipping says "from" the lowest fee of an active governorate, "Free" from the free-shipping threshold, or "Calculated at checkout" when no governorate is active.
- **[S]** Free-shipping progress alert in cart ("أضيفي ٢٠٠ ج.م للشحن المجاني").
- When the browser blocks cookies nothing is saved, and a message explains that the bag and favourites need cookies. Browsing still works.
- The favourites and bag that 006 kept in the browser are copied to the server once, checked against stock, and then removed from the browser.

### 2.7 Customer accounts **[A]**
Registration fields: **full name, phone number (verified by WhatsApp OTP), date of birth, gender (male/female), email (optional).**
- Login with phone + WhatsApp OTP (passwordless). **[S]** No passwords at all, keeping one flow for register and login. Egyptian mobiles only at launch. She stays signed in for 30 days after her last visit, at most 1 year after signing in.
- Registering needs a checkbox, unticked at first, by which she agrees to the terms and the privacy policy (whichever of the two pages are published). The time is stored. It is not consent to marketing messages. Minimum age 13.
- OTP: 6 digits, valid 5 minutes, max 5 attempts, resend after 60 s, max 5 sends per phone and 30 per internet address per hour; stored hashed in Redis. The whole shop has an hourly cap too (300 by default), whose last third is kept for existing customers.
- Signing in or registering merges the guest bag and favourites into the account, which then has them on every device. After logout she has a fresh, empty guest bag.
- Profile page: personal details (editable), **my orders with live status**, order details, favourites, saved addresses **[S]**, my reviews **[S]**, logout.
- Changing the phone needs a code sent to the new number. Her other devices are signed out and the old number gets a WhatsApp alert.
- **[S]** Saved addresses: at most 10, one of them the default, in active governorates only. Fields: label, governorate, city, area, street, building, floor, apartment, landmark, extra phone.
- **[S]** She can delete her account with a new code. It takes effect at once and is final: personal data, addresses, bag and favourites are erased, orders are kept for accounting, and the phone can register again as a new customer. Refused while an order is still open (011).

### 2.8 Checkout and orders **[A]**
- Online ordering, **cash on delivery only**.
- **[S]** Checkout requires login (phone OTP) so every order has a verified phone. It is one page: delivery, her pieces, payment and note, then the total with one button; with a saved address one press orders. Address fields: governorate (select), city/area, street, building, floor/apartment, landmark, extra phone (optional), notes. She can name another recipient (name and phone) for that order only.
- **[S]** Shipping fee per governorate (set in dashboard) and optional free-shipping threshold.
- **[A]** Coupons — fully managed from the dashboard; see §2.12 and `specs/012-coupons/spec.md`.
- On confirm: re-validate prices and stock server-side, reserve stock, create order with number `DK-YYMMDD-XXXX`. The WhatsApp confirmation **[S]** (016) names the order number, the amount to pay and the discount. The Owner sets a maximum order total and how many open orders a customer may have (3 by default).
- Order statuses: `Pending` → `Confirmed` → `Preparing` → `Shipped` (out for delivery) → `Delivered`; plus `Cancelled` and `Returned`. Customer sees a status timeline. Whole lines can be returned, at the door or later; the order is `Returned` once every line is back. **[S]** Customer can cancel while `Pending`. **[S]** WhatsApp messages when the order is received, confirmed, on its way, delivered and cancelled; "preparing" and returns are seen in her account only (016).

### 2.9 Ratings and reviews **[A]**
- Any shopper can rate a product (1–5 stars) and add a comment.
- On the product, shoppers see **only the stars** (average + count). Comments are **not** shown on the product page.
- Every comment goes to the dashboard **Reviews** inbox with status `Pending`. Admin sets `Approved`, `Declined` or `Pending`.
- Approved reviews appear in the site section **"آراء عملائنا / What our customers say"** with comment, stars and display name.
- Display name: the customer's first name and initial if logged in ("سارة م."); otherwise a system name in sequence, e.g. "عميلة ٠٠٤٢ / Customer 0042". One guest keeps one number.
- **[S]** One review per product per customer or guest. She can change it (a changed comment waits again) and delete it. Sending is limited per guest, customer and address. "Verified purchase" shows while she has a delivered order with the product that she did not return.
- The home section shows featured reviews first, then the newest approved ones of 4 or 5 stars; `/reviews` lists all approved comments (013).
- A delivered order links each product she kept to the rating form. A guest's reviews move into her account at sign-in and keep their generated name until she edits them. A deleted account leaves only the stars (013).

### 2.10 About us and contact **[A]**
- **About us (من نحن)** page; **[S]** content (text + images, both languages) editable from the dashboard.
- **Contact us (تواصلي معنا)**: a WhatsApp button (number from settings) or a form with **name, phone, message/complaint**, sent to the **brand email** set in the dashboard. **[S]** Messages are also saved in the dashboard inbox. She also chooses a type (inquiry, complaint, order issue, other) and may add an order number. Spam protection: Cloudflare Turnstile, a hidden field and limits per hour. When the check cannot run, the message is accepted and marked "not checked", with a stricter limit (014).
- Footer and contact page show social links, address, phone numbers and WhatsApp from settings.

### 2.12 Coupons **[A]** (added 15 Dec 2026)
- Dashboard: create, edit, duplicate, activate/deactivate, delete (archive when used), a batch of up to 1,000 single-use codes as one coupon, per-coupon report and CSV export.
- Settings per coupon: code, internal name, public title/description ar/en, type (percentage / fixed amount / free shipping), value, max discount (percentage), min order subtotal, min items, start/end date-time, total usage limit, per-customer limit, first order only, exclude sale items, scope (all / categories / products) + excluded products, eligibility (all / specific customers), active.
- Storefront: apply one code in the bag or at checkout; a specific reason when it cannot apply. A code that stops fitting stays in the bag without a discount, says why, and comes back by itself. The server judges it again when the order is placed; cancelled orders give the use back.
- Money: a percentage is rounded up to a whole pound (cash on delivery). The free-shipping threshold looks at the bag before the discount, so a coupon never makes an order dearer. A returned line takes off what she paid for it.

### 2.11 Animation and motion **[A]**
Every section animates in, there are transitions between sections, and text, titles and buttons react to scroll and mouse hover. Full motion spec in `03-design-system.md` §8.

---

## 3. Dashboard features

### 3.1 Auth **[A]**
- Separate admin login (email + password, **[S]** optional 2FA by authenticator app). JWT access token (15 min) + refresh token (HttpOnly cookie, rotated).
- **[S]** Roles: `Owner` (everything incl. admins and settings), `Manager` (catalogue, orders, coupons, reviews, customers, reports, messages), `OrdersStaff` (orders and messages; catalogue view only; finds a customer by name or phone and sees her contact details, orders and messages). Audit log of admin actions.

### 3.2 Home / overview **[S]**
For today, 7 days, 30 days, this month or chosen days, compared with the period before (until the same time of day when the period ends today): orders placed, delivered and expected revenue (the last without a comparison), average order, new customers, a chart, top products, searches and coupons. Always as of now: orders by status, late orders, low-stock variants, pending reviews, new messages. OrdersStaff see only the figures about orders. The search box in the top bar finds orders, customers and products on one page (015).

**Revenue** is what customers paid for the lines they kept, after discounts and without delivery fees. Delivered revenue counts on the day of delivery, expected revenue (confirmed, not delivered yet) on the day of the order.

### 3.3 Categories
CRUD (name ar/en, slug, image, parent, active, products shown on home row), **drag-and-drop order** **[A]**.

### 3.4 Products
- CRUD with: name ar/en, slug, description ar/en, category, type, age group, tags/keywords ar/en, price, compare-at price **[S]**, images (ordered, optional colour link) **[A]**, colours (name ar/en + hex), sizes, **variant stock matrix colour × size with quantity and SKU**, **Best seller checkbox** **[A]**, active/draft, "New" badge until date **[S]**, material, care, occasion, season, model info, video URL, SEO fields **[S]**.
- Product order inside its category: drag and drop **[A]**. Best-sellers order: its own drag-and-drop list **[A]**.
- **[S]** Duplicate product, bulk activate/deactivate, low-stock list, stock adjustment history.

### 3.5 Orders **[A]**
All orders with status filters, search by number/phone/name, order details, change status (with note, logged in a timeline), print invoice/packing slip **[S]**, export CSV **[S]**. Staff can correct the delivery details until the order is shipped, never its items. An order that waits more than 24 hours for confirmation is marked as late; the system never cancels one by itself.

### 3.6 Reviews **[A]**
Inbox of comments with product, stars, name, date; actions Approve / Decline / Pending, one by one or many at once; filter by status, stars and product. A decision counts only for the text the admin saw. The menu shows how many are pending. **[S]** Pin/feature on home, internal note.

### 3.7 Customers **[S]**
List with search, filters and sorting; a customer's page with her details, addresses, orders, reviews, messages and coupons; block and unblock with a reason that she is never told. A block ends her sessions at once and leaves her orders as they are. The Owner can export the list with emails, without birth dates and addresses (015).

### 3.8 Contact messages **[S]**
Inbox from the contact form with status New / In progress / Replied / Closed / Spam, type, search, internal note and the number of new messages in the menu. "Reply on WhatsApp" takes a new message, so everyone sees who answers it. The brand email gets the full message, tried again for a day if sending fails. Spam is deleted after 30 days, a replied or closed message 12 months after its last change, and an account's messages with the account (014).

### 3.9 Settings **[A]**
Social media links (Facebook, Instagram, TikTok, X, YouTube, Snapchat, Pinterest — add/remove/reorder), address (ar/en) and map link, phone numbers, WhatsApp number, **brand email** (receives contact form), about-us content. **[S]** announcement bar text, low-stock threshold, shipping fees per governorate, free-shipping threshold, home sections order, size guides, return policy text, SEO defaults, admins and roles.

### 3.10 Search **[S]**
Top searches and searches with no results for a date range, the popular searches shown in the shop (at most 5, ordered, both languages) and synonym groups. Everyone who sees the catalogue can read it; Managers and the Owner can change it.

### 3.11 Reports **[S]**
For the Owner and Managers, at most 366 days, each with a CSV: sales by day, week (from Saturday) or month with the delivery fees in a column of their own, by category, product, governorate and coupon; cancellations and returns with their reasons. No profit yet: each order line keeps the cost price of its time, shown nowhere (015).

---

## 4. Non-functional requirements
- Performance: Lighthouse ≥ 90 on mobile for home, category and product pages; images via `next/image` with AVIF/WebP and blur placeholders; product lists cached in Redis and invalidated on change.
- SEO: server-rendered pages, `hreflang` ar/en, sitemap, robots, JSON-LD (Product, BreadcrumbList, Organization).
- Accessibility: WCAG 2.2 AA, focus rings from tokens, keyboard-navigable drawers and galleries, reduced motion.
- Security: OWASP basics, rate limiting, CORS locked to the two front-end origins, HTTPS only, secrets in environment/secret store.
- Observability: structured logging (Serilog), health checks, error tracking.
- Testing: unit tests for domain/application, integration tests for API with Testcontainers (SQL Server + Redis), Playwright E2E for checkout in Arabic.

---

## 5. Suggested build phases
1. Foundation: solution structure, auth (admin), settings, categories, products (CRUD + variants + images), design tokens and layout shell.
2. Storefront browse: home, category, product page, search, filters, sort, animations.
3. Guest favourites and cart (Redis), customer OTP auth, merge.
4. Checkout (COD), orders, order tracking, dashboard orders.
5. Reviews and moderation, "What our customers say".
6. About, contact form + email, social/contact settings in footer.
7. Polish: SEO, performance, analytics (own server, no cookies), WhatsApp notifications, promo codes.

---

## 6. Decisions (closed 15 Dec 2026)
1. A new star rating counts in the product average immediately; the comment waits for admin approval. **Confirmed.**
2. Guests can leave ratings and comments (rate-limited). **Confirmed.**
3. Login with phone OTP is required before checkout. **Confirmed.**
4. Type (النوع) = product type lookup (dress, abaya, bag, shoes, accessory…); Age (السن) = age group lookup (Women, Teens, Girls, Kids).
5. WhatsApp OTP and notifications: Meta WhatsApp Cloud API behind `IOtpSender` / `INotificationSender`.
6. Image storage: Cloudflare R2 behind `IFileStorage`.
7. Dashboard: Next.js (App Router), same as the storefront.
8. Hosting: one rented Linux server with Docker, for everything, with SQL Server 2025 Express (decided 27 Dec 2026, 016). Country and provider are chosen when it is rented.
9. Coupons: one per order; a cancelled order restores the coupon use, a returned order does not. **Confirmed.**
