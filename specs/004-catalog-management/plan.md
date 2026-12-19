# Implementation Plan: Catalogue management (dashboard)

**Branch**: `004-catalog-management` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
Catalogue aggregates in Domain (Category, Product with Variants/Images as children), lookups, admin CRUD + ordering endpoints, image pipeline (SkiaSharp → WebP sizes → R2), stock movements ledger, search-text builder hook (used by 008), and the dashboard catalogue screens (category tree, product editor with variant matrix, sortable lists).

## Technical Context
**Primary Dependencies**: EF Core 11, SkiaSharp, AWSSDK.S3 (R2), dnd-kit (sortable + tree), TanStack Table, React Hook Form + Zod, Tiptap (descriptions)
**Storage**: SQL Server; R2 bucket `dk-media` (`products/{productId}/{imageId}-{w}.webp`); Redis tags `catalog`, `category:{id}`, `product:{id}`, `best-sellers`, `home`
**Performance Goals**: reorder 100 items < 1 s; product editor load < 500 ms

## Constitution Check
I (invariants in Product aggregate: publish rules, variant uniqueness, stock never negative) ✓ · VII (stock ledger) ✓ · IX (tag invalidation) ✓ · XI ✓

## Project Structure
```text
backend/src/
├── Domain/Catalog/
│   ├── Category.cs (Reparent, Activate, rules: depth ≤ 2)
│   ├── Product.cs (aggregate root: SetPrice, SetVariants, AddImage, ReorderImages, Publish, MarkBestSeller, AdjustStock → StockMovement)
│   ├── ProductVariant.cs, ProductImage.cs, StockMovement.cs, SlugRedirect.cs
│   ├── Lookups/ ProductType, AgeGroup, Color, Size, SizeGroup, Tag, Material, Occasion, Season, Fit, SizeGuide
│   └── Services/ SkuGenerator, SlugService, SearchTextBuilder (Arabic normalisation, shared with 008)
├── Application/Catalog/
│   ├── Categories/ Create, Update, Delete, Reorder (tree), List (admin tree), GetPublicTree
│   ├── Products/ Create, Update, Publish, Archive, Delete, Duplicate, BulkUpdate, GetForEdit, ListAdmin
│   ├── Variants/ SaveMatrix, AdjustStock, ListLowStock, GetStockHistory
│   ├── Images/ Upload, Reorder, Update (alt, colour), Delete
│   ├── Ordering/ ReorderCategoryProducts, ReorderBestSellers, SetBestSeller
│   └── Lookups/ generic CRUD handlers per lookup
├── Infrastructure/Storage/ ImageProcessor gains a product profile (WebP 480/960/1200/1600 + 16 px LQIP; SkiaSharp has no AVIF encoder)
└── Api/Endpoints/Admin/ CategoriesEndpoints, ProductsEndpoints, LookupsEndpoints, StockEndpoints
frontend/apps/dashboard/app/[locale]/(admin)/catalog/
├── categories/ (sortable tree)  products/ (list, new, [id]/edit)  products/[id]/stock/
├── arrange/[categoryId]/ (sortable grid)  best-sellers/ (sortable grid)
└── lookups/{types,age-groups,colors,sizes,tags,materials,occasions,seasons,fits,size-guides}/
```

## Data model (changes vs docs/05-data-model.md)
No per-variant price (clarified 2026-12-19): `PriceOverride` is removed from ProductVariant; docs/05 and the 008 plan are updated to match.

