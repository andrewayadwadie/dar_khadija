# Tasks: Site settings and editable content

**Input**: Design documents from `specs/003-site-settings-content/`

**Prerequisites**: plan.md, spec.md. This feature has no separate research.md, data-model.md or contracts/; "plan.md, Data model", "plan.md, Contracts" and so on mean the sections of plan.md.

**Tests**: Included. Constitution principle X requires them. Write each story's tests first and see them fail before implementing.

**Organization**: Tasks are grouped by user story so each story can be built and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story the task belongs to
- Paths are relative to the repository root. `STORE` means `frontend/apps/dashboard/app/[locale]/(admin)/settings/store`.
- Every screen task: Arabic and English messages in `frontend/packages/i18n/src/messages/`, semantic tokens, logical CSS, one primary button, motion through `@dar-khadija/motion`, API error codes translated, Arabic light checked first. Open only the light design of the screen being built.
- Every task that maps admin routes: reads need `settings.read` and writes need `settings.write` (both exist since 002); add each route to the tables in `backend/tests/DarKhadija.Api.IntegrationTests/Admins/EndpointPolicyTests.cs` and `backend/tests/DarKhadija.Api.IntegrationTests/Auditing/WriteRoutesTests.cs`; then run `gen:api`.

---

## Phase 1: Setup

**Purpose**: designs checked, packages and local configuration ready.

- [X] T001 Confirm approved light Arabic designs exist in `docs/design/003/`, with a `README.md` like the one in `docs/design/002/`, for the store settings tabs (contact and social, pages list, page editor, shipping, announcement, home sections, SEO) and the storefront footer with WhatsApp button, about page and policy page (desktop and mobile); if any is missing, ask Andrew and block only the screen tasks listed under Dependencies
- [X] T002 [P] Add HtmlSanitizer, SkiaSharp, AWSSDK.S3 and Microsoft.Extensions.Http.Resilience to `backend/Directory.Packages.props` and `backend/src/DarKhadija.Infrastructure/DarKhadija.Infrastructure.csproj` (SkiaSharp instead of ImageSharp, which needs a licence key; decided by Andrew)
- [X] T003 [P] Add Tiptap (React, starter kit, link, image) and dnd-kit (core, sortable) to `frontend/pnpm-workspace.yaml` and `frontend/apps/dashboard/package.json`
- [X] T004 [P] Add `Storage` (local folder by default, or R2 endpoint, bucket, keys and public address) and `Storefront` (address, revalidation secret) options to `backend/src/DarKhadija.Api/appsettings.json` and `backend/src/DarKhadija.Api/appsettings.Development.json`, and pass the storefront its API address and the same secret in `scripts/dev.sh`, `frontend/playwright.config.ts` and `.github/workflows/ci.yml`; ignore the local upload folder in `.gitignore`; no real secret is committed

---

## Phase 2: Foundational (blocks all user stories)

**Purpose**: the settings record, cache and storefront refresh, image uploads and the settings shell that every story uses.

### Backend

