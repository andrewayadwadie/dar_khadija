# Implementation Plan: Site settings and editable content

**Branch**: `003-site-settings-content` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
Settings aggregate (single row) plus small child tables, admin CRUD endpoints, one cached public endpoint `GET /settings/public`, content pages with sanitised rich text, and a revalidation webhook to the storefront. Dashboard gets the Settings area with tabs; storefront gets footer, about, policy pages and contact info wiring.

## Technical Context
**Primary Dependencies**: HtmlSanitizer (Ganss.Xss) for rich text; Tiptap editor in dashboard (outputs HTML; JSON kept for editing); dnd-kit for ordering; `IFileStorage` (R2/S3 via AWSSDK.S3, local disk in dev) for images
**Storage**: SQL Server; Redis cache tag `settings`, `content:{key}`, `home`
**Testing**: unit (validators, sanitiser), integration (public endpoint shape, cache invalidation), E2E (footer updates)

## Constitution Check
II ✓ · IV (all text ar/en) ✓ · VIII (sanitise, validate) ✓ · IX (tag invalidation + revalidate webhook) ✓

## Project Structure
```text
backend/src/
├── Domain/Settings/ SiteSettings.cs, PhoneNumber.cs, SocialLink.cs, SocialPlatform.cs, ContentPage.cs, Governorate.cs, HomeSection.cs, HomeSectionType.cs
├── Application/Settings/ GetPublicSettings, GetAdminSettings, UpdateGeneralSettings, PhoneNumbers/*, SocialLinks/* (incl. Reorder), ContentPages/*, Governorates/*, HomeSections/* (Reorder, Update)
├── Application/Abstractions/ IFileStorage, IHtmlSanitizer, IStorefrontRevalidator
├── Infrastructure/Storage/ R2FileStorage, LocalFileStorage; Content/HtmlSanitizerAdapter; Revalidation/StorefrontRevalidator (HMAC-signed POST)
└── Api/Endpoints/ PublicSettingsEndpoints, Admin/SettingsEndpoints, Admin/UploadsEndpoints
frontend/apps/dashboard/app/[locale]/(admin)/settings/ contact/, social/, pages/[key]/, shipping/, announcement/, home-sections/, seo/, security/
frontend/apps/storefront/
├── app/[locale]/about/page.tsx, policies/[key]/page.tsx
├── app/api/revalidate/route.ts   # verifies HMAC, calls revalidateTag
└── components/footer/, whatsapp-fab/
```

## Data model
| Table | Columns |
|---|---|
| SiteSettings | Id=1, BrandEmail?, WhatsAppNumber?, AddressAr/En?, MapUrl?, WorkingHoursAr/En?, LowStockThreshold tinyint=5, FreeShippingThreshold decimal?, AnnouncementAr/En?, AnnouncementUrl?, AnnouncementActive, AnnouncementStartsAt?/EndsAt?, SeoTitleAr/En, SeoDescriptionAr/En, DefaultOgImageUrl?, RequireTwoFactorForAdmins, RowVersion |
| PhoneNumber | Id, LabelAr, LabelEn, NumberE164, IsWhatsApp, DisplayOrder |
| SocialLink | Id, Platform tinyint, Url, IsActive, DisplayOrder |
| ContentPage | Id, Key (about/returns/delivery/privacy/terms, unique), TitleAr/En, BodyHtmlAr/En, BodyJsonAr/En, HeroImageUrl?, SeoTitleAr/En?, SeoDescriptionAr/En?, PublishedAt? |
| Governorate | Id, NameAr, NameEn, ShippingFee, DeliveryDaysMin, DeliveryDaysMax, IsActive, DisplayOrder (seeded 27) |
| HomeSection | Id, Type tinyint, IsVisible, DisplayOrder, TitleAr/En?, SubtitleAr/En?, ConfigJson (typed per section via `HomeSectionConfig` discriminated records) |

## Contracts
Public: `GET /settings/public` → `{ brandName, whatsApp, phones[], address, mapUrl, workingHours, socialLinks[], announcement?, freeShippingThreshold?, lowStockThreshold, seoDefaults }` (localised) · `GET /pages/{key}` · `GET /governorates`.

Admin (`/admin`, Owner write, Manager read): `GET/PUT /settings` · `GET/POST/PUT/DELETE /phones[/{id}]` + `PUT /phones/order` · `GET/POST/PUT/DELETE /social-links[/{id}]` + `PUT /social-links/order` · `GET/PUT /pages/{key}` · `GET/PUT /governorates[/{id}]` + `PUT /governorates/order` · `GET/PUT /home-sections` (full ordered list) · `POST /uploads/images` (multipart → `{ url, width, height }`, WebP variants).

Reorder payload everywhere: `[{ id, displayOrder }]`, applied in one transaction; validation that the set of ids equals the existing set.

## Caching and revalidation
- `GetPublicSettings` uses HybridCache key `settings:public:{locale}`, tag `settings`, 1 h.
- Any settings write → `InvalidateTags("settings")` + `IStorefrontRevalidator.RevalidateAsync("settings")`, done in an outbox-style after-commit hook (domain event `SettingsChanged`) so failures never roll back the save; retried with Polly.
- Storefront fetches with `next: { tags: ['settings'] }`, `'use cache'` with `cacheTag('settings')`.

## Storefront UI
- Footer (surface-inverse): logo, short about, link columns (shop, help, policies), contact (phones LTR in `<bdi>`), social icons, language + theme switch; enters with Reveal.
- Floating WhatsApp button (inline-end bottom), hidden on checkout.
- About page: hero on surface-brand with pattern, sections from rich content, RevealLines for paragraphs.

## Testing
- Sanitiser removes `script`, event handlers, `javascript:` URLs.
- Reorder rejects missing/extra ids.
- Integration: update WhatsApp → `/settings/public` returns new value immediately (cache invalidated).

## Complexity Tracking
None.