| Table | Columns |
|---|---|
| Category | Id, ParentId?, NameAr/En, Slug unique, DescriptionAr/En?, ImageUrl?, BannerImageUrl?, DisplayOrder, ShowOnHome, HomeProductsCount=8, IsActive, IsDeleted, SeoTitleAr/En?, SeoDescriptionAr/En? |
| Product | Id, CategoryId, ProductTypeId, AgeGroupId, NameAr/En, Slug unique, ShortDescriptionAr/En?, DescriptionHtmlAr/En, Price, CompareAtPrice?, CostPrice?, Status (Draft/Active/Archived), PublishedAt?, NewUntil?, IsBestSeller, BestSellerOrder?, DisplayOrder, MaterialId?, FitId?, SeasonId?, CareAr/En?, ModelInfoAr/En?, VideoUrl?, WeightGrams?, SearchKeywordsAr/En?, SearchText (normalised, computed in app), RatingAverage, RatingCount, SoldCount, SeoTitleAr/En?, SeoDescriptionAr/En?, IsDeleted, RowVersion |
| ProductVariant | Id, ProductId, ColorId?, SizeId?, Sku unique, StockQuantity (CHECK ≥ 0), IsActive, RowVersion · unique (ProductId, ColorId, SizeId) |
| ProductImage | Id, ProductId, ColorId?, StorageKey, Url, Width, Height, Lqip, AltAr/En, DisplayOrder |
| ProductTag | ProductId, TagId · ProductOccasion | ProductId, OccasionId |
| AgeGroup | Id, NameAr/En, Slug, MinAge?, MaxAge?, DisplayOrder |
| ProductType / Tag / Material / Occasion / Season / Fit | Id, NameAr/En, Slug, DisplayOrder, IsActive |
| Color | Id, NameAr/En, Hex, Slug, DisplayOrder, IsActive |
| Size | Id, Code, SizeGroup, DisplayOrder, IsActive |
| SizeGuide | Id, CategoryId?, ProductTypeId?, TitleAr/En, TableJson (rows × columns, ar/en headers), NotesAr/En? |
| StockMovement | Id bigint, VariantId, Change int, QuantityAfter int, Reason (Restock, Damage, Correction, Return, Order, OrderCancel), OrderId?, AdminUserId?, Note?, CreatedAt |
| SlugRedirect | Id, EntityType, OldSlug unique per type, EntityId |

Indexes: Product (CategoryId, Status, DisplayOrder) · (IsBestSeller, BestSellerOrder) · (Price) · (PublishedAt) · (SoldCount) · (RatingAverage) · full-text on SearchText (008).

## Contracts (`/api/v1/admin`)
- Categories: `GET /categories` (tree) · `POST` · `GET/PUT/DELETE /categories/{id}` · `PUT /categories/order` `[{ id, parentId, displayOrder }]`
- Products: `GET /products?q&categoryId&status&isBestSeller&stock=(low|out)&sort&page` · `POST /products` · `GET/PUT/DELETE /products/{id}` (PUT carries `rowVersion`; 409 `CONCURRENCY_CONFLICT`) · `POST /products/{id}/publish` · `POST /products/{id}/archive` · `POST /products/{id}/duplicate` · `POST /products/bulk` `{ ids, action: activate|deactivate|move|bestSeller, value }`
- Variants: `PUT /products/{id}/variants` `{ rowVersion, colorIds, sizeIds, rows:[{ colorId, sizeId, sku?, stockQuantity, isActive }] }` (409 `CONCURRENCY_CONFLICT`) · `POST /variants/{id}/stock-adjust` `{ change, reason, note }` · `GET /variants/{id}/stock-history` · `GET /stock/low?page&pageSize` (paged)
- Images: `POST /products/{id}/images` (multipart, many) · `PATCH /products/{id}/images/{imageId}` `{ altAr, altEn, colorId }` · `PUT /products/{id}/images/order` `{ rowVersion, ids }` (409 `CONCURRENCY_CONFLICT`) · `DELETE /products/{id}/images/{imageId}`
- Ordering: `GET/PUT /categories/{id}/products/order` · `GET/PUT /best-sellers/order` · `PATCH /products/{id}/best-seller` `{ isBestSeller }`
- Lookups: `GET/POST/PUT/DELETE /lookups/{kind}[/{id}]` + `PUT /lookups/{kind}/order` (kind ∈ product-types, age-groups, colors, sizes, tags, materials, occasions, seasons, fits) · CRUD `/size-guides`

