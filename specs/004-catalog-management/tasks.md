# Tasks: Catalogue management (dashboard)

**Input**: Design documents from `specs/004-catalog-management/`

**Prerequisites**: plan.md, spec.md. This feature has no separate research.md, data-model.md or contracts/; "plan.md, Data model", "plan.md, Contracts" and so on mean the sections of plan.md.

**Tests**: Included. Constitution principle X requires them. Write each story's tests first and see them fail before implementing.

**Organization**: Tasks are grouped by user story so each story can be built and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story the task belongs to
- Paths are relative to the repository root. `CATALOG` means `frontend/apps/dashboard/app/[locale]/(admin)/catalog`. Backend code goes in `backend/src/DarKhadija.{Domain,Application,Infrastructure,Api}/Catalog/` (Api: `Endpoints/Admin/`), tests in `backend/tests/DarKhadija.{Domain.Tests,Api.IntegrationTests}/Catalog/`.
- Every screen task: Arabic and English messages in `frontend/packages/i18n/src/messages/`, semantic tokens, logical CSS, one primary button, motion through `@dar-khadija/motion`, API error codes translated, Arabic light checked first. Open only the light design of the screen being built. Without `catalog.write` (OrdersStaff) every screen is read-only: no save, upload, drag or delete, with a note that says why.
- Every task that maps admin routes: reads need `catalog.read` and writes need `catalog.write` (both exist since 002); add each route to the tables in `backend/tests/DarKhadija.Api.IntegrationTests/Admins/EndpointPolicyTests.cs` and `backend/tests/DarKhadija.Api.IntegrationTests/Auditing/WriteRoutesTests.cs`; then run `gen:api`.
- Every command that changes what shoppers see implements `IPublicChange` with the tags in plan.md (Key design points: Cache). 004 adds no public read endpoints (spec.md, Clarifications); its tests check the admin read-back, the tags cleared and the webhook sent.

---

## Phase 1: Setup

**Purpose**: designs checked, packages ready, image formats settled.

- [X] T001 Confirm approved light Arabic designs exist in `docs/design/004/`, with a `README.md` like the one in `docs/design/003/`, for the category tree with its edit drawer, product list with bulk bar, product editor (with variant matrix and image manager), arrange-in-category view, best sellers, lookups list and form, size guide editor, stock history with the adjust dialog, and the low-stock list (desktop and mobile); if any is missing, ask Andrew and block only the screen tasks listed under Dependencies
- [X] T002 [P] Add `@tanstack/react-table` to `frontend/pnpm-workspace.yaml` and `frontend/apps/dashboard/package.json`
- [X] T003 [P] Check whether the SkiaSharp build decodes AVIF with a small fixture in `backend/tests/DarKhadija.Api.IntegrationTests/Catalog/Fixtures/` and a test in `backend/tests/DarKhadija.Api.IntegrationTests/Catalog/AvifDecodeTests.cs`; record the result under Key design points: Images in `specs/004-catalog-management/plan.md`; if it does not decode, remove AVIF from FR-006 in `specs/004-catalog-management/spec.md` and refuse it with `IMAGE_INVALID`

---

## Phase 2: Foundational (blocks all user stories)

**Purpose**: slugs and redirects, cache tags, every lookup that the product form picks from, and the shared dashboard pieces.

### Backend

