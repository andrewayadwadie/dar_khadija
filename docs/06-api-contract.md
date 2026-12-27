# Dar Khadija — API Contract (REST, `/api/v1`)

> Updated 23 Dec 2026 for customer accounts (010). Detailed request/response shapes per feature are in `specs/NNN-*/plan.md` → Contracts.

- JSON, camelCase. Localised fields are returned for the request locale (`Accept-Language: ar|en` or `?lang=`); admin endpoints return both `nameAr` and `nameEn`.
- Errors: RFC 7807 ProblemDetails + `code` (e.g. `OTP_INVALID`, `OUT_OF_STOCK`, `PRICE_CHANGED`).
- Paging: `?page=1&pageSize=24` → `{ items, page, pageSize, total }`. Exception (003): governorates, content pages, phones, social links and home sections are short, bounded lists and are returned whole.
- Auth: admins send `Authorization: Bearer <access>` and refresh with an HttpOnly cookie. Customers (010) have both tokens in HttpOnly cookies and send no header. Guests are identified by the `guest_id` cookie.
- OpenAPI at `/openapi/v1.json`; TypeScript client generated into `frontend/packages/api-client`.

## Public storefront

### Settings and content
| Method | Path | Notes |
|---|---|---|
| GET | /settings/public | contact info, social links, primary WhatsApp number, published page keys, announcement (only while on and inside its dates), free-shipping threshold, low-stock threshold, SEO defaults; never the brand email |
| GET | /home | dashboard-ordered visible sections with localised banners, category tiles, category rows using each category's limit, best sellers and new arrivals. Empty lists are omitted. `CustomerReviews` has `reviews` (013): featured first, then the newest approved ones of 4 or 5 stars |
| GET | /home-sections | visible home sections in order, without catalogue data |
| GET | /pages/{key} | published about or policy page (about, returns, delivery, privacy, terms); 404 if never published |
| GET | /governorates?lang= | (003) active governorates in display order: `{ id, name, shippingFee, deliveryDaysMin, deliveryDaysMax }`. Addresses (010) and checkout (011) choose from them |
| POST | /newsletter | `{ phone, locale }` → 204 for first and repeated joins. Egyptian mobiles only (400 `PHONE_INVALID`). At most five parsed requests per address per minute (429 `RATE_LIMITED` with `Retry-After`). Request bodies over 4 KiB receive 413. |
| POST | /contact | (014) `{ sendKey, name, phone, type, orderNumber?, message, token?, subject? }` → 204: saved, and emailed to the brand email in the background. The same `sendKey` is saved once. `token` is Turnstile's; without one the message is "not checked" and has a stricter limit. `subject` is the hidden field: filled in, the answer is 204 and nothing is saved. 400 `CAPTCHA_FAILED`, `PHONE_INVALID`; 429 `RATE_LIMITED` |