- [X] T005 [P] Write failing unit tests for WebAddress (https only; `javascript:`, `data:` and addresses with a user name refused) and EmailAddress in `backend/tests/DarKhadija.Domain.Tests/Settings/ContactValueTests.cs`
- [X] T006 [P] Implement WebAddress and EmailAddress in `backend/src/DarKhadija.Domain/ValueObjects/` (FR-011) (depends on T005)
- [X] T007 Implement SiteSettings (single row, one version per tab, defaults: low-stock 5, everything else empty) and SettingsErrors in `backend/src/DarKhadija.Domain/Settings/` (plan.md, Data model: SiteSettings), add it to `backend/src/DarKhadija.Application/Abstractions/IAppDbContext.cs`, configure it in `backend/src/DarKhadija.Infrastructure/Persistence/Configurations/SettingsConfigurations.cs`, and create the `SiteSettings` migration, which inserts the row (depends on T006)
- [X] T008 Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Settings/PublicChangesTests.cs` with a test-only command: tags are cleared after the commit and before the response; a rolled-back command clears nothing; the webhook is signed, retried after a failure, and never delays or fails the save (depends on T007)
- [X] T009 Implement the decorator for commands that declare the cache tags they change in `backend/src/DarKhadija.Application/Behaviors/PublicChangesDecorator.cs`, outside TransactionDecorator, and IStorefrontRevalidator in `backend/src/DarKhadija.Application/Abstractions/` with a queued, HMAC-signed (with timestamp), retrying sender in `backend/src/DarKhadija.Infrastructure/Revalidation/StorefrontRevalidator.cs` (plan.md, Caching and revalidation) (depends on T008)
- [X] T010 Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Settings/UploadTests.cs`: JPEG, PNG and WebP up to 8 MB and 40 megapixels are accepted; SVG, a renamed non-image, a larger file and a larger picture are refused with their own codes; the result is WebP without EXIF data, under a random name; Managers get 403; an audit entry is left (depends on T004)
- [X] T011 Implement IFileStorage with LocalFileStorage and R2FileStorage in `backend/src/DarKhadija.Infrastructure/Storage/`, and image processing to WebP at 480, 960 and 1600 px wide, never enlarged, in `backend/src/DarKhadija.Infrastructure/Storage/ImageProcessor.cs`; cover R2FileStorage with an S3-compatible test container in `backend/tests/DarKhadija.Api.IntegrationTests/Settings/StorageTests.cs` (depends on T002, T010)
- [X] T012 Map `POST /admin/uploads/images` in `backend/src/DarKhadija.Api/Endpoints/Admin/UploadsEndpoints.cs` with its audit action, and serve local uploads in development from `backend/src/DarKhadija.Api/Program.cs` (depends on T011)
- [X] T013 Implement GetAdminSettings and GetPublicSettings in `backend/src/DarKhadija.Application/Settings/` and map `GET /admin/settings` and `GET /settings/public` in `backend/src/DarKhadija.Api/Endpoints/Admin/SettingsEndpoints.cs` and `backend/src/DarKhadija.Api/Endpoints/PublicSettingsEndpoints.cs`; the public answer follows Accept-Language, never contains the brand email, and grows with each story (plan.md, Contracts) (depends on T009)

### Frontend

- [X] T014 [P] Write failing Vitest tests for the webhook in `frontend/apps/storefront/app/api/revalidate/route.test.ts`: a valid signature expires the tag at once; a wrong signature, an old timestamp and an unknown tag are refused; the accepted tags are `settings`, `home` and `content:` followed by one of the five page keys
- [X] T015 Implement `frontend/apps/storefront/app/api/revalidate/route.ts` and keep `/api` out of the matcher in `frontend/apps/storefront/proxy.ts` (depends on T014)
- [X] T016 Implement the storefront's server-side reads in `frontend/apps/storefront/lib/api.ts` with tags and a 60-second refresh: a build without an API uses empty settings (CI builds that way), and at run time a failed refresh keeps the last good copy and never breaks the page; allow the storage address for images in `frontend/apps/storefront/next.config.ts`. Write failing tests first in `frontend/apps/storefront/lib/api.test.ts`: no API at build time gives empty settings, and a failed refresh keeps the last good copy (depends on T013)
- [X] T017 [P] Build SortableList with drag, keyboard and screen-reader moves announced in both languages, and its tests, in `frontend/apps/dashboard/components/SortableList.tsx` and `frontend/apps/dashboard/components/SortableList.test.tsx` (depends on T003)
- [X] T018 [P] Build ImageField (upload, progress, preview, replace, remove, translated errors) in `frontend/apps/dashboard/components/ImageField.tsx`. Write failing tests first in `frontend/apps/dashboard/components/ImageField.test.tsx`: upload, progress, replace, remove and each translated error (depends on T001, T012)
- [X] T019 Build the settings layout in `STORE/layout.tsx` with tabs as links, and `STORE/page.tsx` opening the contact tab; add a shared form helper in `frontend/apps/dashboard/lib/use-settings-form.ts` that warns about unsaved changes and explains a version conflict without losing what she typed. Write failing tests first in `frontend/apps/dashboard/lib/use-settings-form.test.tsx`: the unsaved-changes warning, and a version conflict that keeps what she typed (depends on T001, T013)

**Checkpoint**: an Owner can upload an image; a test change clears the cache and reaches the storefront; no storefront build needs an API.

---

## Phase 3: User Story 1 - Owner sets contact details and social links (Priority: P1) 🎯 MVP

**Goal**: contact details and social links saved in the dashboard appear in the storefront footer.