- [X] T004 [P] Write failing unit tests in `backend/tests/DarKhadija.Domain.Tests/Catalog/SlugRulesTests.cs`: a slug is made from the English name (Arabic name when English is empty) using the existing `Slug` value object; a taken slug gets `-2`, `-3`; a changed slug leaves a SlugRedirect from the old one; a redirect never points to itself and a chain collapses to the newest slug
- [X] T005 Implement SlugRules and SlugRedirect (plan.md, Data model: SlugRedirect) in `backend/src/DarKhadija.Domain/Catalog/`, and choosing a free slug plus recording old ones in `backend/src/DarKhadija.Application/Catalog/Slugs.cs` (FR-011); a redirect leads to the owner's id, so chains always end at the newest slug (depends on T004)
- [X] T006 [P] Add the catalogue tags `catalog`, `category:{id}`, `product:{id}` and `best-sellers` to CacheTags in `backend/src/DarKhadija.Application/Abstractions/IPublicChange.cs`, and accept them in `frontend/apps/storefront/lib/tags.ts`; write the failing cases first in `frontend/apps/storefront/app/api/revalidate/route.test.ts` (each new tag accepted, `category:` and `product:` with a non-id refused)
- [X] T007 [P] Write failing unit tests in `backend/tests/DarKhadija.Domain.Tests/Catalog/LookupTests.cs`: both names required; a colour needs a `#RRGGBB` swatch; a size code is unique within its size group; an age group's min age is not above its max; deactivate and activate; reorder needs exactly the existing ids
- [X] T008 Implement ProductType, AgeGroup, Color, Size with SizeGroup (clothing, shoes, bags, one size), Tag, Material, Occasion, Season and Fit in `backend/src/DarKhadija.Domain/Catalog/Lookups/` (plan.md, Data model) and CatalogErrors in `backend/src/DarKhadija.Domain/Catalog/CatalogErrors.cs` (plan.md, Contracts: error codes); add them to `backend/src/DarKhadija.Application/Abstractions/IAppDbContext.cs`, configure them in `backend/src/DarKhadija.Infrastructure/Persistence/Configurations/CatalogConfigurations.cs`, and create the `CatalogLookups` migration, which inserts the defaults: types and age groups from `specs/ROADMAP.md` decision 4, fits regular/loose/slim, occasions everyday/evening/wedding/Ramadan and Eid/work, four seasons, sizes XS–3XL, shoes 36–42 and "one size", and basic colours (depends on T007)
- [X] T009 Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Catalog/LookupsTests.cs`: list, create, update, activate/deactivate and reorder for every kind in plan.md (Contracts: Lookups); an unknown kind gives 404; a repeated slug gives `SLUG_TAKEN`; OrdersStaff can read and gets 403 on writes; a Manager can write; each write leaves an audit entry and clears the `catalog` tag; values over the limits are refused and name the field (depends on T008)
- [X] T010 Implement the shared lookup handlers (List, Create, Update with `isActive`, Reorder; sizes are reordered one group at a time) in `backend/src/DarKhadija.Application/Catalog/Lookups/` and map `GET/POST/PUT /admin/lookups/{kind}[/{id}]` and `PUT /admin/lookups/{kind}/order` in `backend/src/DarKhadija.Api/Endpoints/Admin/LookupsEndpoints.cs`; lists return the whole list (plan.md, Complexity Tracking); DELETE comes in US4 (depends on T005, T006, T009)

### Frontend

- [X] T011 Add a Catalogue section (categories, products, best sellers, lookups, low stock) under `/catalog/` for `catalog.read` to `frontend/apps/dashboard/lib/navigation.ts`, with `CATALOG/layout.tsx` and WriteAccess in `frontend/apps/dashboard/lib/write-access.tsx` (the 003 settings read-only context, made shared) that drives the read-only mode; write failing tests first in `frontend/apps/dashboard/lib/write-access.test.tsx`
- [X] T012 [P] Build BilingualFields (AR | EN tabs per field group with completeness dots, writing direction by content language) in `frontend/apps/dashboard/components/BilingualFields.tsx`; write failing tests first in `frontend/apps/dashboard/components/BilingualFields.test.tsx`: tab switching by keyboard, a dot for each empty required field, direction per language (depends on T001)
- [X] T013 [P] Build DataTable on TanStack Table (sorting, paging in the API's `{ items, page, pageSize, total }` shape, row selection, loading, empty and error states, Arabic-Indic digits in Arabic) in `frontend/apps/dashboard/components/DataTable.tsx`; write failing tests first in `frontend/apps/dashboard/components/DataTable.test.tsx` (depends on T001, T002)

**Checkpoint**: lookups exist and can be managed through the API; a test change clears the new tags on the storefront.

---

## Phase 3: User Story 1 - Manager creates categories and orders them (Priority: P1) 🎯 MVP

**Goal**: a two-level category tree with images, home flags and drag-and-drop order.

**Independent Test**: create "فساتين" and its child "فساتين سهرة", drag "عبايات" above "فساتين", see the new order in the admin tree, and check that the `catalog` tag is cleared and the webhook sent.

### Tests for User Story 1

- [X] T014 [P] [US1] Write failing unit tests in `backend/tests/DarKhadija.Domain.Tests/Catalog/CategoryTests.cs`: a child of a child is refused, and so is moving a category that has children under another (`CATEGORY_DEPTH_EXCEEDED`); a category can't be its own parent; both names required; the home product count is 4 to 24, default 8; a slug change leaves a redirect
- [X] T015 [P] [US1] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Catalog/CategoriesTests.cs`: create makes a unique slug that can be edited, and a taken one gives `SLUG_TAKEN`; the tree comes back in order; `PUT /categories/order` with a missing, extra or repeated id gives 409 `ORDER_OUT_OF_DATE` (the shared DisplayOrder rule) and saves nothing; moving under another parent is saved; deleting a category with children gives `CATEGORY_HAS_PRODUCTS`; delete is soft; each write clears `catalog` and `category:{id}`, sends the webhook and leaves an audit entry; OrdersStaff gets 403 on writes; values over the limits are refused and name the field

