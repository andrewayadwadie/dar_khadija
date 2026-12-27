# CLAUDE.md — Dar Khadija

E-commerce storefront + admin dashboard for Dar Khadija (دار خديجة), a women's fashion house in Egypt. Slogan: أناقة مُفصلة لكِ.

## Read first

- .specify/memory/constitution.md — non-negotiable principles and the technology baseline
- specs/ROADMAP.md — feature order, dependencies and default decisions
- specs/NNN-*/spec.md + plan.md — the current feature (follow its tasks.md once generated)
- docs/01-project-instructions.md — rules for every change
- docs/02-product-spec.md — features ([A] required, [S] suggested)
- docs/03-design-system.md + docs/design-tokens.css — design source of truth
- docs/04-architecture.md, docs/05-data-model.md, docs/06-api-contract.md

## Spec Kit workflow (CLI 1.5.1)

- Skills live in `.claude/skills/`. Names use a hyphen: `/speckit-clarify`, `/speckit-tasks`, `/speckit-analyze`, `/speckit-implement`.
- The constitution, specs and plans already exist; per feature run clarify → tasks → analyze → implement.
- The active feature comes from `.specify/feature.json` (git-ignored, per checkout), not from the branch name. When switching features, set `feature_directory` to `specs/NNN-name` as well as creating the branch.
- `.specify/memory/constitution.md` is the copy Spec Kit reads; amend that one.

## Stack (verified 15 Dec 2026)