**Independent Test**: change the primary WhatsApp number and reorder two social links; reload the storefront footer and see the new number and order.

### Tests for User Story 1

- [X] T020 [P] [US1] Write failing unit tests in `backend/tests/DarKhadija.Domain.Tests/Settings/StorePhoneTests.cs`: numbers become E.164; choosing a new primary moves the mark; only a WhatsApp number can be primary; unmarking WhatsApp or deleting the primary leaves none
- [X] T021 [P] [US1] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Settings/ContactTests.cs`: an invalid email, phone or address saves nothing and names the field; an unknown or repeated phone or link id is refused; an inactive social link is kept for admins and hidden from the public; a new primary number is public immediately; an old contact version is refused, but a save in another tab doesn't cause a conflict; the brand email is never public; values over the limits in plan.md (Data model) are refused and name the field; an eleventh phone and a twenty-first link are refused

### Implementation for User Story 1

- [X] T022 [US1] Implement StorePhone, SocialLink, SocialPlatform and the shared reorder rule in `backend/src/DarKhadija.Domain/Settings/` (plan.md, Data model), configure them with a unique index for one primary number, and create the `StoreContact` migration (depends on T020)
- [X] T023 [US1] Implement UpdateContact, with the whole lists of phones and social links, in order, in one save in `backend/src/DarKhadija.Application/Settings/Contact/`, and add contact, phones and active links to GetPublicSettings (tags: plan.md, Caching and revalidation) (depends on T021, T022)
- [X] T024 [US1] Map `PUT /admin/settings/contact`, `GET /admin/phones` and `GET /admin/social-links` in `backend/src/DarKhadija.Api/Endpoints/Admin/SettingsEndpoints.cs` (depends on T023)
- [X] T025 [US1] Build the contact and social tab in `STORE/contact/`: brand email, address, map link and hours; phones with one primary WhatsApp choice; social links with on/off and drag order; warnings for no brand email and no primary number; everything is edited in place and saved together with one save bar, which shows who saved last and when (the approved design); then give `BrandEmailWarning.tsx` on the overview a button to this tab for admins with `settings.write` (depends on T017, T019, T024)
- [X] T026 [P] [US1] Show "Brand email is not set" to admins who can read settings on `frontend/apps/dashboard/app/[locale]/(admin)/page.tsx` (spec.md, Edge Cases) (depends on T024)
- [X] T027 [P] [US1] Add SocialIcon for all nine platforms and WhatsAppButton in `frontend/packages/ui/src/components/`, extend `frontend/packages/ui/src/components/Footer.tsx` with phones (LTR), address with map link, hours and social icons with names, and add their tests and gallery examples in `frontend/packages/ui/gallery/` (depends on T001)
- [X] T028 [US1] Feed the footer and WhatsApp button from the public settings in `frontend/apps/storefront/components/Shell.tsx`: empty values leave no gaps, the button is hidden without a primary number and on checkout addresses, and the footer enters with Reveal (depends on T016, T024, T027)
- [X] T029 [US1] Write `frontend/e2e/settings-contact.spec.ts` against the real API: change the primary number, reorder two links, turn one off, and see each in the Arabic and English footer within 60 seconds; include the new specs in the one-worker project of `frontend/playwright.config.ts` (depends on T025, T028)

**Checkpoint**: the footer is run from the dashboard. Stop and check it on its own.

---

## Phase 4: User Story 2 - Owner edits the about page and policies (Priority: P1)

**Goal**: five pages with a draft and a published version, safe from harmful content.

**Independent Test**: save an Arabic-only draft and see nothing change for shoppers; add English, publish, and read both languages on the storefront.

### Tests for User Story 2

- [X] T030 [P] [US2] Write failing unit tests in `backend/tests/DarKhadija.Domain.Tests/Settings/ContentPageTests.cs`: a draft may be incomplete and never changes the published copy; publishing needs title and body in both languages, where markup without text counts as empty; a page never published is hidden
- [X] T031 [P] [US2] Write failing sanitiser tests in `backend/tests/DarKhadija.Api.IntegrationTests/Settings/HtmlSanitizerTests.cs` (SC-003): scripts, event handlers, styles, frames, forms, SVG and `javascript:` or `data:` addresses are removed, also when encoded or nested; Word paste keeps only headings, paragraphs, lists, emphasis, links and images; images only from our own storage
- [X] T032 [P] [US2] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Settings/ContentPageTests.cs`: draft and publish as above through the API; never published gives 404 and is missing from `publishedPages`; an unknown key gives 404; an old row version is refused; SEO defaults are public; values over the limits in plan.md (Data model) are refused and name the field