### Catalogue
| Method | Path | Notes |
|---|---|---|
| GET | /categories | shopper-visible tree, with ordered children and product totals |
| GET | /categories/{slug} | `?lang` → `{ category, redirectTo }`: names, description, breadcrumbs, active children with product totals, SEO; for an old slug only `redirectTo` (the current slug of the same category); 404 `CATEGORY_NOT_FOUND` when hidden or unknown, 400 for a malformed slug |
| GET | /products | `listPublicProducts` (006): `category` (slug; lists it and its active children) **or** `collection=(new\|best-sellers)` (both → 400; neither → every visible product, from 008), `sort=(recommended\|newest\|price_asc\|price_desc\|best_selling\|top_rated)`, `inStock`, `onSale`, `isNew`, `page`, `pageSize` (1–48, default 24), `lang` → `ProductListing`: a page of `ProductCardView` plus `didYouMean?` and `tagName?`. Sold-out last under every sort; `top_rated` counts only products with 3+ ratings; `best_selling` puts best sellers first. Unknown sort or collection → 400; unknown category → 404 `CATEGORY_NOT_FOUND`. From 008 also `q`, `tag` (exact slug; unknown or inactive → empty list) and the filters below |
| GET | /products/{id}/variants/availability | `getVariantAvailability` (006): `?lang` → active colours, sizes and variants with `inStock` and optional `lowStockCount` for positive stock below the threshold. Returns 404 for a product shoppers cannot see. In 007 the page and quick-add picker use this cached display read; adding to the bag checks live stock itself |
| GET | /products/best-sellers | shopper-visible cards ordered by BestSellerOrder, paged (24 by default, at most 48) |
| GET | /products/by-slug/{slug} | `getPublicProduct` (007): `?lang` → localized product detail or `{ redirectTo }` for an old slug pointing to a visible product. Returns 400 for a malformed slug and 404 `PRODUCT_NOT_FOUND` for a hidden or unknown product |
| GET | /products/{slug}/similar | `listSimilarProducts` (007): `?take=12&lang=...` → up to 12 `ProductCardView` entries. Excludes the current product. Requires the same category or at least one shared tag. Orders by stock status, shared tag count, same category, best seller, newest publication date, then ascending product ID. `take` is at least 1, and more than 12 gives 12. The slug must be the current slug of a visible product, else 404 `PRODUCT_NOT_FOUND`. Cached 30 minutes under `product:{id}`, `catalog` and `settings` |
| GET | /products/cards | `listProductCards` (007): `?ids=1,2,3&lang=...` → `ProductCardView[]` in requested order, omitting unknown or hidden products. Requires 1–12 positive whole-number IDs, comma-separated, and returns 400 `VALIDATION_FAILED` otherwise. Repeated IDs appear once. Not cached, since every device asks for a different list |
| GET | /search/facets | (008) the scope and filters of `/products` without sort and page → `{ total, categories[{slug,name,count,parent?}] (in menu order; `parent` is the slug of a sub-category's main one), types, ages, materials, occasions, seasons, fits, colors[{slug,name,hex,count}], sizes[{code,count}], price{min,max}?, inStock, onSale, isNew, bestSeller, rating4plus }`. A group's counts use every filter except its own; options with no products are left out unless chosen |
| GET | /search/suggest?q= | (008) → `{ products[6]{ id, slug, name, image, price, compareAtPrice }, categories[3]{ slug, name }, popular[], didYouMean? }`. Without text (fewer than 2 characters): popular and the first 3 main categories. `popular` is the admin's list, never logged text |
| POST | /search/log | (008) `{ q }` → 204. The server counts the direct matches itself; text that looks like a phone number or an email address is dropped |
| GET | /reviews | (013) `stars?`, `page`, `lang` → approved comments, 12 a page, newest first: `{ items[{ id, rating, comment, name, isVerified, sentAt, product{ slug, name } }], page, pageSize, total, rating{ average, count } }`. `rating` is over every rating that counts and ignores the filter |
| GET, PUT, DELETE | /products/{id}/my-review | (013) the shopper's own review, guest or customer. PUT `{ rating, comment? }` adds or replaces it: the stars count at once, a new comment is Pending → `{ review, rating{ average, count } }`. 400 `REVIEW_COMMENT_HAS_LINK`, 404 `PRODUCT_NOT_FOUND`, 429 `RATE_LIMITED` with `Retry-After`. DELETE → 204 |
| GET · POST | /back-in-stock | (016) `?productId=` → `{ variantIds, hasProvenPhone }`, what she waits for · `{ variantId, locale }` → 204, for a customer or a guest whose number is proven |
| POST | /back-in-stock/code, /back-in-stock/confirm | (016) `{ phone, locale }` → as `/auth/otp/send` · `{ variantId, challengeId, code, locale }` → 204 |
| DELETE | /back-in-stock/{variantId} | (016) 204 |
| GET | /seo/sitemap, /seo/sitemap/products?page= | (016) slugs and dates of what shoppers see, for the sitemap |
| POST | /problems | (016) `{ app, kind, message, stack?, page, release }` → 204: an error of a page or of a website's server, for the error tracker |
| GET · POST | /webhooks/whatsapp | (016) Meta's check, and its signed reports about messages. Called by Meta only, not in the OpenAPI document |

Filters of `/products` and `/search/facets` (008). Repeatable, at most 20 values each: `categories` (slug, with its children), `types`, `ages`, `colors`, `materials`, `occasions`, `seasons`, `fits` (slugs) and `sizes` (size code). Single: `minPrice`, `maxPrice`, `minRating` (products with 3+ ratings), `inStock`, `onSale`, `isNew`, `bestSeller`. Values inside a group are OR, groups are AND. A colour or size needs an active variant in stock, and with both chosen the same variant must have both. A malformed value, or a minimum price above the maximum, → 400.

Search limits (008), per shopper: 120 calls per 10 seconds on suggest, facets and `/products` with `q`; 30 per 10 seconds on log; then 429 `RATE_LIMITED`. The storefront's server passes the shopper's address in `X-Dk-Shopper-Address` with `Storefront:RevalidationSecret` in `X-Dk-Storefront-Secret`; without the secret that header is ignored. On the storefront, `SHOPPER_ADDRESS_HEADER` names the one request header its host puts that address in (for example `cf-connecting-ip` behind Cloudflare), beside `REVALIDATION_SECRET`. Choose a header the host always overwrites, since a shopper can send any other herself. Without the setting, all searches drawn on the server share one limit and the storefront warns once in its log; searches from the browser are not affected.

