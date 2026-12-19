# Dar Khadija — Data Model (SQL Server 2025, EF Core 11)

> Updated 15 Dec 2026: coupons (feature 012), order snapshot fields, lookups for age group/material/occasion/season/fit, outbox, notifications. Each feature's `plan.md` holds the detailed table definitions.

Conventions: `Id` = `int` identity unless noted (`Guid` for public tokens), all tables have `CreatedAt`, `UpdatedAt` (UTC `datetime2`). Bilingual text uses `...Ar` / `...En` columns. Money `decimal(18,2)` EGP. `DisplayOrder int` for any admin-ordered list. Catalogue tables have `IsDeleted` soft delete.

## Catalogue
**Category** — Id, ParentId?, NameAr, NameEn, Slug (unique), ImageUrl?, DescriptionAr?, DescriptionEn?, DisplayOrder, HomeProductsCount (default 8), ShowOnHome bit, IsActive, SeoTitleAr/En?, SeoDescriptionAr/En?

**Product** — Id, CategoryId, NameAr, NameEn, Slug (unique), DescriptionAr, DescriptionEn, ProductTypeId, AgeGroup (enum: Women, Girls, Kids), Price, CompareAtPrice?, IsBestSeller bit, BestSellerOrder?, DisplayOrder (inside category), IsActive, PublishedAt, NewUntil?, MaterialAr/En?, CareAr/En?, ModelInfoAr/En?, VideoUrl?, OccasionTags (via ProductAttribute), Season?, RatingAverage decimal(3,2), RatingCount int (denormalised), SoldCount int (denormalised, for "best selling" sort), SearchText nvarchar(max) (normalised, full-text indexed), SeoTitleAr/En?, SeoDescriptionAr/En?

**ProductType** — Id, NameAr, NameEn, Slug, DisplayOrder (dress, abaya, bag, shoes, accessory…)

**Color** — Id, NameAr, NameEn, Hex, DisplayOrder (shared palette for filters)

**Size** — Id, Code (XS…XXL, 36…44, One size), SizeGroup (Clothing, Shoes, Bags), DisplayOrder