Error codes: `SLUG_TAKEN`, `CATEGORY_DEPTH_EXCEEDED`, `CATEGORY_HAS_PRODUCTS`, `PRODUCT_NOT_PUBLISHABLE` (with `missing[]`), `COMPARE_PRICE_INVALID`, `SKU_TAKEN`, `STOCK_NEGATIVE`, `LOOKUP_IN_USE`, `CONCURRENCY_CONFLICT`, `IMAGE_INVALID`.

## Key design points
- **Ordering**: `DisplayOrder` integers rewritten 1..n for the whole list on each reorder (lists are small); single `UPDATE ... FROM OPENJSON` via `ExecuteUpdate` in a transaction.
- **Best sellers**: `MarkBestSeller(true)` sets `BestSellerOrder = max+1`; false sets null.
- **Variant matrix save**: diff existing vs submitted; a removed variant that ever had a stock movement is deactivated (its stock moved to 0 by a `Correction`), because movements point to it; one that never had stock is deleted; stock changes go through `AdjustStock` so the ledger stays complete (reason `Correction`).
- **SKU**: `DK-{productId}-{colorSlug3}-{sizeCode}` when empty.
- **Images**: upload → validate magic bytes → SkiaSharp (the 003 `ImageProcessor`) → WebP at 480/960/1200/1600 (never enlarged) + 16 px LQIP base64 → R2 → row. No AVIF output: SkiaSharp cannot encode it; AVIF input is refused with `IMAGE_INVALID`: SkiaSharp 4.159 cannot decode it either (T003, 2026-12-19, `AvifDecodeTests`; checked on macOS and Linux). Delete removes objects in a background job.
- **Cache**: product write → tags `product:{id}`, `category:{catId}`, `catalog`, plus `best-sellers`/`home` when relevant; revalidate storefront tags with the same names. A category write clears `catalog` and `category:{id}`; storefront pages of a child category and of products carry their parent category's tag as well (005–007), so turning off a parent clears them too. Uploads accept `catalog.write` or `settings.write`.
- **Visibility** (clarified 2026-12-19): shoppers see a product only when it is Active and its category and parent are active; 004 exposes this as one reusable query filter for 005–008 and adds no public endpoints. Deactivate = Archive; bulk actions return `{ updated[], skipped[{ id, code, missing[] }] }`. `PublishedAt` is set by the system on first publish (no scheduling).
- **Sanitising**: `DescriptionHtmlAr/En` pass `IHtmlSanitizer` (the 003 adapter) on every save; nothing unsanitised is stored.
- **SearchText** rebuilt on every product save and, for the affected products, whenever a tag, colour, material or category is renamed, by `SearchTextBuilder` (normaliser described in 008).

## Dashboard UX
- Product editor: two-column on desktop (main fields | status, category, best seller, organisation), sticky save bar with draft/publish, unsaved-changes guard, language tabs per field group (AR | EN) with completeness dots.
- Variant matrix: pick colours (swatches) + sizes (chips) → grid table with quantity steppers, SKU; "set all to N" helper.
- Image manager: dropzone, sortable thumbnails, colour tag per image, alt text inline.
- Arrange views: sortable card grid with drag handles, keyboard reordering (dnd-kit sensors), "move to top/bottom" actions.

## Testing
- Domain: publish rules, depth ≤ 2, stock never negative, best-seller ordering, SKU uniqueness.
- Integration: reorder endpoints with mismatched ids → 409 `ORDER_OUT_OF_DATE` (the shared DisplayOrder rule from 003); concurrency 409; image upload rejects a renamed .exe.
- E2E (dashboard): create product with matrix and images → visible via public API.

## Complexity Tracking
| Deviation | Why | Simpler alternative rejected |
|---|---|---|
| Lookup lists (`GET /lookups/{kind}`), the category tree and the ordering lists (`GET /categories/{id}/products/order`, `GET /best-sellers/order`) return the whole list, not `{ items, page, pageSize, total }` (principle II) | They are small, bounded lists that are always shown and dragged whole; paging would break drag-and-drop ordering. Same choice as 003's phones and governorates. | Paging them, which would need cross-page moves for reordering |