Product detail (007) includes names and descriptions, category and breadcrumbs, prices in EGP, ordered pictures, video, colours, sizes, variants, tags, product attributes, rating (average, count and from 013 `stars`, how many gave 1 to 5), size guide, delivery estimate, return summary and SEO metadata. Variant `stock` is `inStock`, `low` or `out`. The only quantity disclosed is `lowStockCount` for a sellable variant with positive stock below the threshold. The detail has a localized `returnSummary` and includes `returnPolicyUrl` when the full policy is published.

The `by-slug` detail route resolves legacy `best-sellers` and `cards` product slugs and aliases. The two literal collection paths serve their respective lists. The storefront uses a permanent redirect to the current localized product URL when the detail response supplies `redirectTo`.

### Favourites and cart (guest in 009, customer from 010)
Every answer is `no-store`. A signed-in customer's lists are her account's. With `dk_session` but no valid access token, every call here answers 401 `SESSION_ENDED` and never falls back to a guest (010). Without a `guest_id` cookie, reads answer with empty lists and create nothing. The cookie is set or renewed by a successful write and by `GET /shopper`.

| Method | Path | Notes |
|---|---|---|
| GET | /shopper | `getShopper` → `{ favorites: number[], cart: [{ variantId, quantity }], isCustomer }`, both lists newest first: what the header and the hearts need. `isCustomer` says that she is signed in (010), so the header leads to her account and not to the sign-in. Hidden products are left out of `favorites`. Extends the 30 days |
| POST | /shopper/import | `importShopperLists`: `{ favorites, cart: [{ variantId, quantity }] }`, the browser copy of 006 with its favourites oldest first → the same answer as `GET /shopper`. The larger of the two quantities wins, so repeating it changes nothing. Lines are capped by stock and the limits; unknown, hidden and sold-out ones are dropped without a message. Ids and quantities that are not positive → 400; over 16 KB → 413 |
| GET | /cart?lang= | `{ lines: [{ variantId, productId, slug, name, image, color?, size?, unitPrice, previousUnitPrice?, quantity, previousQuantity?, maxQuantity, lineTotal, available, warnings[] }], itemsCount, subtotal, shipping: { from?, isFree }?, freeShipping: { threshold, remaining }? }`, newest line first. No total before checkout. Reading never writes the lines |
| POST | /cart/items | `addToCart`: `{ variantId, quantity }` adds that many → `{ variantId, quantity, itemsCount }` with the line's new total |
| PATCH | /cart/items/{variantId}?lang= | `{ quantity, unitPrice? }`, the line's new total → cart. It ends the line's own notices; `unitPrice` is the price the bag showed, only compared: if it is not the current one any more, `PRICE_CHANGED` stays |
| DELETE | /cart/items/{variantId}?lang= | → cart; a missing line is fine |
| POST | /cart/seen | `{ lines: [{ variantId, unitPrice, quantity }] }`, what the bag showed → 204. Ends the notices of the lines that still match the server's values. The prices are only compared, never saved or charged |
| GET | /favorites?lang=&page=&pageSize= | a page of `ProductCardView`, newest first, hidden products left out |
| PUT | /favorites/{productId} | `saveFavorite` → 204, repeatable |
| DELETE | /favorites/{productId} | `removeFavorite` → 204, repeatable |
| POST | /cart/coupon?lang= | (012) `{ code }` → cart. Saved only when it gives something now; otherwise 409 with the reason and the bag stays as it was. `CART_EMPTY` for an empty bag, whatever the code. After 10 answers `COUPON_INVALID` in 10 minutes, or 100 from one address, `RATE_LIMITED`; other refusals do not count |
| DELETE | /cart/coupon?lang= | (012) → cart; without a code it is fine too. Every cart has `discount`, `discountedSubtotal` and `coupon? { code, title?, description?, type?, value?, status (APPLIED\|WAITING), problem?, remaining?, checkedAtCheckout }`. A waiting coupon gives no discount, and one that is `COUPON_INVALID` has only its code. An empty bag shows none. `shipping.isFree` is true also by an applied free-shipping coupon; `freeShipping` compares the subtotal before the discount |

### Customer auth (010)
Every answer is `no-store`. Signed in means the cookies `dk_access`, `dk_refresh` and `dk_session` are set; no token is in a body.

