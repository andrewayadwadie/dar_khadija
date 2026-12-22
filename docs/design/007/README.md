# Product page design record

Feature 007 has no Claude Design image. It uses the constitution V exception in [FR-011](../../../specs/007-product-detail/spec.md#requirements-mandatory). Build from the existing components, layout patterns and tokens in the [design system](../../03-design-system.md). Add the new parts to that document and the storefront gallery before using them on the page.

| Area | Reuse | New parts |
|---|---|---|
| Page frame and product info | Shop layout, Breadcrumbs, Price, Badge, Rating and FavoriteButton | |
| Product media | StoredImage, the 3:4 product-card frame and shared motion | Product gallery with thumbnails, colour-linked slides, video and a full-screen lightbox |
| Variant selection and bag | ColorSwatches, SizePicker, QuantityStepper, Button, Toast and the 006 fly-to-bag pattern | Sticky mobile add bar using the same price and Add to bag action |
| Product details | Tabs on desktop, Drawer for the size guide and Chip for localized tags | Mobile Accordion and a horizontally scrollable SizeGuideTable |
| Related products | The 005/006 product card and horizontal card row | |

## Clarifications

- The rating summary and structured data appear only from three reviews. The rating form and storage arrive in 013.
- Add to bag is the primary purchase action. Buy now arrives with checkout in 011.
- The quantity stepper stops at the disclosed low-stock count or at 10 for normal stock. The server checks the resulting bag line before every add.
- The Shipping tab holds a separate, optional plain-text return summary in each language. Each has a 300-character limit and can be cleared independently. The product page links to the full policy when published.

See the [feature clarifications](../../../specs/007-product-detail/spec.md#clarifications).

## Screenshot approval

T060 requires Andrew's approval of Arabic light screenshots on mobile and desktop at 0.5 scale. Include the size guide drawer, the lightbox and the sticky add bar. Andrew approved them on 22 Dec 2026.
