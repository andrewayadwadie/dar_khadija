# Implementation Plan: Site settings and editable content

**Branch**: `003-site-settings-content` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
Settings aggregate (single row) plus small child tables, admin CRUD endpoints, one cached public endpoint `GET /settings/public`, content pages with sanitised rich text, and a revalidation webhook to the storefront. Dashboard gets the Settings area with tabs; storefront gets footer, WhatsApp button, about and policy pages. The announcement bar and home sections are shown by 005, the contact page by 014; here they are covered by API tests.

## Technical Context
**Primary Dependencies**: HtmlSanitizer (Ganss.Xss) for rich text; Tiptap editor in dashboard (outputs HTML; JSON kept for editing); dnd-kit for ordering; `IFileStorage` (R2/S3 via AWSSDK.S3, local disk in dev) and SkiaSharp (resizing, WebP) for images
**Storage**: SQL Server; Redis cache tag `settings`, `content:{key}`, `home`
**Testing**: unit (validators, sanitiser), integration (public endpoint shape, cache invalidation), E2E (footer updates)

## Constitution Check
II ✓ · IV (all text ar/en) ✓ · VIII (sanitise, validate) ✓ · IX (tag invalidation + revalidate webhook) ✓

## Project Structure
```text
backend/src/
├── Domain/Settings/ SiteSettings.cs, StorePhone.cs (the PhoneNumber value object already exists), SocialLink.cs, SocialPlatform.cs, ContentPage.cs, Governorate.cs, HomeSection.cs, HomeSectionType.cs
├── Application/Settings/ GetPublicSettings, GetAdminSettings, UpdateContact, UpdateShipping, UpdateAnnouncement, UpdateSeo, Contact/* (UpdateContact with phones and social links), ContentPages/*, Governorates/*, HomeSections/* (Reorder, Update)
├── Application/Abstractions/ IFileStorage, IHtmlSanitizer, IStorefrontRevalidator
├── Infrastructure/Storage/ R2FileStorage, LocalFileStorage; Content/HtmlSanitizerAdapter; Revalidation/StorefrontRevalidator (HMAC-signed POST)
└── Api/Endpoints/ PublicSettingsEndpoints, Admin/SettingsEndpoints, Admin/UploadsEndpoints
frontend/apps/dashboard/app/[locale]/(admin)/settings/store/ contact/, pages/, pages/[key]/, shipping/, announcement/, home-sections/, seo/   # the menu already opens /settings/store; contact holds phones and social links
frontend/apps/storefront/
├── app/[locale]/about/page.tsx, policies/[key]/page.tsx
├── app/api/revalidate/route.ts   # verifies HMAC, calls revalidateTag
└── components/footer/, whatsapp-fab/
```