### Implementation for User Story 2

- [X] T033 [US2] Implement ContentPage in `backend/src/DarKhadija.Domain/Settings/ContentPage.cs` (plan.md, Data model: ContentPage), leaving the editor's JSON out of the audit log, and create the `ContentPages` migration, which inserts the five unpublished pages (depends on T030)
- [X] T034 [US2] Implement IHtmlSanitizer in `backend/src/DarKhadija.Infrastructure/Content/HtmlSanitizerAdapter.cs` (depends on T002, T031)
- [X] T035 [US2] Implement listing, reading, saving a draft and publishing in `backend/src/DarKhadija.Application/Settings/ContentPages/`, sanitising on every save, and UpdateSeo in `backend/src/DarKhadija.Application/Settings/UpdateSeo.cs`; add `publishedPages` and SEO defaults to GetPublicSettings (tags: plan.md, Caching and revalidation) (depends on T032, T033, T034)
- [X] T036 [US2] Map the page routes, `PUT /admin/settings/seo` and public `GET /pages/{key}` in `backend/src/DarKhadija.Api/Endpoints/Admin/ContentPagesEndpoints.cs`, `backend/src/DarKhadija.Api/Endpoints/Admin/SettingsEndpoints.cs` and `backend/src/DarKhadija.Api/Endpoints/PublicSettingsEndpoints.cs` (depends on T035)
- [X] T037 [P] [US2] Build RichTextEditor in `frontend/apps/dashboard/components/RichTextEditor.tsx` with a keyboard-accessible toolbar (headings, lists, emphasis, link, image with alt text) and a writing direction that follows the content's language, not the dashboard's. Write failing tests first in `frontend/apps/dashboard/components/RichTextEditor.test.tsx`: each toolbar action by keyboard, required alt text, and writing direction by content language (depends on T003, T018)
- [X] T038 [US2] Build the pages list in `STORE/pages/page.tsx`, showing which pages are unpublished or have an unpublished draft, and the editor in `STORE/pages/[key]/` with both languages, main image, SEO fields, "save draft" and "publish" (depends on T019, T036, T037)
- [X] T039 [P] [US2] Build the SEO tab in `STORE/seo/` (depends on T018, T019, T036)
- [X] T040 [US2] Build `frontend/apps/storefront/app/[locale]/(shop)/about/page.tsx` and `frontend/apps/storefront/app/[locale]/(shop)/policies/[key]/page.tsx` with a shared `frontend/apps/storefront/components/RichContent.tsx`, section animation, page SEO, and "not found" for pages never published and for `/policies/about`. Write failing tests first in `frontend/apps/storefront/components/RichContent.test.tsx`: each allowed element, both directions and reduced motion (depends on T001, T016, T036)
- [X] T041 [US2] Show only published pages in the footer in `frontend/apps/storefront/components/Shell.tsx`, and use the store's SEO defaults in `frontend/apps/storefront/lib/metadata.ts` (depends on T028, T036)
- [X] T042 [US2] Write `frontend/e2e/settings-pages.spec.ts` against the real API: draft, refused publish without English, publish, both languages on the storefront, the footer link appearing, and pasted Word content with a script cleaned (depends on T038, T040, T041)

**Checkpoint**: pages are written and published without a developer.

---

## Phase 5: User Story 3 - Owner manages governorates, shipping fees and thresholds (Priority: P1)

**Goal**: delivery areas, fees, the free-shipping threshold and the low-stock threshold.

**Independent Test**: set one fee for three governorates, activate them, and see exactly those three in the public list; a subtotal at the free-shipping threshold costs nothing to ship.

### Tests for User Story 3