### Implementation for User Story 1

- [X] T016 [US1] Implement Category (Reparent, Rename, SetActive, SoftDelete; depth ≤ 2) in `backend/src/DarKhadija.Domain/Catalog/Category.cs` (plan.md, Data model: Category), configure it, and create the `Categories` migration (depends on T005, T014)
- [X] T017 [US1] Implement Create, Update, SetActive, Delete, Reorder (whole tree, `DisplayOrder` rewritten 1..n per parent in one statement; plan.md, Key design points: Ordering) and ListAdminTree in `backend/src/DarKhadija.Application/Catalog/Categories/` (depends on T015, T016)
- [X] T018 [US1] Map the category routes (plan.md, Contracts: Categories) in `backend/src/DarKhadija.Api/Endpoints/Admin/CategoriesEndpoints.cs`, and let `POST /admin/uploads/images` in `backend/src/DarKhadija.Api/Endpoints/Admin/UploadsEndpoints.cs` accept `catalog.write` as well as `settings.write` (update its policy row and `UploadTests.cs`) (depends on T017)
- [X] T019 [P] [US1] Build SortableTree (two levels, drag to reorder or into a parent, a third level refused with a message, keyboard moves and screen-reader announcements in both languages) in `frontend/apps/dashboard/components/SortableTree.tsx`, reusing the sensors of `SortableList.tsx`; write failing tests first in `frontend/apps/dashboard/components/SortableTree.test.tsx` (depends on T001)
- [X] T020 [US1] Build the categories screen in `CATALOG/categories/`: the tree with active and home marks, a drawer to create and edit (BilingualFields, slug, ImageField for image and banner, parent, show on home, home product count, SEO), deactivate, and delete that explains `CATEGORY_HAS_PRODUCTS` and offers to deactivate instead (depends on T011, T012, T018, T019)
- [X] T021 [US1] Write `frontend/e2e/catalog-categories.spec.ts` against the real API: create a parent and a child, reorder by mouse and by keyboard, refuse a third level, deactivate, and refuse deleting a parent; include it in the one-worker project of `frontend/playwright.config.ts` (depends on T020)

**Checkpoint**: the category tree is run from the dashboard. Stop and check it on its own.

---

## Phase 4: User Story 2 - Manager adds a product with variants and images (Priority: P1)

**Goal**: a full product with bilingual fields, a colour × size stock matrix, images per colour, draft and publish.

**Independent Test**: create a dress in 2 colours × 3 sizes with 6 images, publish, read it back through the admin product endpoint as Active with the right stock per variant, and check that `product:{id}`, `category:{id}` and `catalog` are cleared and the webhook sent.