## Data model
| Table | Columns |
|---|---|
| SiteSettings | Id=1, BrandEmail?, AddressAr/En?, MapUrl?, WorkingHoursAr/En?, LowStockThreshold tinyint=5 (1 to 50), FreeShippingThreshold decimal? (above 0), AnnouncementAr/En?, AnnouncementUrl?, AnnouncementActive, AnnouncementStartsAt?/EndsAt?, SeoTitleAr/En, SeoDescriptionAr/En, DefaultOgImageUrl?, ContactSavedAt?, ContactSavedById?, ShippingSavedAt?, ShippingSavedById?, SeoSavedAt?, SeoSavedById?, ContactVersion, ShippingVersion, AnnouncementVersion, SeoVersion (int; a save locks the row, then checks and raises only its own tab's version. Not EF concurrency tokens, because EF would check all four on every save) |
| StorePhone | Id, LabelAr, LabelEn, NumberE164, IsWhatsApp, IsPrimaryWhatsApp (at most one, filtered unique index; requires IsWhatsApp), DisplayOrder |
| SocialLink | Id, Platform tinyint, Url, IsActive, DisplayOrder |
| ContentPage | Id, Key (about/returns/delivery/privacy/terms, unique), DraftSavedAt?, DraftSavedById?, PublishedAt?, PublishedById?, RowVersion; draft and published copies of: TitleAr/En?, BodyHtmlAr/En?, BodyJsonAr/En?, HeroImageUrl?, SeoTitleAr/En?, SeoDescriptionAr/En? (seeded 5, unpublished) |
| Governorate | Id, NameAr, NameEn, ShippingFee?, DeliveryDaysMin?, DeliveryDaysMax? (1 to 30, both or neither), IsActive, DisplayOrder (seeded 27, inactive, no fee; activation requires fee and days) |
| HomeSection | Id, Type tinyint, IsVisible, DisplayOrder, TitleAr/En?, SubtitleAr/En?, ConfigJson (typed per section via `HomeSectionConfig` discriminated records), RowVersion |

Limits, in characters and per language where there are two:

| Field | Limit |
|---|---|
| Brand email | 254 |
| Phone label | 50 |
| Address | 300 |
| Working hours | 200 |
| Web addresses | 2,048 |
| Announcement | 200 |
| SEO title / description | 70 / 200 |
| Page title | 150 |
| Page body, as cleaned HTML | 100,000 |
| Home section title / subtitle | 100 / 200 |
| Home section button text | 40 |

At most 10 phone numbers and 20 social links.

## Contracts
Public: `GET /settings/public` → `{ brandName, whatsApp, phones[], address, mapUrl, workingHours, socialLinks[], publishedPages[], announcement?, freeShippingThreshold?, lowStockThreshold, seoDefaults }` (localised) · `GET /pages/{key}` (published copy only, 404 if never published) · `GET /governorates` (active only) · `GET /home-sections` (visible only, in order; 005 builds `GET /home` with section data on top of it). `whatsApp` is the primary WhatsApp number, null when none.

Admin (`/admin`, Owner write, Manager read): `GET /settings` · `PUT /settings/contact` · `PUT /settings/shipping` · `PUT /settings/announcement` · `PUT /settings/seo` (one per tab, so a tab never overwrites another; each carries its own tab's version) · `GET /phones` · `GET /social-links` · `GET /pages` · `GET /pages/{key}` · `PUT /pages/{key}/draft` · `POST /pages/{key}/publish` · `GET /governorates` · `GET/PUT /home-sections` (full ordered list) · `POST /uploads/images` (multipart → `{ url, width, height }`, WebP variants).

`PUT /settings/contact` carries the contact details, the whole list of phones and the whole list of social links, in order: an entry without an id is added, one that is missing is deleted. All of it is saved under the tab's version, or nothing is. `GET /settings` also says who saved the tab last and when.

`PUT /settings/shipping` carries both thresholds and every governorate (fee, delivery days, active), in the order shoppers see, under the shipping tab's version: all of it or nothing, as the design has one save for the whole tab (decided by Andrew on 2026-12-17). Selecting rows and setting a shared fee fills the form; the save then names each refused governorate by its place in the list. A missing or unknown governorate, or one named twice, is refused.

`PUT /home-sections` carries each section's row version. If any is old, nothing is saved.

## Caching and revalidation
- `GetPublicSettings` uses HybridCache key `settings:public:{locale}`, tag `settings`, 1 h.
- Any settings write → `InvalidateTags("settings")` + `IStorefrontRevalidator.RevalidateAsync("settings")`, done after the transaction commits, by a command decorator that reads the tags a command declares (nothing dispatches domain events yet), so failures never roll back the save. The API cache is cleared before the response; the webhook is queued and retried in the background.
- Tags cleared by each write:

  | Write | Tags |
  |---|---|
  | Contact, phones, social links, shipping, announcement, SEO, governorates | `settings` |
  | Publish a page | `content:{key}`, `settings` (for `publishedPages`) |
  | Home sections | `home` |
  | Save a draft, upload an image | none |

- Storefront fetches with `next: { tags: ['settings'], revalidate: 60 }`, so a lost webhook still meets FR-010.
- Announcement dates are checked when the answer is read, not when it is cached.
- Governorates (27), home sections (7) and the settings row are inserted by the migration: `IDataSeeder` runs only in development.

## Storefront UI
- Footer (surface-inverse): logo, short about, link columns (shop, help, policies), contact (phones LTR in `<bdi>`), social icons, language + theme switch; enters with Reveal.
- Floating WhatsApp button (inline-end bottom), hidden on checkout.
- About page: hero on surface-brand with pattern, sections from rich content, each entering with Reveal (cards with Stagger).

## Testing
- Sanitiser removes `script`, event handlers, `javascript:` URLs.
- Reorder rejects missing/extra ids; the contact tab rejects an id that is not its own.
- Pages: saving a draft leaves `/pages/{key}` unchanged; publishing needs both languages; never published → 404 and absent from `publishedPages`.
- Governorates: activation without fee or days is rejected; fee 0 is accepted.
- Phones: choosing a new primary moves the mark; a number that is not WhatsApp cannot be primary.
- Integration: update the primary WhatsApp number → `/settings/public` returns new value immediately (cache invalidated).

## Complexity Tracking
| Principle | Exception | Why | Simpler alternative rejected |
|---|---|---|---|
| II (lists are paged) | Governorates, pages, phones, social links and home sections are returned whole | They are short, bounded lists (27, 5, up to 10, up to 20, 7), and reordering needs every id | Standard paging: reordering would have to load every page first |
