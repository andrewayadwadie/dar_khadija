# Dar Khadija — Data Model (SQL Server 2025, EF Core 11)

> Updated 20 Dec 2026 for the catalogue as built (004); 15 Dec 2026: coupons (feature 012), order snapshot fields, lookups for age group/material/occasion/season/fit, outbox, notifications. Each feature's `plan.md` holds the detailed table definitions.

Conventions: `Id` = `int` identity unless noted (`Guid` for public tokens), all tables have `CreatedAt`, `UpdatedAt` (UTC `datetime2`). Bilingual text uses `...Ar` / `...En` columns. Money `decimal(18,2)` EGP. `DisplayOrder int` for any admin-ordered list. Catalogue tables have `IsDeleted` soft delete.

## Catalogue
As built in 004 (20 Dec 2026).

**Category** — Id, ParentId? (two levels at most), NameAr, NameEn, Slug (unique among live rows), DescriptionAr/En?, ImageUrl?, BannerImageUrl?, DisplayOrder (among its siblings), ShowOnHome bit, HomeProductsCount (default 8), IsActive, IsDeleted, SeoTitleAr/En?, SeoDescriptionAr/En?

**Product** — Id, CategoryId, ProductTypeId, AgeGroupId, NameAr?, NameEn? (a draft may be unnamed), Slug (unique among live rows), ShortDescriptionAr/En?, DescriptionHtmlAr/En? (sanitised on save), Price, CompareAtPrice?, CostPrice? (admin only), Status (Draft, Active, Archived), PublishedAt? (set on first publish), NewUntil? (date), IsBestSeller bit, BestSellerOrder?, DisplayOrder (inside its category), MaterialId?, FitId?, SeasonId?, CareAr/En?, ModelInfoAr/En?, VideoUrl?, WeightGrams?, SearchKeywordsAr/En?, SearchText (normalised, rebuilt by the app; for the dashboard's product list), SearchNameAr/En (the whole normalised names, 008), SoldCount (denormalised; the rating is in ProductRating, 013), SeoTitleAr/En?, SeoDescriptionAr/En?, IsDeleted, Revision (goes up with every variant or picture change, so RowVersion changes with them), RowVersion
- Shoppers see a product only when it is Active and its category and that category's parent are active (one shared query filter for 005–008).

**ProductVariant** — Id, ProductId, ColorId?, SizeId?, Sku? (unique when set; `DK-{productId}-{first 3 letters of the colour slug}-{size code}` when left empty, with -2, -3… if taken), StockQuantity (never below 0), IsActive, HasStockHistory, IsRetired (taken out of the matrix but kept for its stock movements), RowVersion. No per-variant price: the product's Price and CompareAtPrice apply to every variant.
- Unique (ProductId, ColorId, SizeId). In stock = any active, unretired variant with StockQuantity > 0. Low stock = such a variant with StockQuantity below `SiteSettings.LowStockThreshold` (default 5), out of stock included.

**ProductImage** — Id, ProductId, ColorId?, StorageKey (`products/{productId}/{guid}`), Url, Width, Height, Widths (stored WebP widths, such as "480,960,1200,1600"), Lqip (tiny base64 preview), AltAr/En?, DisplayOrder. The first picture is the cover, the second the hover picture.

**ProductTag** — ProductId, TagId · **ProductOccasion** — ProductId, OccasionId

**ProductSearchTerm** (008) — ProductId, Term `nvarchar(50)` (normalised, binary collation), Source (1 Name, 2 Keyword: tags and hidden keywords, 3 Attribute: category, colours and material, 4 Description). Key (ProductId, Term): one row per product and word with its strongest source. Rebuilt with SearchText and not audited. Deleting a product, which only marks it, removes its words.

**ProductType**, **Tag**, **Material**, **Occasion**, **Season**, **Fit** — Id, NameAr, NameEn, Slug, DisplayOrder, IsActive · **AgeGroup** — the same plus MinAge?, MaxAge? · **Color** — the same plus Hex (shared palette for filters) · **Size** — Id, Code, Group (Clothing, Shoes, Bags), DisplayOrder, IsActive; unique (Group, Code). Deleting a lookup that products use is refused (`LOOKUP_IN_USE`); it can be switched off instead.

**SizeGuide** — Id, CategoryId? (unique when set), ProductTypeId? (unique when set), TitleAr, TitleEn, TableJson (rows × columns, Arabic and English headers), NotesAr/En?

**StockMovement** — Id bigint, VariantId, Change (+/−), QuantityAfter, Reason (Restock, Damage, Correction, Return, Order, OrderCancel), OrderId?, AdminUserId?, Note?, CreatedAt

**SlugRedirect** — Id, Owner (Category, Product), OldSlug (unique per owner), EntityId. It leads to the owner, so an old address always reaches the newest slug in one step.

## Customers
**Customer** (010) — Id, FullName? (2 to 100), SearchName? (012, the name as the admins' search compares it), PhoneE164? (unique where not null), PhoneVerifiedAt, DateOfBirth? date, Gender? tinyint (Female, Male), Email?, PreferredLocale (ar/en), TermsAgreedAt? (null while neither the terms nor the privacy page was published), IsBlocked, LastLoginAt, DeletedAt?. FullName, SearchName, PhoneE164, DateOfBirth, Gender and Email are cleared when she deletes the account; a check constraint requires the name, the phone, the birth date and the gender without DeletedAt and allows none of the six with it. Not `IAudited`: the audit log is for admins.

**CustomerAddress** (010) — Id, CustomerId, Label? (30), GovernorateId, City (100), Area? (100), Street (100), Building (20), Floor? (20), Apartment? (20), Landmark? (200), ExtraPhoneE164?, IsDefault; unique (CustomerId) where IsDefault. At most 10 per customer.

**RefreshToken** (002, admins) and **CustomerRefreshToken** (010) — Id, AdminUserId or CustomerId, TokenHash (unique), FamilyId, ExpiresAt, SessionExpiresAt, CreatedAt, CreatedByIp?, UserAgent?, RevokedAt?, ReplacedByTokenHash?, RevokeReason?. Two tables, one rotation rule.

**Favorite** (010) — CustomerId, ProductId, CreatedAt (PK CustomerId+ProductId). Guests (009): Redis sorted set `guest:{id}:fav`, productId scored by the time it was saved.

**Cart** (010) — Id, CustomerId (unique), CouponCode? (012), UpdatedAt · **CartItem** (010) — Id, CartId, VariantId, Quantity, PriceSeen, AddedAt; unique (CartId, VariantId). `PriceSeen` is the price she was last shown; it is only compared with the current price to notice a change, never charged. Guests (009): Redis hash `guest:{id}:cart`, variantId → `quantity|priceSeen|addedAt` (the `_coupon` field holds the code she applied, 012).

OTP codes and registration tokens live in Redis only (no table).

## Orders
**Governorate** — Id, NameAr, NameEn, ShippingFee?, DeliveryDaysMin?, DeliveryDaysMax? (1 to 30), IsActive, DisplayOrder (seeded 27, inactive with no fee; activation requires a fee and delivery days)

**Order** (011) — Id, Number (unique, `DK-YYMMDD-XXXX`, the last four at random), CustomerId, Status (Pending, Confirmed, Preparing, Shipped, Delivered, Cancelled, Returned), PaymentMethod (CashOnDelivery), Subtotal, ShippingFee, Total, AmountToCollect (the total less returned lines; 0 when cancelled or returned), RecipientName?, RecipientPhoneE164?, HasOtherRecipient, GovernorateId, GovernorateNameAr/En, City?, Area?, Street?, Building?, Floor?, Apartment?, Landmark?, ExtraPhoneE164?, SearchName? (normalised names), CustomerNote?, AdminNote?, CancelReason?, Locale, IdempotencyKey (unique per customer), PlacedAt, ConfirmedAt?, ShippedAt?, DeliveredAt?, CancelledAt?, ReturnedAt?, ErasedAt? (her account was deleted: the personal columns are null), RowVersion. 012 adds Discount, ShippingDiscount (the fee a free-shipping coupon waived) and the coupon as it was (CouponId?, CouponCode?, CouponType?, CouponValue?). Total is Subtotal less Discount plus ShippingFee.

**OrderItem** (011) — Id, OrderId, ProductId, VariantId, Sku, ProductNameAr/En, ColorNameAr/En?, SizeCode?, ImageUrl?, UnitPrice, CompareAtPrice?, Quantity, LineTotal, ReturnedAt? (a line is returned whole), Restocked. Everything as it was when ordered; the files of an ordered picture stay when it is taken off the product. 012 adds Discount, the line's share.

**OrderHistory** (011) — Id, OrderId, Kind (Placed, StatusChanged, LinesReturned, DeliveryCorrected), FromStatus?, ToStatus, ActorType (Customer, Admin), AdminUserId?, ChangedFields? (names of the fields, never their values), Note?, CreatedAt

## Promotions (coupons — feature 012)
**Coupon** (012) — Id, Name, Code? (its one code), CodePrefix? (a batch), CodesCount, TitleAr/En?, DescriptionAr/En?, Type (Percentage, FixedAmount, FreeShipping), Value?, MaxDiscount?, MinSubtotal?, MinItems?, StartsAt, EndsAt?, UsageLimit?, PerCustomerLimit? (default 1, over all codes of a batch), FirstOrderOnly, ExcludeSaleItems, Scope (All, Categories, Products), CategoryIds, ProductIds, ExcludedProductIds (JSON lists), OnlyChosenCustomers, CustomersChangedAt?, IsActive, ArchivedAt?, RowVersion
- Status is derived: Archived / Disabled / Expired / Exhausted / Scheduled / Active, the first that is true.
- A use is an order with the coupon that was not cancelled. It is counted from Orders and stored nowhere else.
- CHECKs: a percentage is 1 to 100, a fixed amount over 0, free shipping has no value; EndsAt > StartsAt; one code, or a prefix with 1 to 1,000 codes and no UsageLimit.

**CouponCode** (012) — Id, CouponId, Code (unique over all coupons, normalised UPPER; the codes of a used coupon are never used again)

**CouponCustomer** (012) — CouponId, CustomerId; deleted with her account

## Reviews
**Review** (013) — Id, ProductId, CustomerId?, GuestKey? (SHA-256 of the guest id, which itself is never stored), GuestNumber? (from the SQL sequence `ReviewGuestNumbers`; one guest keeps one), DisplayName? (a customer's first name and initial), Rating tinyint (1–5), Comment?, Status (Pending, Approved, Declined), SentAt, FeaturedAt?, InternalNote?, ModeratedByAdminId?, ModeratedAt?, RowVersion
- One per product and customer, or product and guest. The stars count at once, a comment starts as Pending; without a comment it is Approved and listed nowhere. "Verified purchase" is worked out from the orders and never stored.
- A deleted account leaves the row with neither customer, name, number, comment nor note.

**ProductRating** (013) — ProductId (key, one row per product), Star1..Star5, Count, Average decimal(3,2). Counted again from the product's reviews that are not Declined in the transaction of every change, under a lock on this row. It is a table of its own because a write to `Product` would change its RowVersion and refuse the save of an admin who has it open.

## Content and settings
**SiteSettings** (single row, Id 1) — BrandEmail?, LowStockThreshold (5), FreeShippingThreshold?, AnnouncementAr/En?, AnnouncementActive, AddressAr/En?, MapUrl?, SeoTitleAr/En?, SeoDescriptionAr/En?, ReturnSummaryAr?, ReturnSummaryEn? (see 003 below for the rest)
- Feature 007 adds the two optional plain-text return summaries, each stored as nullable `nvarchar(300)`. Saving or clearing either summary uses the shipping version and is audited. Clearing a summary stores `null` for that language.

**StorePhone** — Id, LabelAr/En, Number, IsWhatsApp, IsPrimaryWhatsApp (at most one; the floating WhatsApp button uses it), DisplayOrder

**SocialLink** — Id, Platform (Facebook, Instagram, TikTok, X, YouTube, Snapchat, Pinterest, Threads, Other), Url, DisplayOrder, IsActive

**AboutPage** — ContentAr, ContentEn (rich text / blocks), ImageUrls

**HomeSection** — Id, Type (Hero, CategoryTiles, BestSellers, CategoryRows, NewIn, CustomerReviews, PromoBand, Newsletter; one row each, seeded), IsVisible, DisplayOrder, TitleAr/En?, SubtitleAr/En?, ConfigJson (banner: image and button; lists: item count; none), RowVersion. CategoryTiles is inserted after the hero, preserving the relative order of existing rows. CategoryRows uses each category's HomeProductsCount. Its legacy ItemCount is retained in the saved configuration.

**NewsletterSubscriber** — Id, Phone (`nvarchar(16)`, unique Egyptian mobile in E.164), Locale (ar/en), ConsentedAt (UTC `datetime2`). A repeated opt-in preserves the original locale and time. The table has no soft delete or update timestamp.

**ContactMessage** (014) — Id, SendKey (unique), CustomerId?, Name, SearchName, Phone, Type (Inquiry, Complaint, OrderIssue, Other), OrderNumber?, Message, Locale, IsChecked, SentAt, Status (New, InProgress, Replied, Closed, Spam), StatusSetAt, ChangedAt, ReadAt?, HandledByAdminId?, HandledAt?, InternalNote?, RowVersion. No network address. Its email is in **ContactMessageEmail** — MessageId, State (Waiting, Sent, Failed, NoAddress), SentAt? — so that sending it never changes the message's RowVersion

**SearchLog** (008) — Id, Query, NormalizedQuery (at most 100), ResultCount (direct matches only), Locale, CreatedAt. No visitor id, customer or IP. Rows older than 12 months are deleted by the daily cleanup.

**PopularSearch** (008) — Id, TextAr, TextEn (at most 60 each), DisplayOrder; at most 5 rows. **SynonymGroup** (008) — Id, with 2 to 10 **SearchSynonym** rows — Id, GroupId, Word, NormalizedWord (unique, so a word is in one group only). Both are audited.

## Admin
**AdminUser** — Id, Email (unique), PasswordHash, FullName, Role (Owner, Manager, OrdersStaff), TwoFactorSecret?, IsActive, LastLoginAt

**AuditLog** — Id, AdminUserId, Action, EntityType, EntityId, ChangesJson, CreatedAt

## Key indexes
Category (ParentId, DisplayOrder) · Product (CategoryId, Status, DisplayOrder) · Product (IsBestSeller, BestSellerOrder) · Product (Price) · Product (PublishedAt) · Product (SoldCount) · ProductImage (ProductId, DisplayOrder) · StockMovement (VariantId, Id) · ProductSearchTerm (Term) including ProductId, Source · SearchLog (CreatedAt, NormalizedQuery) · ProductVariant (ProductId, ColorId, SizeId) including IsActive, IsRetired, StockQuantity, so that filters and their counts read only the index (008) · Order (CustomerId, PlacedAt) · Order (Status, PlacedAt) · Review (Status, SentAt) · Review (ProductId, CustomerId) and (ProductId, GuestKey), both unique · Review (CustomerId, SentAt) · Review (GuestKey).

## Additions from the Spec Kit plans (15 Dec 2026)
- **ContentPage** replaces AboutPage (keys: about, returns, delivery, privacy, terms) and SiteSettings.ReturnPolicyAr/En (003). Each page keeps a draft and a published copy of its content (title, HTML body and the editor's JSON per language, hero image, SEO title and description), a RowVersion, plus PublishedAt? (null = never published, hidden from shoppers), PublishedById?, DraftSavedAt? and DraftSavedById?. Governorate gains DeliveryDaysMin?/Max?. SiteSettings gains WorkingHoursAr/En, AnnouncementUrl/StartsAt/EndsAt, DefaultOgImageUrl, ContactSavedAt?/ContactSavedById?, ShippingSavedAt?/ShippingSavedById?, AnnouncementSavedAt?/AnnouncementSavedById?, HomeSectionsSavedAt?/HomeSectionsSavedById? and SeoSavedAt?/SeoSavedById? (who saved that tab last), and ContactVersion, ShippingVersion, AnnouncementVersion and SeoVersion (one per settings tab, so a save in one tab never conflicts with another). Maximum lengths, and the limits of 10 phones and 20 social links, are in `specs/003-site-settings-content/plan.md` → Data model. All settings entities are audited (`IAudited`); the versions, the who-saved-last columns and the editor JSON are left out of audit entries (`[NotAudited]`).
- **AdminUser** gains MustChangePassword, TwoFactorEnabled, TwoFactorSecretProtected, RecoveryCodesHashJson, FailedAttempts, FirstFailedAttemptAt, LockoutEndsAt, LastTwoFactorStep, TwoFactorEnabledAt? (null while 2FA is off), PasswordChangedAt? (set by every change, reset and server command), PreferredLocale, PreferredTheme. Both dates are null for accounts older than the columns, and neither appears in an audit entry. The number of recovery codes left is counted, not stored. **RefreshToken** gains FamilyId, SessionExpiresAt, RevokeReason (002). **AuditLog** gains Category (Change, Security, SignIn) and Ip; AdminUserId, EntityId and ChangesJson are optional; SignIn entries are deleted after 12 months, the rest are kept (002).
- **SiteSettings** gains MaxOrderTotal? (20,000 to begin with; null = no maximum) and MaxOpenOrders (3) (011).
- **SecuritySettings** — Id (always 1), RequireTwoFactorForAdmins, UpdatedAt (002).
- **Customer** gains BlockReason? (at most 300), BlockedAt? and BlockedByAdminId? (015), all three exactly when IsBlocked; empty after she deleted her account.
- **OrderItem** gains CostPrice? (015), the product's cost price when the order was placed. No answer, export or audit entry holds it.
- **OutboxMessage** — Id, Type, Payload (ids only, never personal data), CreatedAt, NextTryAt, Attempts, ProcessedAt?, FailedAt? (014, the first feature that sends something). Rows that ended are deleted after 30 days.
- **OutboxMessage** gains Lane (016): 1 Prompt (orders, emails), 2 Bulk (back-in-stock alerts), each worked off on its own.
- **OrderNotification** — Id, OrderId, Type (Placed, Confirmed, Shipped, Delivered, Cancelled; one of each per order), Try (one more each time staff send it again), State (Waiting, Sending, Sent, Arrived, Failed, Outdated), StateAt, SentAt?, ProviderId?, Failure?, FailureCode?, CreatedAt (016). No phone and no text; it stays when the account is deleted.
- **BackInStockAlert** — Id, VariantId, Phone (proven), Locale, State (Open, Due, Sending, Sent, Failed), AskedAt, StateAt, ProviderId? (016). One open alert per variant and phone. Open ones are deleted after 6 months, ended ones after 30 days, and hers with her account.
- Extra indexes: CouponCode (Code) unique, (CouponId) · CouponCustomer (CustomerId) · Order (CouponId, CustomerId) where it has a coupon · Order (CustomerId, IdempotencyKey) unique · Order (CustomerId, PlacedAt), (CustomerId, Status), (Status, PlacedAt), (PlacedAt), (RecipientPhoneE164) · OrderItem (ProductId) · OrderHistory (OrderId, Id). 015 adds Order (Status, DeliveredAt) and Customer (CreatedAt, Id), and includes the amounts in the others that the figures read.
