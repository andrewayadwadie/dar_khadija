# Quickstart: 004 Catalogue management

How to check this feature by hand, what production needs, and what was measured. The one-time setup of the machine is in `specs/001-foundation/quickstart.md`, and the settings that 003 added (image storage, the storefront webhook) are in `specs/003-site-settings-content/quickstart.md`.

## Run it

```bash
./scripts/dev.sh
```

- Dashboard: http://localhost:3001/ar/catalog/products (sign in as the Owner from `Seed:OwnerEmail`)
- Storefront: http://localhost:3000/ar. 004 adds no shop pages; the category, product and search pages come in 005 to 008. Here the storefront only receives the webhook.
- In development, pictures are stored in `backend/src/DarKhadija.Api/uploads` and served by the API at `/uploads`.

To start from a clean database, point `ConnectionStrings:Database` at a database that does not exist yet. The API creates it, applies the migrations and seeds the Owner. The `CatalogLookups` migration also adds starter lookups: 5 product types (dress, abaya, bag, shoes, accessory), 4 age groups, 10 colours, 15 sizes (7 for clothing, 7 for shoes, one size), 8 materials, 5 occasions, 4 seasons and 3 fits. There are no categories, products, tags or size guides.

## Manual check per story

Check in Arabic and light mode first, then English and dark mode. Check on a phone width (390 px) and on a desktop width.

### Before the stories: the lookups a product needs

A product needs a product type and an age group, and the matrix needs colours and sizes. On a clean database, open «خصائص المنتجات» and check that the starter lists are there: «فستان», «نساء», «أسود», «وردي», and the sizes S to XL in «ملابس». The steps below use them.

### US1: categories and their order (P1)

1. Open «الأقسام» → «قسم جديد». Write «فساتين / Dresses» with no slug and save. It appears in the tree with the slug `dresses`.
2. On the «فساتين» row press «إضافة قسم تحت فساتين» and add «فساتين سهرة / Evening dresses». It shows one level in. Add «عبايات / Abayas» as a main category.
3. Drag «عبايات» above «فساتين» by its handle and press «حفظ الترتيب». The bar says «حُفظ الترتيب». The same move works from the keyboard: focus the handle, press Space, use the arrows, and press Space again.
4. Try to drag a category under «فساتين سهرة». The tree does not offer a third level, and the API refuses one with `CATEGORY_DEPTH_EXCEEDED`.
5. Open «فساتين». Its delete button is off and the drawer says «في هذا القسم منتجات أو أقسام فرعية، فلا يمكن حذفه». `DELETE /api/v1/admin/categories/{id}` answers 409 `CATEGORY_HAS_PRODUCTS`.
6. Change the slug of «عبايات» and save. The form says «الرابط القديم سيظل يعمل ويوصل إلى هنا».

### US2: a product with variants and pictures (P1)

1. Open «المنتجات» → «منتج جديد». Write only the Arabic name and press «حفظ كمسودة». The draft is saved («حُفظت المسودة.»), and the page becomes its editor.
2. Choose Black and Rose and the sizes S, M and L. The matrix shows «٢ × ٣ = ٦», six rows with a quantity and a SKU each. Leave the SKUs empty and save: each gets `DK-{id}-{colour}-{size}`, such as `DK-12-BLA-M`. A quantity of 0 is out of stock for that row.
3. A product with no colour and no size, such as a bag, keeps one variant that holds its stock.
4. Set the price to 1,250 and the old price to 1,000, then save. It is refused with «السعر قبل الخصم لازم يكون أعلى من السعر».
5. Under «الصور», add six JPEG, PNG or WebP pictures in one go. Each shows its progress, then a blurred preview, then the picture. The first is marked «الغلاف» and the second «صورة التمرير». Drag one to another place, or focus «تغيير مكان الصورة» and use Space and the arrows; the order is saved with «حفظ التغييرات». Link a picture to a colour in its panel.
6. Add a picture over 10 MB and a GIF. The dashboard refuses them («الملف أكبر من ١٠ ميجا.» and «الصيغة غير مدعومة…»). A PDF renamed to `.jpg` passes the browser but the API refuses it by its first bytes (`IMAGE_INVALID`), and nothing is stored.
7. Press «نشر» with the English name empty. The product stays a draft, and «لم يُنشر المنتج» lists what is missing. Fill in both names and both descriptions, then publish. It becomes «منشور» with a publish date, and the storefront receives the tags `catalog`, `product:{id}` and `best-sellers` (saving also sends `category:{id}`; category listings carry `catalog`).
8. Paste a description from Word. Only what the store keeps stays, by the same rules as the pages of 003: headings, paragraphs, lists, bold, italics, links and our own pictures.
9. Open the same product in two tabs, save in one, then save in the other. The second is refused with «تغيّرت البيانات في نفس الوقت. أعيدي المحاولة.», and nothing is overwritten.
10. Change the product's slug. The old one is kept in `SlugRedirects` and leads to the product (the shop page that follows it is built in 007).