- [ ] T043 [P] [US3] Write failing unit tests in `backend/tests/DarKhadija.Domain.Tests/Settings/ShippingTests.cs`: activation needs a fee and delivery days; a fee of 0 is valid; negative fees and min above max days are refused; clearing the fee of an active governorate is refused; shipping is free from exactly the threshold, on the subtotal after discounts, and never without a threshold; low stock is 1 to 50
- [ ] T044 [P] [US3] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Settings/ShippingSettingsTests.cs`: 27 governorates exist after migration, inactive and without a fee; a bulk change is all or nothing and names the governorates it refuses; the public list has active ones only, in order; thresholds are saved

### Implementation for User Story 3

- [ ] T045 [US3] Implement Governorate and the shipping fee rule (used by 009 and 011) in `backend/src/DarKhadija.Domain/Settings/`, and create the `Governorates` migration, which inserts the 27 with Arabic and English names (plan.md, Data model: Governorate) (depends on T043)
- [ ] T046 [US3] Implement list, update, bulk update and reorder in `backend/src/DarKhadija.Application/Settings/Governorates/` and UpdateShipping (both thresholds) in `backend/src/DarKhadija.Application/Settings/UpdateShipping.cs`, and add the thresholds to GetPublicSettings (tags: plan.md, Caching and revalidation) (depends on T044, T045)
- [ ] T047 [US3] Map the governorate routes, `PUT /admin/settings/shipping` and public `GET /governorates` in `backend/src/DarKhadija.Api/Endpoints/Admin/GovernoratesEndpoints.cs`, `backend/src/DarKhadija.Api/Endpoints/Admin/SettingsEndpoints.cs` and `backend/src/DarKhadija.Api/Endpoints/PublicSettingsEndpoints.cs` (depends on T046)
- [ ] T048 [US3] Build the shipping tab in `STORE/shipping/`: both thresholds, and the governorates table with inline editing, selection for a shared fee and delivery days, on/off with the reason when it is refused, and order (depends on T017, T019, T047)
- [ ] T049 [US3] Write `frontend/e2e/settings-shipping.spec.ts` against the real API: refused activation, bulk fee, activation, a fee of 0, and the public list (depends on T048)

**Checkpoint**: checkout (011) has everything it needs about delivery.

---

## Phase 6: User Story 4 - Owner controls the announcement bar and home sections (Priority: P2)

**Goal**: both are managed here and served by the API. Feature 005 shows them on the storefront.

**Independent Test**: move "Customer reviews" above "New in", hide the promo band, and read the new list from the public API.

### Tests for User Story 4

- [ ] T050 [P] [US4] Write failing unit tests in `backend/tests/DarKhadija.Domain.Tests/Settings/HomeSectionTests.cs`: each type accepts only its own settings; product counts are 4 to 24; a button needs both texts and a link, and links are paths on our site or https; an active announcement needs both texts; its end is after its start
- [ ] T051 [P] [US4] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Settings/HomeContentTests.cs`: seven sections exist after migration; order, visibility and settings are saved in one call; a missing, extra or repeated section is refused; hidden ones are not public; an announcement starts and ends on time although the answer is cached; an old row version is refused and nothing is saved; values over the limits in plan.md (Data model) are refused and name the field

### Implementation for User Story 4

- [ ] T052 [US4] Implement HomeSection, HomeSectionType and the typed settings records in `backend/src/DarKhadija.Domain/Settings/`, add the announcement rules to SiteSettings, and create the `HomeSections` migration, which inserts the seven sections in the order of `docs/03-design-system.md` (Home) (depends on T050)
- [ ] T053 [US4] Implement reading and saving home sections in `backend/src/DarKhadija.Application/Settings/HomeSections/` (tag `home`) and UpdateAnnouncement in `backend/src/DarKhadija.Application/Settings/UpdateAnnouncement.cs`, and add the current announcement to GetPublicSettings, checking its dates outside the cache (tags: plan.md, Caching and revalidation) (depends on T051, T052)
- [ ] T054 [US4] Map `GET/PUT /admin/home-sections`, `PUT /admin/settings/announcement` and public `GET /home-sections` in `backend/src/DarKhadija.Api/Endpoints/Admin/HomeSectionsEndpoints.cs`, `backend/src/DarKhadija.Api/Endpoints/Admin/SettingsEndpoints.cs` and `backend/src/DarKhadija.Api/Endpoints/PublicSettingsEndpoints.cs` (depends on T053)
- [ ] T055 [P] [US4] Build the announcement tab in `STORE/announcement/` with a preview from the AnnouncementBar component, link, on/off, and start and end in Cairo time (depends on T019, T054)
- [ ] T056 [US4] Build the home sections tab in `STORE/home-sections/` with drag order, show/hide and a drawer for each section's own settings (depends on T017, T018, T019, T054)
- [ ] T057 [US4] Write `frontend/e2e/settings-home.spec.ts` against the real API: reorder by mouse and by keyboard, hide a section, edit the hero, and check the public API (depends on T055, T056)