| Method | Path | Notes |
|---|---|---|
| POST | /auth/otp/send | `{ phone, locale }` → `{ challengeId, resendAfterSeconds, expiresInSeconds }`; the same whether or not the phone has an account, except `OTP_BUSY` |
| POST | /auth/otp/verify | `{ challengeId, code }` → `{ status: "signedIn", listsFull }` with cookies, or `{ status: "registrationRequired", registrationToken }`. Signing in merges the guest's bag and favourites; `listsFull` says that some did not fit |
| POST | /auth/register | `{ registrationToken, fullName, dateOfBirth, gender, email?, locale, agreedToTerms }` → the signedIn answer, merged too |
| POST | /auth/refresh | cookie → 204 with new cookies; 401 `SESSION_ENDED` clears them |
| POST | /auth/logout | ends the session and clears the cookies → 204, also without a session |

### Customer account (auth)
Every answer is `no-store`.

| Method | Path | Notes |
|---|---|---|
| GET/PUT | /me | (010) `{ fullName, phone, dateOfBirth, gender, email?, preferredLocale }`; PUT leaves the phone out |
| POST | /me/phone/code | (010) `{ newPhone }` → the answer of `/auth/otp/send`; the code goes to the new number |
| POST | /me/phone | (010) `{ challengeId, code }` → profile. Ends her other sessions and alerts the old number |
| POST | /me/deletion/code | (010) sends a code to her own phone → the answer of `/auth/otp/send` |
| POST | /me/deletion | (010) `{ challengeId, code }` → 204, cookies cleared. Final |
| GET/POST | /me/addresses?lang= | (010) at most 10; the default first, then the newest; each has `governorate`, its name in one language, and `deliverable`, false once it is switched off. POST and every call below answer with the whole list, because a change can move the default |
| PUT/DELETE | /me/addresses/{id} | (010) PUT replaces the whole address and needs an active governorate, also when it stays the same; deleting the default makes the newest other one the default |
| POST | /me/addresses/{id}/default | (010) make it the default |
| GET | /me/orders?page | (011) `{ orderNumber, status, placedAt, total, itemsCount, images[] }`, newest first, 10 a page |
| GET | /me/orders/{orderNumber} | (011) items, delivery, totals, `amountToCollect`, `timeline[{ status, at }]`, `canCancel`; 012 adds `discount`, `couponCode?`, `freeShippingByCoupon` and the `discount` of each item; 013 adds `toRate[{ productId, slug, name, imageUrl?, rating? }]`, filled only once Delivered |
| POST | /me/orders/{orderNumber}/cancel | (011) `{ reason }`, only while Pending → the order |
| GET | /me/reviews | (013) her own reviews, 10 a page, with `status` PENDING, PUBLISHED, NOT_PUBLISHED or COUNTED (stars only) |

### Checkout (auth)
| Method | Path | Notes |
|---|---|---|
| GET | /checkout?governorateId=&lang= | (011) `{ lines[], leftOut[], itemsCount, subtotal, shipping?: { fee, isFree, deliveryDaysMin, deliveryDaysMax }, total?, freeShipping?, blockedBy?, maxTotal? }`. Lines as in `/cart`; `leftOut` cannot be bought and stays in the bag. 012 adds `discount` and `coupon?`; `total` is after the discount. No shipping and no total without a governorate. `blockedBy` is `TOO_MANY_OPEN_ORDERS` or `COD_LIMIT_EXCEEDED` |
| POST | /checkout/place-order | (011) `{ addressId? or address?, recipient?: { name, phone }, note?, seen: { lines: [{ variantId, quantity, unitPrice }], shippingFee, total }, idempotencyKey }` → 201 `{ orderNumber, total }`. `seen` is what she was shown and is only compared; 012 adds its `discount` and `couponCode?` (only when the coupon was applied): a coupon that gives nothing any more is refused with its own reason, another discount with `COUPON_CHANGED`. The same key again answers 200 with the same order |