### Tests for User Story 2

- [X] T022 [P] [US2] Write failing unit tests in `backend/tests/DarKhadija.Domain.Tests/Catalog/ProductTests.cs`: a compare-at price at or below the price gives `COMPARE_PRICE_INVALID`; a draft may be incomplete; publishing needs both names and both full descriptions (FR-010), a price above 0, at least one image and one active variant, and `PRODUCT_NOT_PUBLISHABLE` lists every missing item (FR-010); `PublishedAt` is set on the first publish only and kept on re-activation (FR-004); no colours and no sizes gives one default variant; selecting 2 colours × 3 sizes gives 6 variants with generated SKUs (plan.md, Key design points: SKU); a removed variant that ever had stock is deactivated with its stock moved to 0 by a Correction, and one that never had stock is deleted; every stock change in the matrix leaves a StockMovement; stock is never negative; an image can be linked only to one of the product's colours; the first image is the cover and the second the hover image
- [X] T023 [P] [US2] Write failing unit tests in `backend/tests/DarKhadija.Domain.Tests/Catalog/SearchTextBuilderTests.cs` for the normaliser in `specs/008-search-filters-sort/plan.md`: alef forms, taa marbuta, alef maqsura, diacritics and tatweel are folded, Latin is lower-cased, and the fields listed there are combined
- [X] T024 [P] [US2] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Catalog/ProductsTests.cs`: an incomplete draft is saved; publish without English names gives `PRODUCT_NOT_PUBLISHABLE` with `missing[]`; publish makes it Active and clears the tags above; a PUT with an old `rowVersion` gives 409 `CONCURRENCY_CONFLICT` and saves nothing; a slug change leaves a redirect; a SKU used by another product gives `SKU_TAKEN`; delete is soft; a category with a product can't be deleted (`CATEGORY_HAS_PRODUCTS`); a description with a `<script>`, an event handler or a `javascript:` link is saved without them; the cost price is only in answers to admins with `catalog.write`, so OrdersStaff never see it (FR-004); renaming a tag, colour, material or category updates the search text of its products; OrdersStaff gets 403 on writes; values over the limits are refused and name the field
- [X] T025 [P] [US2] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Catalog/VariantMatrixTests.cs`: 2 colours × 3 sizes give 6 rows; a quantity of 0 is out of stock; a product without options keeps one default variant; removing a variant with stock deactivates it; a save with an old product `rowVersion` gives 409 `CONCURRENCY_CONFLICT` and changes nothing (FR-012); the stock of every variant equals the sum of its movements after each save (SC-004)
- [X] T026 [P] [US2] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Catalog/ProductImagesTests.cs`: several JPEG, PNG and WebP files up to 10 MB are accepted in one call; an AVIF (refused per T003), a renamed `.exe`, an SVG and an 11 MB file give `IMAGE_INVALID` with the allowed formats and size; the result is WebP at the plan's widths with an LQIP and no EXIF; reorder with a wrong id set gives 409 `ORDER_OUT_OF_DATE`, and with an old product `rowVersion` 409 `CONCURRENCY_CONFLICT`; alt text and colour are saved; delete removes the row now and the stored files in the background (depends on T003)
- [X] T027 [P] [US2] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Catalog/ShopperVisibilityTests.cs` (FR-001a): only Active products whose category and parent are active pass; deactivating a parent hides its child's products; Archived, Draft and deleted products never pass

### Implementation for User Story 2