**Checkpoint**: 005 can build the home page from real settings.

---

## Phase 7: User Story 5 - Manager views settings (Priority: P3)

**Goal**: Managers see every tab and can change nothing. The API already refuses their writes from the first story on.

**Independent Test**: sign in as a Manager, open each tab, find no way to save, and get 403 from every write.

- [ ] T058 [US5] Make every tab in `STORE/` read-only without `settings.write`: values shown as text or disabled fields, no save, upload, drag or delete, and a note that says why; a draft is readable (depends on T025, T038, T039, T048, T055, T056)
- [ ] T059 [US5] Write `frontend/e2e/settings-manager.spec.ts`: a Manager on every tab, and OrdersStaff who gets the "no access" page (depends on T058)

**Checkpoint**: all five stories work.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T060 [P] Give every new audit action and field a readable name in both languages in `frontend/apps/dashboard/app/[locale]/(admin)/settings/audit-log/use-entry-texts.ts`, and keep long page content from breaking `frontend/apps/dashboard/app/[locale]/(admin)/settings/audit-log/AuditTable.tsx`
- [ ] T061 [P] Measure the time from save to storefront (SC-001: under 60 seconds, target 5) with the webhook on and off, and p95 of the public reads against 300 ms; record the results in `specs/003-site-settings-content/quickstart.md`
- [ ] T062 [P] Run `/security-review` on the branch: rich content, uploads, link addresses, the webhook, and that the brand email and secrets stay out of public answers and logs; fix findings in `backend/src/` and `frontend/apps/`
- [ ] T063 [P] Check every new screen in Arabic light, then English and dark, on mobile and desktop: keyboard, focus, screen reader names, reduced motion, no layout shift; fix in `frontend/apps/dashboard/` and `frontend/apps/storefront/`
- [ ] T064 [P] Align `docs/04-architecture.md`, `docs/05-data-model.md`, `docs/06-api-contract.md` and `CLAUDE.md` with what was built
- [ ] T065 Write `specs/003-site-settings-content/quickstart.md` with a manual check per story, the storage and webhook settings for production, and a timed pass of SC-002 (all contact details in under 3 minutes), then follow it from a clean database

---

## Dependencies & Execution Order

```text
Setup → Foundational → US1 (P1, MVP) ─┬─ US2 (P1) ─┐
                                      ├─ US3 (P1) ─┼─ US5 (P3) ── Polish
                                      └─ US4 (P2) ─┘
```

- **US2** needs US1 only for the footer links (T041). **US3** and **US4** need only Foundational. **US5** covers every tab, so it comes last.
- **T001 (designs) blocks only the screens and their browser tests**: T018, T019, T025, T027 to T029, T037 to T042, T048, T049, T055 to T059 and T063. Everything else can start now.
- Within a story: failing tests first, then implementation in ID order, except tasks marked [P].
- Migrations (T007, T022, T033, T045, T052) change the same snapshot, and `gen:api` (T012, T013, T024, T036, T047, T054) the same generated files, so never run two of either at once.

## Parallel Examples

```text
Setup:        T002, T003, T004
Foundational: T005, T014, T017   then  T006   (backend chain T007 to T013 beside T014, T015)
US1:          T020, T021         then  T026, T027 after T024
US2:          T030, T031, T032   then  T037, T039
US3:          T043, T044
US4:          T050, T051         then  T055 beside T056
Polish:       T060 to T064
```

## Implementation Strategy

1. **MVP**: Phases 1 to 3. Contact details reach the footer; stop and check it on its own.
2. **Without designs**: finish every backend task through US4 first (T002 to T017 except the blocked ones, then the tests, domain, use cases and routes of each story), then build the screens in story order.
3. **Next**: US2 and US3, which 011 and 014 depend on, then US4 for 005.
4. **Finish**: US5 and Polish, then open the pull request.

Commit after each task or small group, using Conventional Commits. Stop after each phase so the context can be cleared.