## Dashboard (`/api/v1/admin`, admin JWT, role-checked)
| Area | Endpoints |
|---|---|
| Auth | POST /admin/auth/login, /admin/auth/2fa, /admin/auth/refresh, /admin/auth/logout |
| Overview | (015) GET /admin/overview/orders (`overview.read`) → `{ range, takenAt, isComparedUntilNow, placed }` · GET /admin/overview/sales → delivered and expected revenue, delivered orders, average order, new customers, chart · GET /admin/overview/top → 5 products and 5 coupons (both `overview.full`). All take `?period=Today\|Last7\|Last30\|ThisMonth\|Custom&from&to` (days in Cairo, at most 366, only with Custom); a figure is `{ value, previous }`, `expected` only a value; `previous` ends at the same time of day when the period ends today, which `isComparedUntilNow` says. The other cards read the counts and lists of orders, stock, reviews, messages and searches |
| Reports | (015, `reports.read`) GET /admin/reports/sales `?groupBy=Day\|Week\|Month`, /categories, /products (paged), /governorates, /coupons, /cancellations, with the period of the overview · POST /admin/reports/export `{ report, period, from?, to?, groupBy? }` → CSV |
| Categories | GET/POST /admin/categories · GET/PUT/DELETE /admin/categories/{id} · PUT /admin/categories/order `[{id, parentId, displayOrder}]` |
| Products | GET /admin/products `?q&categoryId&status&isBestSeller&stock=(Low\|Out)&sort=(Newest\|Oldest\|Name\|PriceAsc\|PriceDesc\|StockAsc\|Updated)&page&pageSize` · POST /admin/products · GET/PUT/DELETE /admin/products/{id} · POST /admin/products/{id}/publish · POST /admin/products/{id}/archive · POST /admin/products/{id}/duplicate · POST /admin/products/bulk `{ ids, action: Activate\|Deactivate\|Move\|BestSeller, value }` → `{ updated[], skipped[{ id, code, missing[] }] }` · PUT /admin/products/{id}/variants (matrix) · POST /admin/products/{id}/images (multipart, up to 10) · PATCH /admin/products/{id}/images/{imageId} `{ altAr, altEn, colorId }` · PUT /admin/products/{id}/images/order · DELETE /admin/products/{id}/images/{imageId} · (015) POST /admin/products/search `{ q, page, pageSize }` → the same rows, for the search of the top bar, whose text can be a name or a phone |
| Ordering | GET/PUT /admin/categories/{id}/products/order · GET/PUT /admin/best-sellers/order · PATCH /admin/products/{id}/best-seller `{ isBestSeller }` |
| Lookups | GET/POST /admin/lookups/{kind} · PUT/DELETE /admin/lookups/{kind}/{id} · PUT /admin/lookups/{kind}/order (kind: product-types, age-groups, colors, sizes, tags, materials, occasions, seasons, fits) · GET/POST /admin/size-guides · GET/PUT/DELETE /admin/size-guides/{id} · GET /admin/size-guides/find?categoryId&productTypeId |
| Stock | POST /admin/variants/{id}/stock-adjust `{ change, reason, note }` · GET /admin/variants/{id}/stock-history · GET /admin/stock/low?page&pageSize |
| Orders | (011) POST /admin/orders/search `{ status?, late?, from?, to?, governorateId?, q?, page, pageSize }` (a read; names and phones must not be in an address) · GET /admin/orders/governorates (bilingual names for historical filters) · GET /admin/orders/counts `{ byStatus, late, newestId }` · GET /admin/orders/{id} · PATCH /admin/orders/{id}/status `{ status, cancelReason?, note?, version }` · POST /admin/orders/{id}/returns `{ lines: [{ itemId, restock }], note?, version }` · GET /admin/orders/{id}/delivery-quote?governorateId= · PUT /admin/orders/{id}/delivery `{ recipientName, recipientPhone, address, seenTotal, version }` · PUT /admin/orders/{id}/note · GET /admin/orders/{id}/print (with a QR code) · POST /admin/orders/export (the search body → CSV, at most 10,000 orders). 012 adds `discount`, `shippingDiscount`, `coupon? { id, code, type, value? }` and the `discount` of each item to the order and the print data, and the discount and the code to the CSV; `shippingFee` is what she pays. Reads need `orders.read`, also the search and the export; changes need `orders.write`. 015 adds `customerId` to the search, `customer? { id, isBlocked }` to its rows, and `id` and `isBlocked` to the `customer? { name, phone }` of the order 016 adds `notifications: [{ type, state, at, failure?, canResend }]` to the order and POST /admin/orders/{id}/notifications/{type}/resend |
| Coupons | (012) GET /admin/coupons `?q&status&type&sort&page` · POST /admin/coupons (a `code`, or a `codePrefix` with `codesCount`) · GET/PUT/DELETE /admin/coupons/{id} (PUT needs the `version` it read; DELETE archives when an order has it and answers `{ result: Deleted\|Archived }`) · PATCH /admin/coupons/{id}/active `{ isActive, version }` · GET /admin/coupons/new-code · GET /admin/coupons/{id}/report `?from&to` (both days or neither) · GET /admin/coupons/{id}/uses, /codes (only a batch has `/codes`) · POST /admin/coupons/{id}/uses/export, /codes/export · POST /admin/customers/search `{ q }` (a read, for choosing customers) |
| Reviews | (013) GET /admin/reviews `?status&stars&productId&withComment=true&page&pageSize=50` (newest first; the name and the product in both languages, the product with its `cover`, `isVisible` and `isDeleted`) · GET /admin/reviews/counts `?withComment` → `{ pending, approved, declined }` · GET /admin/reviews/{id} · POST /admin/reviews/status `{ reviews[{ id, version }], status }` (1–100) → `{ updated[], skipped[{ id, code }] }` (`REVIEW_CHANGED`, `REVIEW_NOT_FOUND`, `REVIEW_HAS_NO_COMMENT`) · PUT /admin/reviews/{id}/featured `{ isFeatured, version }` · PUT /admin/reviews/{id}/note `{ note?, version }` (both answer with the review; an old version → 409 `CONCURRENCY_CONFLICT`). 015 adds `customerId` to the list. Reads need `reviews.read`, changes `reviews.write` |
| Customers | (012, 015) POST /admin/customers/search `{ q }` → at most 10 `{ id, name, phone, isBlocked }` · GET /admin/customers/{id} → name, phone, isBlocked, open orders, addresses (both `customers.read`) · POST /admin/customers/list `{ q?, gender?, ageFrom?, ageTo?, hasOrders?, isBlocked?, registeredFrom?, registeredTo?, sort, page, pageSize }` · GET /admin/customers/{id}/details, /coupons (`customers.full`) · POST /admin/customers/{id}/block `{ reason }`, /unblock (`customers.write`) · POST /admin/customers/export (the body of the list → CSV, at most 10,000, `customers.export`, Owner only). Errors: `CUSTOMER_NOT_FOUND` 404, `CUSTOMER_BLOCK_CHANGED` 409 |
| Messages | (014) POST /admin/messages/search `{ status?, type?, q?, page, pageSize }` (a read: names and phones must not be in an address; without `status` all but Spam) · GET /admin/messages/counts → `{ new, inProgress, replied, closed, spam, emailsFail }` · GET /admin/messages/{id} · POST /admin/messages/{id}/read · POST /admin/messages/{id}/take (a New one becomes InProgress and hers) · PUT /admin/messages/{id}/status `{ status, version }` · PUT /admin/messages/{id}/note `{ note?, version }`. 015 adds `customerId` to the search: the messages of her account and those with her phone. Errors: `MESSAGE_NOT_FOUND`, `MESSAGE_IS_SPAM`, `CONCURRENCY_CONFLICT` |
| Settings | GET /admin/settings · PUT /admin/settings/contact, /shipping, /announcement, /seo · GET /admin/social-links · GET /admin/phones · GET /admin/pages · GET /admin/pages/{key} · PUT /admin/pages/{key}/draft · POST /admin/pages/{key}/publish · GET /admin/governorates · GET/PUT /admin/home-sections · POST /admin/uploads/images |
| Search | (008) GET /admin/insights/search?from&to → `{ total, top[{query,count,averageResults}], zeroResults[{query,count}] }` (20 rows each, whole days in Cairo) · GET/PUT /admin/popular-searches (the whole ordered list) · GET/POST /admin/search-synonyms · PUT/DELETE /admin/search-synonyms/{id}. Reads need `catalog.read`, writes `catalog.write`; a word already in another group → 409 `SYNONYM_WORD_TAKEN` |
| Admins | CRUD /admin/users (Owner only) · GET /admin/audit-log |