### US3: product order and best sellers (P1)

1. In «الأقسام», press «ترتيب المنتجات» on a category with several products. Drag the last one to the top, or use its «نقل … إلى الأول» button, then «حفظ الترتيب». `GET /api/v1/admin/categories/{id}/products/order` starts with it, and the line «حد صف الصفحة الرئيسية: أول {n}» shows which products the home row will show.
2. Mark a dress and a bag from two categories as best sellers, from the product list or the editor. «الأكثر مبيعاً» lists both, newest last, and they can be ordered together.
3. Remove one with its × button. It leaves the list but stays published.

### US4: lookups and size guides (P2)

1. In «خصائص المنتجات» → «الألوان», try to delete a colour that a product uses. You are told how many products use it, and only switching it off is offered.
2. Add a size twice with the same code in the same group. The second is refused (`SIZE_TAKEN`).
3. Open «جداول المقاسات», add a table for «فساتين» with columns for the bust, waist and hips and a row per size, and save. `GET /api/v1/admin/size-guides/find?categoryId={id}` returns it (the dress page that links to it is built in 007). A second table for the same category is refused (`SIZE_GUIDE_TAKEN`).

### US5: stock and its history (P2)

1. In the product list, open a product's «المخزون والحركة». Choose a variant with 3 pieces, press «تعديل المخزون», add 10 with the reason «توريد جديد», and save. It shows 13, and the history has a line with your name, +10 and 13 after.
2. Try to remove more pieces than there are. The form says how many are available, and the API refuses it (`STOCK_NEGATIVE`).
3. «مخزون منخفض» lists the offered variants with less stock than the threshold in «الشحن والمخزون» (5 by default), out of stock first. Restock one from there and it leaves the list.

### US6: the product list (P3)

1. Search «اميره» and «الاميرة». Both find «فستان الأميرة»: hamza, ta marbuta and «ال» do not matter. A SKU is found too.
2. Filter by category, «مسودة», «مخزون قليل» and «نفد». The filters stay in the address, so a reload keeps them.
3. Press «عمل نسخة» on a product. A draft copy opens, with its own slug and SKUs, no stock and no publish date; its pictures are copied, not shared.
4. Select three published products and press «إيقاف». All three become «مؤرشف» and keep their slug, stock and best-seller place.
5. Select two archived products, one without a picture, and press «تفعيل». One becomes «منشور» and the other is reported as skipped: «ناقص: صورة واحدة على الأقل».
6. Select products and use «نقل لقسم» and «الأكثر مبيعاً».

### Managers and the audit log

1. A Manager can do all of the above. An OrdersStaff sees the catalogue as «عرض فقط», with no save, add, delete, drag or upload controls, and gets 403 from every catalogue write.
2. The cost price is shown only in the product editor, to roles with `catalog.write`. No list contains it, and 004 has no public catalogue answer.
3. «سجل التغييرات» (Owner) names every catalogue change in both languages: prices with their currency, the status, size groups, «جديد حتى» as a date, size guide tables as «١٢ صفاً × ٦ أعمدة», and long descriptions cut.

## Production settings

Image storage is the one 003 set up. Product pictures use the same bucket, under `products/{productId}/`.

**API** (environment variables; `__` stands for `:`)

| Setting | Value |
|---|---|
| `Storage__Provider` | `R2` (default `Local`, which is for development only: the API then serves the folder at `/uploads`) |
| `Storage__PublicAddress` | The public https address of the bucket or its CDN, such as `https://images.darkhadija.com`. Pictures are stored under this address. |
| `Storage__R2__Endpoint` | `https://<account-id>.r2.cloudflarestorage.com` |
| `Storage__R2__Bucket`, `Storage__R2__AccessKey`, `Storage__R2__SecretKey` | From a Cloudflare R2 API token with object read and write on that bucket only (write includes deleting: removed pictures are deleted in the background). Keep the key in the host's secret store. |
| `Storefront__Address` | The storefront's origin, such as `https://darkhadija.com`. The webhook goes to `{Address}/api/revalidate`. |
| `Storefront__RevalidationSecret` | A random value of at least 32 bytes (`openssl rand -hex 32`), the same as the storefront's `REVALIDATION_SECRET`. |