- [X] T028 [US2] Implement Product (aggregate root: SetPrice, SetVariants, AddImage, ReorderImages, Publish, Archive, AdjustStock), ProductVariant, ProductImage, StockMovement, ProductTag, ProductOccasion and SkuGenerator in `backend/src/DarKhadija.Domain/Catalog/` (plan.md, Data model: Product, ProductVariant, ProductImage, StockMovement; no per-variant price), configure them with the CHECK, row versions and indexes from plan.md, and create the `Products` migration (depends on T008, T016, T022)
- [X] T029 [US2] Implement SearchTextBuilder in `backend/src/DarKhadija.Domain/Catalog/Services/SearchTextBuilder.cs` (depends on T023)
- [X] T030 [US2] Add a product profile to `backend/src/DarKhadija.Infrastructure/Storage/ImageProcessor.cs` (plan.md, Key design points: Images) with storage keys `products/{productId}/{imageId}-{w}.webp`, and a background service that deletes stored files of removed images in `backend/src/DarKhadija.Infrastructure/Storage/ImageCleanupService.cs` (depends on T026)
- [X] T031 [US2] Implement Create, Update, Publish, Archive, Delete and GetForEdit in `backend/src/DarKhadija.Application/Catalog/Products/`, SaveMatrix in `backend/src/DarKhadija.Application/Catalog/Variants/` (stock changes through AdjustStock with reason Correction), and Upload, Reorder, Update and Delete in `backend/src/DarKhadija.Application/Catalog/Images/`; sanitise both descriptions with IHtmlSanitizer on every save (plan.md, Key design points: Sanitising); rebuild SearchText on every save, and for the affected products when the lookup update handler (T010) or category update handler (T017) renames a tag, colour, material or category; the matrix and image-order saves check the product's row version; the cost price is left out of answers for admins without `catalog.write`; a new product goes last in its category (depends on T024, T025, T028, T029, T030)
- [X] T032 [US2] Implement the shopper visibility filter for 005–008 in `backend/src/DarKhadija.Application/Catalog/ShopperVisibility.cs` (depends on T027, T028)
- [X] T033 [US2] Map the product, variant and image routes (plan.md, Contracts: Products, Variants, Images) in `backend/src/DarKhadija.Api/Endpoints/Admin/ProductsEndpoints.cs` (depends on T031)
- [X] T034 [P] [US2] Build VariantMatrix (colour swatches and size chips, then a grid with quantity steppers, SKU and active switch, "set all to N", zero shown as out of stock, a default row when nothing is picked) in `frontend/apps/dashboard/components/catalog/VariantMatrix.tsx`; write failing tests first in `frontend/apps/dashboard/components/catalog/VariantMatrix.test.tsx` (depends on T001)
- [X] T035 [P] [US2] Build ProductImageManager (drop zone, several uploads with progress, sortable thumbnails marked cover and hover, colour tag, alt text in both languages, translated errors) in `frontend/apps/dashboard/components/catalog/ProductImageManager.tsx`; write failing tests first in `frontend/apps/dashboard/components/catalog/ProductImageManager.test.tsx` (depends on T001)
- [X] T036 [US2] Build the product editor in `CATALOG/products/new/` and `CATALOG/products/[id]/edit/` (plan.md, Dashboard UX): two columns on desktop, sticky save bar with "save draft" and "publish", unsaved-changes guard, BilingualFields, RichTextEditor for descriptions, pickers for every lookup and tags, read-only publish date, the list of what is missing when publishing is refused, and a conflict message with a reload option that keeps what she typed, for the form, the matrix and the image order (spec.md, Edge Cases); the cost price field is hidden without `catalog.write` (depends on T011, T012, T033, T034, T035)
- [X] T037 [US2] Write `frontend/e2e/catalog-product.spec.ts` against the real API: a dress with 2 colours × 3 sizes and 6 images, a refused publish without English, a publish, the admin read-back, and a conflict from a second tab (depends on T036)

**Checkpoint**: products can be created and published. Stop and check it on its own.

---

## Phase 5: User Story 3 - Manager orders products in a category and the best sellers (Priority: P1)

**Goal**: product order inside each category, and a best-sellers list from any category with its own order.

**Independent Test**: move the 15th of 20 products in "عبايات" to the top; flag a dress and a bag as best sellers and order them together; a newly flagged product lands last.

### Tests for User Story 3