Every admin write invalidates the related Redis cache tags and the storefront's Next.js revalidation tags (via a signed webhook `POST {storefront}/api/revalidate`). The body is `{ "tags": [...] }` (`settings`, `home`, `content:{key}`, and from 004 `catalog`, `best-sellers`, `category:{id}`, `product:{id}`); `X-Dk-Timestamp` holds Unix seconds and `X-Dk-Signature` the hex HMAC-SHA256 of `timestamp.body` with `Storefront:RevalidationSecret` (`REVALIDATION_SECRET` on the storefront). The storefront answers 401 to a missing or wrong signature or a timestamp more than 5 minutes off, 400 to an unknown tag, 204 otherwise. If a call is lost, the storefront still reads again within 25 seconds per cache layer, under a minute in all (`specs/003-site-settings-content/quickstart.md`).

Settings (003): each `PUT /admin/settings/{tab}` carries that tab's own version, saving or publishing a page carries the page's row version, and `PUT /admin/home-sections` carries each section's row version; an old version is refused and nothing is saved. `PUT /admin/settings/contact` also carries the whole lists of phones and social links, in order, so the tab is saved as a whole or not at all. `PUT /admin/settings/shipping` likewise carries both thresholds and every governorate in order; a refused governorate is named by its place in the list (`governorates[4].shippingFee`).