**Storefront:** `IMAGES_ADDRESS` is the same as `Storage__PublicAddress`. It is read at build time for `next/image`, so rebuild after changing it. `REVALIDATION_SECRET` is the same as `Storefront__RevalidationSecret`. The storefront accepts the new tags `catalog`, `best-sellers`, `category:{id}` and `product:{id}`.

**Dashboard:** `API_PROXY_TARGET` is the API's origin. It is read at build time. The dashboard shows pictures from their stored address, so it needs no image setting of its own.

Each upload request takes up to 10 pictures of up to 10 MB each. The API accepts up to 101 MB on that route. If a proxy in front of the API limits request bodies, allow the same on `/api/v1/admin/products/*/images`.

## Measurements (T062, 20 Dec 2026)

Setup: a Linux container with 4 vCPUs (Intel Xeon, 2.1 GHz) and 15 GB of memory. The API was a Release build, using SQL Server 2025 and Redis 8 in Docker, on its own database. The storefront and the dashboard were production builds (`next start`). The client ran on the same machine.

**SC-002: reordering 100 products** (limit 1 s): `PUT /admin/categories/{id}/products/order` with 100 products, 20 runs.

| Case | Min | Median | p95 | Max |
|---|---|---|---|---|
| 100 products in a category | 40.2 ms | 46.1 ms | 50.6 ms | 50.9 ms |
| 20 best sellers | — | 31.6 ms | 36.9 ms | 210.5 ms |

The first run after a restart took up to 477 ms (the first database read and the first query plans). That is still under the limit.

**Admin catalogue reads, p95** (limit 300 ms): 200 requests per endpoint after 20 warm-up requests, then 10 at a time.

| Endpoint | Median | p95 | p95, 10 in parallel |
|---|---|---|---|
| `GET /products/{id}` (the editor, 2 × 4 matrix) | 7.8 ms | 9.7 ms | 22.5 ms |
| `GET /products?page=1` | 11.4 ms | 13.6 ms | 35.3 ms |
| `GET /products?q=dress` | 12.9 ms | 15.7 ms | 42.3 ms |
| `GET /products?stock=Low` | 12.2 ms | 16.1 ms | 37.6 ms |
| `GET /categories` | 6.2 ms | 7.0 ms | 17.6 ms |
| `GET /categories/{id}/products/order` (100 products) | 9.9 ms | 12.3 ms | 33.7 ms |
| `GET /best-sellers/order` | 7.8 ms | 8.9 ms | 28.3 ms |
| `GET /lookups/colors` | 28.2 ms | 31.3 ms | 68.2 ms |
| `GET /size-guides` | 3.9 ms | 4.8 ms | 18.3 ms |
| `GET /stock/low` | 9.3 ms | 11.2 ms | 28.9 ms |
| `GET /variants/{id}/stock-history` | 6.6 ms | 8.0 ms | 21.0 ms |

No request failed.

**Product editor load** (limit 500 ms): from navigation to the editor showing the product's data, in the browser, warm, 10 runs: min 284 ms, median 347 ms, max 367 ms.

**SC-003: a catalogue change reaches the storefront** (limit 10 s), with the webhook on and the real storefront answering 204. Timed from the start of the change (including the read before a `PUT`) to the storefront receiving the signed webhook. 10 runs each.

| Change | Min | Median | Max | Tags |
|---|---|---|---|---|
| Product saved (price) | 35.0 ms | 38.2 ms | 44.9 ms | `catalog`, `product:{id}`, `category:{id}`, `best-sellers` |
| Stock adjusted | 13.3 ms | 15.6 ms | 17.6 ms | `catalog`, `product:{id}`, `best-sellers` |
| Products reordered | 39.9 ms | 45.6 ms | 75.7 ms | `category:{id}`, `catalog` |
| Category hidden and shown | 33.9 ms | 36.3 ms | 45.1 ms | `catalog`, `category:{id}` |

004 has no shop pages yet, so this measures the webhook arriving, not a page changing. 005 to 007 build the pages that use these tags. With the webhook off, the storefront would wait for its 25-second refresh, up to about 50 s in all (see 003), which is more than 10 s. So in production the webhook must be on, and 005 should measure the page itself.

**SC-001: a full product in under 5 minutes.** A Playwright script in Arabic at 1440 × 900 created a draft (1.5 s), the 2 × 4 matrix (2.2 s), uploaded six PNG pictures of 2400 × 3000 px (done at 13.2 s) and published (14.4 s). Total **14.4 s**. The pass was driven by a script written by Claude, not by a person, so it shows only that the screens do not slow her down. Andrew, please time it yourself.