- backend/: ASP.NET Core on .NET 11 (C# 15), Clean Architecture (Domain, Application, Infrastructure, Api), EF Core 11 + SQL Server 2025, Redis 8 (HybridCache), FluentValidation 12, Serilog, built-in OpenAPI + Scalar, HtmlSanitizer (rich page content and product descriptions), SkiaSharp (uploads re-encoded to WebP; product pictures at 480/960/1200/1600 px), Cloudflare R2 through the S3 API (a local folder in development). MailKit (email over SMTP; Mailpit is the test mailbox in Docker), Cloudflare Turnstile (contact form). Minimal APIs grouped per feature. No MediatR — in-house dispatcher.
- frontend/apps/storefront and frontend/apps/dashboard: Next.js 16.5 App Router, React 19.3, TypeScript, next-intl 4, Tailwind 4 mapped to tokens, Motion 15, TanStack Query 5. Dashboard adds TanStack Table, React Hook Form + Zod 4, dnd-kit, Tiptap (rich page editor).
- frontend/packages/ui (components + tokens), packages/motion (Reveal, RevealWords, Stagger, SectionTransition…), packages/i18n, packages/api-client (`openapi.json` and `src/schema.d.ts` are generated from OpenAPI — never edit them by hand), packages/config.
- Next.js 16: route protection and locale redirect live in `proxy.ts` (not middleware.ts).

## Commands (run from the repo root)

- `./scripts/dev.sh` — everything, with live reload (one-time setup: specs/001-foundation/quickstart.md)
- `docker compose up -d --wait` — only SQL Server + Redis + the test mailbox (http://localhost:8025)
- `dotnet build backend` · `dotnet test backend` (needs Docker) · one project: `dotnet test --project backend/tests/DarKhadija.Domain.Tests`
- `dotnet run --project backend/src/DarKhadija.Api -- admin create-owner` · `admin reset-password --email <email>` · `admin disable-2fa --email <email>` · `admin rebuild-search` (once after the 008 migration) — server commands; they do not start the API, and the ones about admins ask for passwords
- `dotnet tool restore`, then `dotnet ef migrations add <Name> -p backend/src/DarKhadija.Infrastructure -s backend/src/DarKhadija.Api -o Persistence/Migrations`
- `pnpm -C frontend install` · `lint` · `format` · `typecheck` · `test` · `build` · `e2e` (after `build`) · `e2e:gallery` (makes its own build, so run `build` again before `e2e`) · `gen:api` (API must be running) · `import:design` (after changing `docs/design-tokens.css` or `docs/brand/`)

## Must-follow rules

- Arabic (RTL, /ar) is the default; English (LTR, /en). Logical CSS only, never left/right. Test Arabic + light first.
- Semantic colour tokens only. One primary (pink) button per view; text on pink is `--on-primary`.
- All content fields bilingual (`NameAr`/`NameEn`). Arabic copy uses the feminine "you", no emoji, no exclamation marks.
- Animate Arabic text by words, never letters. Honour prefers-reduced-motion. No CLS.
- A command that changes what shoppers see implements `IPublicChange` (or `IPublicSettingsChange` / `IPublicHomeChange` / `IPublicCatalogChange`): after the commit it clears those cache tags and sends the signed webhook. A new tag must also be accepted in `frontend/apps/storefront/lib/tags.ts`.
- Catalogue (004): every stock change goes through `AdjustStock` so it leaves a `StockMovement`; a reorder sends the whole list (else `ORDER_OUT_OF_DATE`); the cost price is shown only to `catalog.write` in the product editor and the Owner's audit log, never in lists or to shoppers.
- Storefront (005): use `VisibleToShoppers` and the shared `ProductCardView` projection for public catalogue reads. Keep raw stock and cost out of the card. Keep newsletter phone numbers out of logs and store the original WhatsApp consent on the first join only.
- Listings (006): the low-stock count (below the threshold) is the only stock number in a public answer. Favourites and cart go through the `ShopStore` interface and `ShopProvider` hooks (`frontend/apps/storefront/lib/shop/`); the server owns both lists (009), so nothing of them is kept in the browser. New public listing parameters are allow-listed in the validator and in `lib/listing-params.ts`.
- Product page (007): colour and size live in the address (`?color=&size=`, `lib/product-params.ts`), unknown values are ignored. Stock is `inStock`, `low` or `out`; `lowStockCount` is the only number, and a refusal never says how many are left. Every bag add, quick add too, goes through `ShopStore.cart.add`; the server checks the line's new total and saves it in one call. Recently viewed stays on the device (`lib/recently-viewed.ts`) and is parsed as untrusted data.
- Search (008): the words a product is found by are built only in `ProductSearch` (every save and rename goes through it), and typed text is normalised with the same `SearchPhrase` / `SearchWords`. Search goes through `ISearchService`. What a filter means is defined once: its values in `ProductFilter`, its queries in `ProductSelection.cs`; the list and the counts both use them, so never filter products elsewhere. Text that shoppers typed is never shown to other shoppers, nor written to the log files, a cache key or an audit entry; popular searches are the admin's own list. After changing a search or filter query, run `SearchSpeedTests` alone with `SEARCH_SPEED=1`.
- Favourites and cart (009): guest lists live in Redis behind `ICartStore` / `IFavoritesStore`. Reading the bag never writes its lines; a notice ends only through `POST /cart/seen` or a change of that line. What a bag costs and holds is worked out only in `CartPricing` and `CartLimits` (Domain), and a price the browser sends is only compared. The guest id is never logged. A page read in the browser keeps `min-h-dvh`, so the footer does not jump. After changing the add, run `CartSpeedTests` alone with `CART_SPEED=1`.
- Customers (010): who is shopping is decided only in `RequestShopper`. With `dk_session` but no valid session the answer is 401 `SESSION_ENDED`, never a guest; in the browser `sendWithRenewal` (`frontend/apps/storefront/lib/auth/`) renews and repeats, so every client that calls for a customer uses it. Session tokens travel only in HttpOnly cookies. A sign-in and every change of an account lock the customer first (`ICustomerLocks`), and the guest's lists move only through `GuestMerge` / `ListMerge`.
- Personal data (010): names, phones, birth dates, emails, addresses and codes are never logged and never part of a Redis key, except as a hash (`CustomerKeys` for phones). Until a correct code is given, the answers are the same for phones with and without an account. A new table with personal data is also emptied in `DeleteAccount`. A new kind of code gets its own `OtpPurpose` and goes through `IOtpLimits`. After changing the sign-in or the merge, run `CustomerSpeedTests` alone with `CUSTOMER_SPEED=1`.
- Orders (011): locks are taken in the order customer, order, variants, coupon, product rating. An order is added up only in `CheckoutQuote` (Domain); `GET /checkout` and `PlaceOrder` both use it, and what the browser sends as `seen` is only compared. An order moves stock only through `StockChanges`, which reports cache tags only when shoppers see a difference. Statuses, returns and amounts belong to `Order` and `OrderTransitions`; every admin change sends the `version` it read. After changing the placing of an order or the order search, run `CheckoutSpeedTests` alone with `CHECKOUT_SPEED=1`.
- Order data (011): names, phones, addresses and notes never go into an address (that is why the order search is a POST), a log, a cache key or an audit value; personal columns of `Order` carry `[AuditedWithoutValue]`, and `IAuditedForAdmins` keeps customers' own orders out of the audit log. She never sees who changed her order, a staff note or a staff reason. An order is never deleted: `DeleteAccount` refuses while one is open and then erases its personal columns and every note, so a new personal column is also emptied in `Order.Erase` and added to the check constraint. The files of an ordered picture stay when the picture is taken off its product. Everything in the CSV goes through `CsvWriter`.
- Coupons (012): whether a coupon fits and what it takes off is decided only in `CouponCheck` (Domain), loaded only by `CouponChecks`: `ReadAsync` to show it, `HoldAsync` (locks its row, then counts) to place an order. A use is an order that was not cancelled; uses, limits and report figures are counted only in `CouponUses`, never in a counter. Nothing about a coupon is cached. The rules of a status are in `Coupon.StatusAt` and, for queries, in `CouponSelection`; a test compares them. After changing the judging or the counting, run `CouponSpeedTests` alone with `COUPON_SPEED=1`.
- Coupons in the bag (012): the bag keeps only the code. One that stops fitting waits with its reason and comes back by itself; the server never takes it out, except when an order used it. A new reason is a value of `CouponProblem` with a text in `useCouponText`, or it does not compile. A code that is switched off, archived or unknown gives the same answer (`COUPON_INVALID`), and only that answer counts as a failed try (`ICouponTryLimits`).
- Coupon money (012): a percentage is rounded up to a whole pound. The free-shipping threshold and its progress look at the bag before the discount. A returned line takes off what she paid for it (`LineTotal − Discount`). An order keeps the code, type, value and discounts it was placed with, and nothing about them is read again from the coupon. One that any order has is archived, never deleted, and its codes are never used again.
- Reviews (013): `ReviewDesk` is the only place that writes reviews. It locks the rows of `ProductRatings` last, several of them by product id, changes the reviews and counts the stars again from the reviews, never by adding or taking away one; a note and featuring go through it too. Stars count at once, also of a waiting comment, unless the review is Declined; the comment waits for an admin, and another text waits again. What counts and what is published is in `Review` and, for queries, in `ReviewSelection`; a test compares them.
- Reading reviews (013): the tag `reviews` clears `/reviews`; an approved comment that comes, changes or goes also clears `home`, and the product's own tags are cleared only from 3 ratings on. "Verified purchase" is worked out from her orders (`WithVerified`) and never stored. Admins decide with the `version` they read, one that changed is skipped (`REVIEW_CHANGED`), and nobody edits or deletes a shopper's text. After changing the sending, the counting or a review query, run `ReviewSpeedTests` alone with `REVIEW_SPEED=1`.
- Review data (013): comments, names, notes, network addresses and guest ids never go into a log, a cache key, an address or an audit value; only a hash of the guest id is kept (`GuestKey`). Shoppers read the first name and an initial (`ReviewName`), never who decided or the note, and she reads "not published" without a reason. `GuestMerge` moves a guest's reviews to her account as its last step, and `DeleteAccount` empties them through `Review.Erase` while their stars keep counting, so a new personal column is emptied there too.
- Contact (014): `SendContactMessage` checks in this order: hidden field, text, `sendKey` (a repeated one is answered as sent), `IContactLimits`, `IHumanVerifier`. Only the server says that a check failed; one that could not run is accepted, marked `IsChecked = false` and has a stricter limit. What a message allows and when it is deleted is in `ContactMessage` and, for queries, in `MessageSelection`; a test compares them. "Reply on WhatsApp" takes only a New message; every other admin change sends the `version` it read.
- Outbox and email (014): whatever is sent outside goes through `IOutbox.Add` in the transaction of its change, with ids only; its `IOutboxHandler` reads the rest when it runs and may run twice. No use case calls `IEmailSender` itself. How an email went is in `ContactMessageEmails`, never on the message, or the job would change its `RowVersion` under an admin. Integration tests of it, and those that count queries, use `WithoutOutboxJob()`; `RunOutboxAsync()` is one look of the job.
- Message data (014): names, phones, texts and notes never go into a log, a cache key, an address (the inbox search is a POST) or an audit value, and the network address is not stored. `DeleteOldMessages` deletes Spam after 30 days and finished messages after 12 months; `DeleteAccount` deletes hers by account and by phone. Turnstile's script loads only on `/contact`, after the first focus; browser tests put `replaceTurnstile` in its place.
- Overview and reports (015): what revenue is stands only in `Order.Revenue` and, for queries, in `OrderRevenue`; a test compares them. Delivered revenue counts on the day of delivery, expected revenue on the day the order was placed, both without the delivery fee. Which days a period has, and what it is compared with, is decided only in `ReportPeriod`. SQL adds up by UTC hour and only `CairoHours` turns hours into days, never `AT TIME ZONE`. The figures are exact and not cached, and all reports of one period have the same total. After changing the overview, a report or the customers list, run `OverviewSpeedTests` alone with `OVERVIEW_SPEED=1`.
- Customers for admins (015): `/customers/{id}` and `/customers/search` are read by order staff too. What only the Owner and Managers may know belongs in an endpoint that asks for `customers.full`, never as a field that is left empty. She is blocked only by `BlockCustomer`, which holds her row (`ICustomerLocks`) and ends all her sessions. The reason is read only in `/customers/{id}/details`; order staff, she herself, the audit log and the log files never get it.
- Cost price of an order line (015): `OrderItem.CostPrice` is kept for a later profit report and is in no answer; `ApiContractTests` looks for it.
- Search of the dashboard (015): the text of the top bar lives only in `SearchTextProvider`, in memory, never in an address, in storage or in a query key. Cards below one another whose length depends on their answers appear together (`useSettled`), so nothing moves while they load.
- `best-sellers` and `cards` are reserved product slugs: public product details are read from `/products/by-slug/{slug}`, never `/products/{slug}`. A new literal route under `/products/` reserves its word in `SlugRules`.
- Rich HTML is sanitised on the server when saved; never render HTML that did not pass `IHtmlSanitizer`.
- Prices, discounts, coupons and stock are always re-validated on the server. Money is decimal(18,2) EGP. Phones are E.164 and shown LTR. Coupon codes and order numbers are shown LTR.
- Business rules live in Domain; endpoints only map HTTP to use cases. Expected failures return Result with an error code.
- After changing the API, regenerate the client and fix type errors before finishing.
- Write tests with each feature (unit + integration with Testcontainers; Playwright for checkout and coupon flows).

## Context rules

- Never re-read a file already read in this session unless it changed.
- Read large files with offset/limit; read only the section you need.
- Open at most one design image, only for the screen being built now.
- Pipe build/test/install output through `tail -n 40` or `grep -E "error|fail"`.
- Use a subagent (Explore) for searching the codebase instead of reading many files.
- Generated files (`openapi.json`, `schema.d.ts`, `Migrations/*`): grep for the part you need, never read them whole.
- Failing tests: rerun only the failing test or file, and show only the failure, not the whole run.
- In the browser, read pages with `get_page_text` / `find`; take a screenshot only to check layout, scaled to 0.5.
- Load extra tools (browser, artifacts, sessions) only when the step needs them.
- After finishing each phase in tasks.md, stop and tell me so I can /clear.