- [X] T038 [P] [US3] Write failing unit tests in `backend/tests/DarKhadija.Domain.Tests/Catalog/OrderingTests.cs`: flagging sets the best-seller order to last, unflagging clears it; a product moved to another category goes last there; a reorder needs exactly the list's ids
- [X] T039 [P] [US3] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Catalog/OrderingTests.cs`: get and save the order of a category's products and of the best sellers; a missing, extra or repeated id gives 409 `ORDER_OUT_OF_DATE` and saves nothing; products from two categories share the best-sellers list; each save clears `category:{id}` or `best-sellers` and `home` and sends the webhook; saving the order of 100 products takes under 1 second (SC-002)

### Implementation for User Story 3

- [X] T040 [US3] Implement MarkBestSeller and the category move rule in `backend/src/DarKhadija.Domain/Catalog/Product.cs`, and ReorderCategoryProducts, ReorderBestSellers and SetBestSeller in `backend/src/DarKhadija.Application/Catalog/Ordering/` (plan.md, Key design points: Ordering, Best sellers) (depends on T028, T038, T039)
- [X] T041 [US3] Map the ordering routes (plan.md, Contracts: Ordering) in `backend/src/DarKhadija.Api/Endpoints/Admin/OrderingEndpoints.cs` (depends on T040)
- [X] T042 [P] [US3] Build SortableGrid (product cards with drag handles, keyboard moves, "move to top" and "move to bottom", announcements in both languages) in `frontend/apps/dashboard/components/SortableGrid.tsx`; write failing tests first in `frontend/apps/dashboard/components/SortableGrid.test.tsx` (depends on T001)
- [X] T043 [US3] Build `CATALOG/arrange/[categoryId]/` (opened from the categories screen) and `CATALOG/best-sellers/`, and add the best-seller checkbox to the product editor in `CATALOG/products/` (depends on T020, T036, T041, T042)
- [X] T044 [US3] Write `frontend/e2e/catalog-arrange.spec.ts` against the real API: move a product to the top of its category by mouse and by keyboard, flag products from two categories and order them, unflag one (depends on T043)

**Checkpoint**: the storefront features 005 and 006 have every order they need.

---

## Phase 6: User Story 4 - Manager manages lookups (Priority: P2)

**Goal**: dashboard screens for every lookup, safe deletes, and size guides.

**Independent Test**: try to delete a colour used by two products and be told "2 products"; deactivate it instead; attach a size guide to "Dresses" and read it back.

### Tests for User Story 4

- [X] T045 [P] [US4] Write failing unit tests in `backend/tests/DarKhadija.Domain.Tests/Catalog/SizeGuideTests.cs`: a guide belongs to a category or a product type, not both and not neither; the table has at least one row and one column, headers in both languages, and every row has a cell per column
- [X] T046 [P] [US4] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Catalog/LookupDeleteTests.cs` and `backend/tests/DarKhadija.Api.IntegrationTests/Catalog/SizeGuidesTests.cs`: deleting a lookup in use gives `LOOKUP_IN_USE` with the number of products; an unused one is deleted; a deactivated one stays on its products and leaves the pickers; size guide create, read, update and delete, and finding the guide for a category or type; values over the limits are refused and name the field

### Implementation for User Story 4

- [X] T047 [US4] Implement SizeGuide in `backend/src/DarKhadija.Domain/Catalog/Lookups/SizeGuide.cs` (plan.md, Data model: SizeGuide), create the `SizeGuides` migration, add Delete with the in-use count to `backend/src/DarKhadija.Application/Catalog/Lookups/`, and the size guide handlers to `backend/src/DarKhadija.Application/Catalog/SizeGuides/` (depends on T028, T045, T046)
- [X] T048 [US4] Map `DELETE /admin/lookups/{kind}/{id}` in `backend/src/DarKhadija.Api/Endpoints/Admin/LookupsEndpoints.cs` and the size guide routes in `backend/src/DarKhadija.Api/Endpoints/Admin/SizeGuidesEndpoints.cs` (depends on T047)
- [X] T049 [US4] Build `CATALOG/lookups/` with one screen per kind: DataTable, drag order, on/off, a form with BilingualFields (swatch picker for colours, size group for sizes, ages for age groups), and delete that explains `LOOKUP_IN_USE` and offers to deactivate (depends on T011, T012, T013, T048)
- [X] T050 [US4] Build the size guide editor in `CATALOG/lookups/size-guides/` (add and remove rows and columns, headers in both languages, attach to a category or a type, notes) (depends on T049)
- [X] T051 [US4] Write `frontend/e2e/catalog-lookups.spec.ts` against the real API: add a colour, reorder sizes, refuse deleting a used colour and deactivate it, create a size guide for a category (depends on T050)