**SC-004: stock equals the sum of its movements.** Checked by tests, not measured: `backend/tests/DarKhadija.Domain.Tests/Catalog/StockTests.cs` and the integration tests `Catalog/StockTests.cs` and `Catalog/VariantMatrixTests.cs` compare each variant's stock with its movements after adjustments, matrix changes and retired variants.

## Security review (T063)

Run on 20 Dec 2026 over all of 004 (`e273cbf..HEAD`). It found no high-confidence vulnerabilities, and nothing was changed.

- **Authorization:** every catalogue route needs `catalog.read`, and every write also needs `catalog.write`, checked against the role stored in the database on each request. Uploads accept `catalog.write` or `settings.write`. The audit log needs `audit.read` (Owner only).
- **Uploads:**
  - at most 10 files of 10 MB each per request, with a request size limit
  - the type is read from the first bytes: JPEG, PNG or WebP only
  - each picture is decoded with a pixel limit and re-encoded to WebP with SkiaSharp
  - stored under a random name, `products/{id}/{guid}`, only after every file of the request has been processed
  - a duplicated product gets its own copies of the files, so deleting one never removes the other's pictures
- **Rich descriptions:** `DescriptionHtmlAr/En` pass `IHtmlSanitizer` (the 003 rules) on every save. The dashboard has no `dangerouslySetInnerHTML`, and pasted text is cleaned through `DOMParser`.
- **Cost price:** only in `GET /admin/products/{id}` for `catalog.write`, and in the Owner's audit log. Never in a list.
- **Bulk and reorder input:**
  - bulk actions take at most 200 ids
  - a reorder must name every item of the list exactly once, or it is refused with `ORDER_OUT_OF_DATE`
  - page sizes are bounded
  - SKU search escapes `%`, `_` and `[` before `LIKE`
  - picture and video addresses go through `WebAddress`
- **Concurrency:** product, matrix and picture-order writes carry the product's row version, so two admins cannot overwrite each other silently.

## Checked in Phase 9 (T064)

- `e2e/catalog-a11y.spec.ts` (new) creates its own catalogue through the API and checks, on every catalogue screen (categories, products, new product, editor, product stock, arrange, best sellers, low stock, the lookups, colours, sizes and size guides):
  - no axe problems at 1280 and 390 px, in Arabic and English, light and dark
  - no sideways scroll at any width from 320 to 1440 px
  - Tab moves through the editor with names and a visible ring
  - a picture moves by keyboard and the new order is saved
  - no layout shift (under 0.01) while a screen loads, at 390 and 1440 px, with and without reduced motion
- Fixed:
  - the editor's side column is now a named landmark
  - grids that could not shrink below their content now can: the editor, the variant matrix, the category tree and the size guides
  - screen-reader text no longer escapes the matrix and size-guide scroll boxes (the cause of a 276 px overflow at 320 px)
  - best-seller and picture cards wrap their buttons on a phone
  - the SKU on the selected variant card has enough contrast
  - the cover and hover marks are part of the picture buttons' names
  - the product list, arrange, low stock and lookups screens keep room for counts, leads and the category picker while they load; the arrange title stays on one line (layout shift scores were up to 0.28 before)
- All catalogue e2e specs (7 files, 18 tests) passed together against production builds, on a database with no other categories.

## Followed from a clean database (T066)

On 20 Dec 2026 the API was started on a database that did not exist yet, with the production builds of the dashboard.
- A script followed every step above that the API can show: 39 checks, all passed. They covered:
  - the starter lookups
  - slugs and the two-level limit
  - the six-row matrix with made SKUs, and a single variant for a bag
  - the old-price rule, six uploads, and a renamed PDF refused with nothing stored
  - publishing refused, then allowed; descriptions sanitised; a stale save refused
  - product order, an incomplete order refused, best sellers in order
  - a colour in use, a size guide found by its category and refused twice
  - 3 + 10 = 13 with its history line, a negative stock refused, the low-stock list
  - search by spelling and by SKU, a duplicate with its own pictures, bulk deactivate and activate with the skipped reason, and more than 200 ids refused
- The old slug of a renamed category was in `SlugRedirects`.
- The 7 catalogue e2e specs then ran on the same database: 17 of 18 passed. The one that failed is the mouse drag in `catalog-categories.spec.ts`: it fails whenever other categories already exist (the dragged category stays where it was), and it fails the same way on the build before Phase 9. It passes on a catalogue with no other categories. To do: make that test independent of the categories already there.
- Not checked here, because they need a person or another feature: the timed SC-001 pass by hand, the Manager and OrdersStaff accounts (covered by the integration tests), and the storefront pages (005 to 007).