**ProductVariant** — Id, ProductId, ColorId?, SizeId?, Sku (unique), StockQuantity, IsActive, RowVersion (no per-variant price: the product's Price and CompareAtPrice apply to every variant)
- Unique (ProductId, ColorId, SizeId). Product "in stock" = any active variant with StockQuantity > 0. Low stock = selected variant StockQuantity between 1 and `Settings.LowStockThreshold - 1` (default threshold 5).

**ProductImage** — Id, ProductId, ColorId? (images per colour), Url, ThumbUrl, AltAr, AltEn, DisplayOrder, Width, Height

**Tag** — Id, NameAr, NameEn, Slug, NormalizedText · **ProductTag** — ProductId, TagId

**ProductAttribute** (occasion, fabric family, etc. for filters) — Id, ProductId, Key, ValueAr, ValueEn

**SizeGuide** — Id, CategoryId?, ProductTypeId?, ContentAr, ContentEn (HTML/JSON table)

**StockMovement** — Id, VariantId, Change (+/-), Reason (Order, Cancel, Return, Manual), OrderId?, AdminUserId?, Note

## Customers
**Customer** — Id, FullName, PhoneE164 (unique), PhoneVerifiedAt, DateOfBirth date, Gender (Male, Female), Email?, PreferredLocale (ar/en), IsBlocked, LastLoginAt

**CustomerAddress** — Id, CustomerId, Label?, GovernorateId, City, Area?, Street, Building, Floor?, Apartment?, Landmark?, ExtraPhone?, IsDefault

**RefreshToken** — Id, CustomerId? / AdminUserId?, TokenHash, ExpiresAt, RevokedAt?, ReplacedByTokenHash?, CreatedByIp, UserAgent

**Favorite** — CustomerId, ProductId, CreatedAt (PK CustomerId+ProductId). Guests: Redis set.

**Cart** — Id, CustomerId (unique), CouponCode? · **CartItem** — Id, CartId, VariantId, Quantity, AddedAt. Guests: Redis hash (`_coupon` field holds the applied coupon code).

OTP codes live in Redis only (no table).

## Orders
**Governorate** — Id, NameAr, NameEn, ShippingFee?, DeliveryDaysMin?, DeliveryDaysMax? (1 to 30), IsActive, DisplayOrder (seeded 27, inactive with no fee; activation requires a fee and delivery days)

**Order** — Id, OrderNumber (unique, `DK-YYMMDD-XXXX`), CustomerId, Status (Pending, Confirmed, Preparing, Shipped, Delivered, Cancelled, Returned), PaymentMethod (CashOnDelivery), Subtotal, DiscountTotal, ShippingFee, ShippingDiscount, Total, CouponId?, CouponCode?, CouponType?, CouponValue? (snapshot), IdempotencyKey (unique), ConfirmedAt?, ShippedAt?, ReturnedAt?, ShippingAddress (owned/snapshot columns: name, phone, governorate, city, street, building, floor, apartment, landmark), CustomerNote?, AdminNote?, Locale, PlacedAt, DeliveredAt?, CancelledAt?, RowVersion

**OrderItem** — Id, OrderId, ProductId, VariantId, ProductNameAr, ProductNameEn, ColorNameAr/En?, SizeCode?, Sku, ImageUrl, UnitPrice, CompareAtPrice?, Quantity, LineSubtotal, LineDiscount (coupon share), LineTotal, ReturnedQuantity (snapshot at order time)

**OrderStatusHistory** — Id, OrderId, FromStatus?, ToStatus, ChangedByAdminId?, ChangedByCustomer bit, Note?, CreatedAt

## Promotions (coupons — feature 012)
**Coupon** — Id, Code (unique, normalised UPPER, never reused), InternalName, TitleAr/En?, DescriptionAr/En?, DiscountType (Percentage, FixedAmount, FreeShipping), Value, MaxDiscountAmount?, MinOrderSubtotal?, MinItemsCount?, StartsAt, EndsAt?, TotalUsageLimit?, PerCustomerLimit? (default 1), UsedCount, FirstOrderOnly, ExcludeSaleItems, Scope (AllProducts, Categories, Products), Eligibility (AllCustomers, SpecificCustomers), IsActive, IsArchived, BatchId?, CreatedByAdminId, RowVersion
- Status is derived: Disabled / Scheduled / Active / Expired / Exhausted / Archived.
- CHECKs: Value > 0; Percentage ⇒ Value ≤ 100; EndsAt > StartsAt; UsedCount ≤ TotalUsageLimit.

**CouponCategory** (CouponId, CategoryId) · **CouponProduct** (CouponId, ProductId) · **CouponExcludedProduct** (CouponId, ProductId) · **CouponCustomer** (CouponId, CustomerId)

**CouponBatch** — Id, Prefix, Quantity, TemplateCouponId?, CreatedByAdminId, CreatedAt

**CouponRedemption** — Id, CouponId, OrderId (unique), CustomerId, CouponCode (snapshot), DiscountAmount, ShippingDiscount, RedeemedAt, ReversedAt?, ReversalReason?

## Reviews
**Review** — Id, ProductId, CustomerId?, GuestId? (Guid), DisplayName (customer name, or generated "عميلة ٠٠٤٢ / Customer 0042"), GuestSequence?, Rating tinyint (1–5), Comment?, Status (Pending, Approved, Declined), IsVerifiedPurchase bit, IsFeatured bit, ModeratedByAdminId?, ModeratedAt?, Locale
- Product rating aggregate is recalculated on insert/update (stars count immediately, declined reviews excluded — decided 15 Dec 2026).
- `GuestSequence` comes from a SQL sequence `ReviewGuestSeq`.

## Content and settings
**SiteSettings** (single row, Id 1) — BrandEmail?, LowStockThreshold (5), FreeShippingThreshold?, AnnouncementAr/En?, AnnouncementActive, AddressAr/En?, MapUrl?, SeoTitleAr/En?, SeoDescriptionAr/En? (see 003 below for the rest)

**StorePhone** — Id, LabelAr/En, Number, IsWhatsApp, IsPrimaryWhatsApp (at most one; the floating WhatsApp button uses it), DisplayOrder

**SocialLink** — Id, Platform (Facebook, Instagram, TikTok, X, YouTube, Snapchat, Pinterest, Threads, Other), Url, DisplayOrder, IsActive

**AboutPage** — ContentAr, ContentEn (rich text / blocks), ImageUrls

**HomeSection** — Id, Type (Hero, BestSellers, CategoryRows, NewIn, CustomerReviews, PromoBand, Newsletter; one row each, seeded), IsVisible, DisplayOrder, TitleAr/En?, SubtitleAr/En?, ConfigJson (banner: image and button; lists: item count; none), RowVersion

**ContactMessage** — Id, Name, Phone, Message, Status (New, Replied, Closed), EmailSentAt?, Ip, Locale

**SearchLog** — Id, Query, NormalizedQuery, ResultCount, Locale, CreatedAt

## Admin
**AdminUser** — Id, Email (unique), PasswordHash, FullName, Role (Owner, Manager, OrdersStaff), TwoFactorSecret?, IsActive, LastLoginAt

**AuditLog** — Id, AdminUserId, Action, EntityType, EntityId, ChangesJson, CreatedAt

## Key indexes
Product (CategoryId, IsActive, DisplayOrder) · Product (IsBestSeller, BestSellerOrder) · Product (Price) · Product (PublishedAt) · full-text on Product.SearchText · ProductVariant (ProductId) · Order (CustomerId, PlacedAt) · Order (Status, PlacedAt) · Review (Status, CreatedAt) · Review (ProductId).

## Additions from the Spec Kit plans (15 Dec 2026)
- **AgeGroup**, **Material**, **Occasion** (+ ProductOccasion), **Season**, **Fit** lookups replace the free `ProductAttribute` for filterable attributes (004). Product gains AgeGroupId, MaterialId?, FitId?, SeasonId?, ShortDescriptionAr/En?, CostPrice?, Status (Draft/Active/Archived), WeightGrams?, SearchKeywordsAr/En?, Rating1..5Count.
- **SlugRedirect** — Id, EntityType, OldSlug, EntityId (004).
- **StockMovement** gains QuantityAfter; reasons Restock, Damage, Correction, Return, Order, OrderCancel (004).
- **ContentPage** replaces AboutPage (keys: about, returns, delivery, privacy, terms) and SiteSettings.ReturnPolicyAr/En (003). Each page keeps a draft and a published copy of its content (title, HTML body and the editor's JSON per language, hero image, SEO title and description), a RowVersion, plus PublishedAt? (null = never published, hidden from shoppers), PublishedById?, DraftSavedAt? and DraftSavedById?. Governorate gains DeliveryDaysMin?/Max?. SiteSettings gains WorkingHoursAr/En, AnnouncementUrl/StartsAt/EndsAt, DefaultOgImageUrl, ContactSavedAt?/ContactSavedById?, ShippingSavedAt?/ShippingSavedById?, AnnouncementSavedAt?/AnnouncementSavedById?, HomeSectionsSavedAt?/HomeSectionsSavedById? and SeoSavedAt?/SeoSavedById? (who saved that tab last), and ContactVersion, ShippingVersion, AnnouncementVersion and SeoVersion (one per settings tab, so a save in one tab never conflicts with another). Maximum lengths, and the limits of 10 phones and 20 social links, are in `specs/003-site-settings-content/plan.md` → Data model. All settings entities are audited (`IAudited`); the versions, the who-saved-last columns and the editor JSON are left out of audit entries (`[NotAudited]`).
- **AdminUser** gains MustChangePassword, TwoFactorEnabled, TwoFactorSecretProtected, RecoveryCodesHashJson, FailedAttempts, FirstFailedAttemptAt, LockoutEndsAt, LastTwoFactorStep, TwoFactorEnabledAt? (null while 2FA is off), PasswordChangedAt? (set by every change, reset and server command), PreferredLocale, PreferredTheme. Both dates are null for accounts older than the columns, and neither appears in an audit entry. The number of recovery codes left is counted, not stored. **RefreshToken** gains FamilyId, SessionExpiresAt, RevokeReason (002). **AuditLog** gains Category (Change, Security, SignIn) and Ip; AdminUserId, EntityId and ChangesJson are optional; SignIn entries are deleted after 12 months, the rest are kept (002). **RefreshToken** has only AdminUserId until 010 adds CustomerId.
- **SecuritySettings** — Id (always 1), RequireTwoFactorForAdmins, UpdatedAt (002).
- **CustomerAddress** gains RecipientName, RecipientPhoneE164, Notes. Customer gains BlockedReason, DeletedAt (010).
- **Review** gains DisplayNameAr/En, InternalNote, Ip (013). **ContactMessage** gains Type, OrderNumber, IsRead, InternalNote, CustomerId, EmailAttempts (014).
- **OutboxMessage** — Id, Type, PayloadJson, OccurredAt, ProcessedAt?, Attempts, Error? (011).
- **NotificationLog**, **BackInStockSubscription** (016). **NewsletterSubscriber** (005). **SearchSynonym**, **ProductSearchTrigram** (008).
- Extra indexes: Coupon (Code) unique · CouponRedemption (CouponId, CustomerId, ReversedAt) · Order (IdempotencyKey) unique.