**Checkpoint**: every list the product form uses is managed in the dashboard.

---

## Phase 7: User Story 5 - Manager adjusts stock and sees history (Priority: P2)

**Goal**: manual stock adjustments with a reason, the full history, and the low-stock list.

**Independent Test**: add 10 to a variant with 3 for "restock" and see 13 and a history line with her name; a change that would go below 0 is refused.

### Tests for User Story 5

- [x] T052 [P] [US5] Write failing unit tests in `backend/tests/DarKhadija.Domain.Tests/Catalog/StockTests.cs`: a change that makes stock negative gives `STOCK_NEGATIVE`; a change of 0 is refused; the movement records the quantity after; an admin can use only Restock, Damage, Correction and Return (Order and OrderCancel are for 011)
- [x] T053 [P] [US5] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Catalog/StockTests.cs`: adjust and see the new stock and a history line with the admin's name; two adjustments at the same time are both counted (row lock); the history lists every movement, newest first and paged; the low-stock list is paged, uses the threshold from site settings and includes zero stock; after a random series of matrix saves and adjustments every variant's stock equals the sum of its movements (SC-004); each adjustment clears `product:{id}`

### Implementation for User Story 5

- [x] T054 [US5] Implement AdjustStock (locked row, inside the transaction), GetStockHistory and ListLowStock (both paged) in `backend/src/DarKhadija.Application/Catalog/Variants/`, and map them (plan.md, Contracts: Variants) in `backend/src/DarKhadija.Api/Endpoints/Admin/StockEndpoints.cs` (depends on T028, T052, T053)
- [x] T055 [US5] Build `CATALOG/products/[id]/stock/` (variants with stock, history table, adjust dialog with reason and note) and `CATALOG/stock/low/` (low-stock list with quick adjust), and link the stock page from the product editor (depends on T013, T036, T054)
- [x] T056 [US5] Write `frontend/e2e/catalog-stock.spec.ts` against the real API: restock, a refused negative change, the history line, and the low-stock list (depends on T055)

**Checkpoint**: stock is managed and every change is recorded.

---

## Phase 8: User Story 6 - Manager works faster on the product list (Priority: P3)

**Goal**: search, filters, duplicate and bulk actions on the product list.

**Independent Test**: bulk-deactivate three Active products and see them Archived with their place kept; bulk-activate two, one without an image, and see it skipped with the reason.

### Tests for User Story 6

- [x] T057 [P] [US6] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Catalog/ProductListTests.cs`: search finds Arabic text however alef and taa marbuta are written; filters by category, status, best seller, low stock and out of stock; sorting and paging; duplicate gives a Draft with a new slug, no publish date, copied images, and variants with new SKUs and zero stock; bulk deactivate sets Archived and keeps the slug, stock and best-seller place; bulk activate skips products that fail the publish checks and returns `{ updated[], skipped[{ id, code, missing[] }] }` (FR-015); bulk move puts the products last in the new category; bulk best seller adds them last

### Implementation for User Story 6