In 007 the shipping PUT also accepts `returnSummaryAr` and `returnSummaryEn` with the current shipping version. Both are optional plain text up to 300 characters. Send `null` to clear a language. The `shipping` object from both `GET /admin/settings` and the shipping PUT response includes both saved values. Saving publishes a settings change and revalidates the storefront.

Catalogue (004): the catalogue reads need `catalog.read` and every write `catalog.write`; `POST /admin/uploads/images` takes `catalog.write` or `settings.write`. The cost price is in `GET /admin/products/{id}` only for `catalog.write`, and in no list. `PUT /admin/products/{id}`, the variant matrix and the picture order carry the product's `rowVersion` (409 `CONCURRENCY_CONFLICT`). A reorder names every item of the list exactly once, or it is refused with `ORDER_OUT_OF_DATE`; bulk actions take at most 200 ids. Descriptions are sanitised on save. Pictures are JPEG, PNG or WebP of at most 10 MB, stored as WebP at 480, 960, 1200 and 1600 px with a small LQIP. No public catalogue endpoint is added before 005. Public catalogue answers (005, 006) never carry the cost price, drafts, hidden categories or inactive variants, and the only stock number in them is the low-stock count while it is below the threshold.

Product saves (007) reserve `best-sellers` and `cards` for future slug assignments. Typing one as a new slug returns 400 `SLUG_INVALID` on the `slug` field. Generated product slugs skip these words. A product can keep a reserved slug it already has, and renaming it preserves the old address as a product redirect.

## Admin sign-in (002)
- Every answer of a sign-in step has `step`: `SignedIn` (with `accessToken`, `expiresIn` and `admin`), or `TwoFactorCode`, `NewPassword` or `TwoFactorSetup` (with a `challengeToken` for the next call).
- `admin`, also returned by `/admin/auth/me`: `{ id, fullName, email, role, permissions, twoFactorEnabled, twoFactorEnabledAt, recoveryCodesLeft, passwordChangedAt, preferredLocale, preferredTheme }`. `twoFactorEnabledAt` and `recoveryCodesLeft` are null while 2FA is off; the two dates are also null when not known.
- Every address under `/admin` answers `ADDRESS_NOT_ALLOWED` (403) to a caller outside `Admin:AllowedNetworks`, before anything else is looked at (016). The list is empty by default.
- `AUTH_LOCKED` (429) has `lockoutEndsAt` (UTC, whole seconds) next to `code`, from sign-in, the 2FA step and the signed-in 2FA endpoints. It is the same for known and unknown emails, and later tries do not move it. No other error has it.
- `GET /admin/audit-log` filters: `adminId`, `category=(Change|Security|SignIn)`, `entityType`, `from`, `to` (whole days in Cairo), `page`, `pageSize`.

## Customer account error codes (010)
`PHONE_INVALID` 400, `PHONE_NOT_EGYPTIAN` 400, `OTP_COOLDOWN` 429 and `OTP_RATE_LIMITED` 429 (both with `retryAfterSeconds` and `Retry-After`, as every 429 `RATE_LIMITED` has), `OTP_BUSY` 503 (the shop-wide cap, or its part kept for customers), `OTP_INVALID` 400 (+ `attemptsLeft`), `OTP_EXPIRED` 410 (also an unknown challenge), `OTP_LOCKED` 410, `OTP_PROVIDER_FAILED` 502, `REGISTRATION_EXPIRED` 410, `AGE_TOO_YOUNG` 400, `TERMS_REQUIRED` 400, `PHONE_TAKEN` 409, `CUSTOMER_BLOCKED` 403 (only after a correct code), `SESSION_ENDED` 401, `ADDRESS_LIMIT` 409, `ADDRESS_NOT_FOUND` 404 (also another customer's), `GOVERNORATE_NOT_SERVED` 409. Verify and register also answer `RATE_LIMITED` 429 after 100 calls per address per 10 minutes.

## Checkout and order error codes (011)
Storefront: `CART_EMPTY` 409 (nothing in the bag can be bought), `OUT_OF_STOCK` 409, `PRICE_CHANGED` 409 (a price, the fee or the total), `BAG_CHANGED` 409 (other lines than she saw), `TOO_MANY_OPEN_ORDERS` 409, `COD_LIMIT_EXCEEDED` 409, `GOVERNORATE_NOT_SERVED` 409, `ADDRESS_NOT_FOUND` 404, `CUSTOMER_BLOCKED` 403, `ORDER_NOT_FOUND` 404 (also another customer's), `ORDER_NOT_CANCELLABLE` 409, `CONCURRENCY_CONFLICT` 409 (another order took the same number at that moment; try again with the same key), `RATE_LIMITED` 429 (100 calls of place-order per network address in 10 minutes). `/me/deletion/code` and `/me/deletion` gain `ORDER_OPEN` 409.
Admin: `ORDER_NOT_FOUND` 404, `ORDER_STATUS_INVALID` 409, `ORDER_DELIVERY_LOCKED` 409, `ORDER_LINE_NOT_RETURNABLE` 409, `PRICE_CHANGED` 409, `GOVERNORATE_NOT_SERVED` 409, `EXPORT_TOO_LARGE` 409, `CONCURRENCY_CONFLICT` 409.

## Coupon error codes (012)
Storefront: `COUPON_INVALID` (unknown, switched off or archived), `COUPON_NOT_STARTED`, `COUPON_EXPIRED`, `COUPON_USED_UP`, `COUPON_NOT_APPLICABLE`, `COUPON_MIN_SUBTOTAL` (+`remaining`), `COUPON_MIN_ITEMS` (+`remaining`), `COUPON_DELIVERY_FREE`, `COUPON_NOT_FOR_YOU`, `COUPON_FIRST_ORDER_ONLY`, `COUPON_CUSTOMER_LIMIT`, `COUPON_CHANGED` (placing an order: another discount than she saw). All 409.
Admin: `COUPON_NOT_FOUND` 404, `COUPON_CODE_TAKEN`, `COUPON_LOCKED` (code or type of a used coupon), `COUPON_LIMIT_BELOW_USES`, `COUPON_ARCHIVED`, all 409; `VALIDATION_FAILED` with fields.

## Contact error codes (014)
Storefront: `CAPTCHA_FAILED` 400 (the check ran and refused; a new token is needed), `PHONE_INVALID` 400, `RATE_LIMITED` 429, `SESSION_ENDED` 401, `VALIDATION_FAILED` with fields.
Admin: `MESSAGE_NOT_FOUND` 404, `MESSAGE_IS_SPAM` 409 (spam can only go back to New), `CONCURRENCY_CONFLICT` 409.

## Favourites and cart: warnings and error codes (009)
Line warnings: `PRICE_CHANGED`, `QUANTITY_REDUCED`, `OUT_OF_STOCK`, `UNAVAILABLE`.
Errors: `OUT_OF_STOCK` 409 (an unsellable variant or a total above the stock; never says how many are left), `CART_LIMIT_QUANTITY` 409 (over 10 pieces in a line), `CART_LIMIT_LINES` 409 (over 30 lines), `FAVORITES_LIMIT` 409 (over 200), `PRODUCT_NOT_FOUND` 404 (hidden product or unknown variant), `CART_LINE_NOT_FOUND` 404, `CONCURRENCY_CONFLICT` 409 (the line kept changing while it was saved; try again), `RATE_LIMITED` 429 with `Retry-After` (100 new guests per 10 minutes per address, on add, save favourite and import), `SERVICE_UNAVAILABLE` 503 (Redis is down).

## Catalogue error codes (004)
`SLUG_TAKEN`, `SLUG_INVALID`, `CATEGORY_NOT_FOUND`, `CATEGORY_DEPTH_EXCEEDED`, `CATEGORY_HAS_PRODUCTS`, `PRODUCT_NOT_FOUND`, `PRODUCT_NOT_PUBLISHABLE` (+`missing[]`), `COMPARE_PRICE_INVALID`, `SKU_TAKEN`, `VARIANT_NOT_FOUND`, `STOCK_NEGATIVE`, `IMAGE_INVALID`, `IMAGE_NOT_FOUND`, `LOOKUP_KIND_NOT_FOUND`, `LOOKUP_NOT_FOUND`, `LOOKUP_IN_USE`, `SIZE_TAKEN`, `SIZE_GUIDE_NOT_FOUND`, `SIZE_GUIDE_TAKEN`, `ORDER_OUT_OF_DATE`, `CONCURRENCY_CONFLICT`.

## Other endpoints added by the plans
- `GET /pages/{key}` (about, returns, delivery, privacy, terms) · `GET /products/{id}/stock`
- Admin: `/admin/auth/me` (GET, PUT; see "Admin sign-in"), `/admin/auth/2fa/*` (`setup`, `confirm`, `disable`, `recovery-codes`), `/admin/auth/password`, `/admin/auth/password/first`, `/admin/auth/sessions` (GET, and DELETE `/{id}`; 016, only her own), `/admin/auth/logout-all`, `/admin/users/*` (incl. `DELETE /admin/users/{id}/2fa`), `/admin/security-settings`, `/admin/audit-log`, `/admin/pages/{key}`, `/admin/uploads/images`, `/admin/lookups/{kind}`, `/admin/customers/{id}/block|unblock`, `/admin/reports/*`.