- [x] T058 [US6] Implement ListAdmin, Duplicate and BulkUpdate in `backend/src/DarKhadija.Application/Catalog/Products/` and map them (plan.md, Contracts: Products) in `backend/src/DarKhadija.Api/Endpoints/Admin/ProductsEndpoints.cs` (depends on T031, T040, T057)
- [X] T059 [US6] Build the product list in `CATALOG/products/page.tsx`: DataTable with cover, name, category, price, stock and status, search, filters kept in the address, selection with a bulk bar (activate, deactivate, move, best seller), a result summary that lists skipped products and why, and duplicate (depends on T013, T036, T058)
- [ ] T060 [US6] Write `frontend/e2e/catalog-product-list.spec.ts` against the real API: search in Arabic, filter by low stock, duplicate, and both bulk cases above (depends on T059)

**Checkpoint**: all six stories work.

---

## Phase 9: Polish & Cross-Cutting Concerns

- [ ] T061 [P] Give every new audit action and field a readable name in both languages in `frontend/apps/dashboard/app/[locale]/(admin)/settings/audit-log/use-entry-texts.ts`, and keep rich descriptions and big matrices from breaking `frontend/apps/dashboard/app/[locale]/(admin)/settings/audit-log/AuditTable.tsx`
- [ ] T062 [P] Measure SC-001 (a 2 × 4 product with 6 images in under 5 minutes), SC-002, SC-003 (storefront refresh within 10 seconds, with the webhook on), product editor load under 500 ms and p95 of the admin catalogue reads against 300 ms; record the results in `specs/004-catalog-management/quickstart.md`
- [ ] T063 [P] Run `/security-review` on the branch: uploads (magic bytes, sizes, storage keys), rich descriptions through IHtmlSanitizer, cost price kept out of everything but admin answers, bulk and reorder inputs, and role checks on every route; fix findings in `backend/src/` and `frontend/apps/`
- [ ] T064 [P] Check every new screen in Arabic light, then English and dark, on mobile and desktop: keyboard, focus, screen reader names, drag alternatives, reduced motion, no layout shift; fix in `frontend/apps/dashboard/`
- [ ] T065 [P] Align `docs/04-architecture.md`, `docs/05-data-model.md`, `docs/06-api-contract.md` and `CLAUDE.md` with what was built
- [ ] T066 Write `specs/004-catalog-management/quickstart.md` with a manual check per story and the image storage settings for production, then follow it from a clean database

---

## Dependencies & Execution Order

```text
Setup → Foundational → US1 (P1, MVP) → US2 (P1) ─┬─ US3 (P1) ─┐
                                                  ├─ US4 (P2) ─┼─ US6 (P3) ── Polish
                                                  └─ US5 (P2) ─┘
```

- **US2** needs US1: a product needs a category. **US3**, **US4** and **US5** need only US2's Product (T028). **US6** needs US2's handlers and US3's move rule (T040).
- **T001 (designs) blocks only the screens and their browser tests**: T012, T013, T019 to T021, T034 to T037, T042 to T044, T049 to T051, T055, T056, T059, T060 and T064. Everything else can start now.
- **T003** found that AVIF can't be read, so it is refused (T026).
- Within a story: failing tests first, then implementation in ID order, except tasks marked [P].
- Migrations (T008, T016, T028, T047) change the same snapshot, and `gen:api` (T010, T018, T033, T041, T048, T054, T058) the same generated files, so never run two of either at once.

## Parallel Examples

```text
Setup:        T002, T003
Foundational: T004, T006, T007, T012, T013   then  T005, T008   (backend chain T009, T010 beside T011)
US1:          T014, T015, T019
US2:          T022 to T027                    then  T034, T035 beside the backend chain T028 to T033
US3:          T038, T039, T042
US4:          T045, T046
US5:          T052, T053
Polish:       T061 to T065
```

## Implementation Strategy

1. **MVP**: Phases 1 to 3. The category tree is run from the dashboard; stop and check it on its own.
2. **Without designs**: finish every backend task first (Foundational, then the tests, domain, use cases and routes of each story), then build the screens in story order.
3. **Next**: US2 and US3, which 005 to 007 depend on, then US4 and US5.
4. **Finish**: US6 and Polish, then open the pull request.

Commit after each task or small group, using Conventional Commits. Stop after each phase so the context can be cleared.
