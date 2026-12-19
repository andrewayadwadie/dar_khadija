# Quickstart: 003 Site settings and content

How to check this feature by hand, what production needs, and what was measured. The one-time setup of the machine is in `specs/001-foundation/quickstart.md`.

## Run it

```bash
./scripts/dev.sh
```

- Dashboard: http://localhost:3001/ar/settings/store (sign in as the Owner from `Seed:OwnerEmail`)
- Storefront: http://localhost:3000/ar
- `dev.sh` gives the API and the storefront a new revalidation secret each time, so the storefront refreshes immediately after a save.

To start from a clean database, point `ConnectionStrings:Database` at a database that does not exist yet. The API creates it, applies the migrations and seeds the Owner, the 27 governorates (all inactive) and the seven home sections.

## Manual check per story

Check in Arabic and light mode first, then English and dark mode. Check on a phone width (390 px) and on a desktop width.

### US1: contact details and social links (P1)

1. A clean database shows the warning «البريد الإلكتروني للبراند غير مضبوط» on the overview. Its button opens Settings → «التواصل والسوشيال».
2. Fill in the brand email, map link, both addresses and both working hours. Add two phones and mark one as WhatsApp and primary. Add Instagram, Facebook and TikTok links, then save. The bar says «كل التغييرات محفوظة» and shows who saved and when.
3. A phone in local format, such as `0222345678`, is refused with «الرقم غير صحيح. اكتبيه بالصيغة الدولية…», the field gets focus, and nothing in the form is saved. `+20 2 2234 5678` is accepted.
4. The storefront footer shows the links in the same order, and the floating WhatsApp button uses the primary number (`wa.me/20…`). `GET /api/v1/settings/public` never contains the brand email.
5. Turn a link off and save. Its icon disappears from the footer, and the row stays in the dashboard as «مخفي».

### US2: about page and policies (P1)

1. On a clean database, `/ar/policies/privacy` is 404 and the footer has no privacy link.
2. Open «الصفحات» → «من نحن». Write a title and a body in both languages, upload a cover image and add a picture inside the text, then publish. `/ar/about` and `/en/about` show the content, sections fade in, and the pictures load.
3. Empty the English title and press «نشر». You are told that both languages are needed, and the page stays as it was.
4. Change only the Arabic text and press «حفظ كمسودة». Shoppers still see the published version.
5. Paste text from Word. Only headings, paragraphs, lists, bold, italics, links and our own images stay.
6. Publish the privacy page. Its footer link and its address work right away (within 60 s if the webhook is off).

### US3: governorates, fees and thresholds (P1)

1. «الشحن والمخزون» lists all 27 governorates, inactive. `GET /api/v1/governorates` is empty.
2. Activate a governorate that has no fee or no delivery days. You are told what is missing, and it stays inactive.
3. Select several governorates, set one shared fee and delivery estimate, and save once. All of them change.
4. Set the free-shipping threshold to 1,500 and the low-stock threshold to 5. Both appear in `GET /api/v1/settings/public`.

### US4: announcement and home sections (P2)

1. In «شريط الإعلان», write both texts, a link such as `/new`, and turn it on. The preview shows the storefront bar on desktop and on a phone. An end date before the start date is refused.
2. `GET /api/v1/settings/public` carries `{ text, link }` only while the bar is on and inside its dates. Feature 005 draws the bar on the storefront.
3. In «أقسام الرئيسية», drag «آراء عملائنا» above «وصل حديثاً», hide «شريط العروض» and save. `GET /api/v1/home-sections` returns the new order without the promo band, and the dashboard still lists it as hidden.

### US5: Manager (P3)

1. Sign in as a Manager. Every settings tab shows «عرض فقط», with no save, add, delete, drag or upload controls. Text can still be selected and copied.
2. A Manager calling any settings write route gets 403. An OrdersStaff gets the no-access page.

The audit log («سجل التغييرات») names every change to a page, governorate, home section or setting in both languages. Long page bodies are shown as text, cut at 280 characters.

## Production settings

**API** (environment variables; `__` stands for `:`)

| Setting | Value |
|---|---|
| `Storage__Provider` | `R2` (default `Local`, which is for development only: the API then serves the folder at `/uploads`) |
| `Storage__PublicAddress` | The public https address of the bucket or its CDN, such as `https://images.darkhadija.com`. Rich content and image fields accept only pictures under this address. |
| `Storage__R2__Endpoint` | `https://<account-id>.r2.cloudflarestorage.com` |
| `Storage__R2__Bucket`, `Storage__R2__AccessKey`, `Storage__R2__SecretKey` | From a Cloudflare R2 API token with read and write access to that bucket only. Keep the key in the host's secret store. |
| `Storefront__Address` | The storefront's origin, such as `https://darkhadija.com`. The webhook goes to `{Address}/api/revalidate`. |
| `Storefront__RevalidationSecret` | A random value of at least 32 bytes (`openssl rand -hex 32`), the same as the storefront's `REVALIDATION_SECRET`. |

If either Storefront value is empty, the API logs once that the webhook is off and works without it. The storefront then refreshes within 50 s (see below).

**Storefront**

| Variable | Value |
|---|---|
| `API_URL` | The API's origin, read by the server only |
| `IMAGES_ADDRESS` | Same as `Storage__PublicAddress`. It is read at build time for `next/image`, so rebuild after changing it. |
| `REVALIDATION_SECRET` | Same as `Storefront__RevalidationSecret` |

**Dashboard:** `API_PROXY_TARGET` is the API's origin. It is read at build time.

Change the secret on both sides together. Until both have the new value, the storefront answers 401 and falls back to its 25-second refresh.

## Measurements (T061, 19 Dec 2026)

Setup: Apple M4, macOS 27.2. The API was a Release build, using SQL Server 2025 and Redis 8 in Docker, on its own database. The storefront was a production build (`next start`). The script saved the announcement or published the about page through the admin API, then reloaded `/ar` or `/ar/about` every 200 ms until the new text appeared. Each run began with the page in the storefront's cache, as it would be for shoppers.

**SC-001: save to storefront** (limit 60 s, target 5 s)

| Case | Runs | Min | Median | Max |
|---|---|---|---|---|
| Announcement, webhook on | 10 | 0.03 s | 0.04 s | 0.37 s |
| About page published, webhook on | 3 | 0.03 s | 0.03 s | 0.05 s |
| Announcement, webhook off, refresh 60 s (before) | 5 | 59.0 s | 59.1 s | **72.1 s** |
| Announcement, webhook off, refresh 25 s (after) | 8 | 6.1 s | 16.0 s | 22.3 s |
| About page, webhook off, refresh 25 s (after) | 4 | 24.0 s | 24.3 s | 25.2 s |

The first run after a restart, with the webhook on, took 0.26 to 0.37 s. That is the first database read and the first page render.

With the webhook off and a 60-second refresh, one run took 72 s, more than the limit. The fetch cache and the page cache each wait up to their own refresh time, so a lost call can cost close to twice that time. The refresh is now 25 s (`REFRESH_SECONDS` in `frontend/apps/storefront/lib/api.ts`, and `revalidate` on the about and policy pages), so the worst case is about 50 s. The storefront answers `Cache-Control: s-maxage=25, stale-while-revalidate`.

**Public reads, p95** (limit 300 ms): 300 requests per endpoint after 20 warm-up requests, timed from the client on the same machine.

| Endpoint | p95, one at a time | p95, 10 in parallel |
|---|---|---|
| `GET /settings/public` | 0.7 ms | 3.4 ms |
| `GET /governorates` | 0.5 ms | 1.6 ms |
| `GET /home-sections` | 0.4 ms | 4.1 ms |
| `GET /pages/about` | 0.6 ms | 3.4 ms |

These are reads from the cache. A miss after a save adds one database read, which is still well under 300 ms. No request failed.

## SC-002: all contact details in under 3 minutes

Pass on 19 Dec 2026, on a clean database, with the Arabic dashboard on a desktop browser. The clock ran from pressing «إضافة البريد» on the overview warning to «تم حفظ التغييرات.». The pass filled in the brand email, map link, both addresses, both working hours, two phones (one as primary WhatsApp) and three social links. Time: **62 s**, including one correction when a phone in local format was refused. The pass was driven by Claude, not by a person. Andrew, please repeat it yourself to confirm that it is clear without help.

## Security review (T062)

Run on 19 Dec 2026 over all of 003 (`995681f..HEAD`, plus the uncommitted Phase 8 changes). It found no high-confidence vulnerabilities.

- **Rich content:** sanitised on save with HtmlSanitizer. Allowed:
  - tags: h2, h3, p, ul, ol, li, strong, em, a, img, br
  - attributes: href, src, alt, width, height
  - schemes: https, mailto, tel
  - no styles
  - images only from our own storage

  The storefront parses the result and draws only known elements as React nodes, with no `dangerouslySetInnerHTML`, and checks each link again (SC-003).
- **Uploads:**
  - require `settings.write`
  - the file type is read from the first bytes
  - each picture is decoded and re-encoded to WebP, under a random name with a fixed path
  - local files are served in Development only, with `nosniff`
- **Links:** `WebAddress` accepts only absolute https addresses, with no user name, backslash or control characters. `SiteLink` also accepts site paths, but not `//` or `/\`.
- **Webhook:**
  - HMAC-SHA256 over `timestamp.body`, compared in constant time
  - refused when more than 5 minutes old, when a tag is not on the fixed list, or when no secret is set
  - the logs contain only tag names
- **Data exposure:** no public answer contains the brand email or the authors of a change. Pages return only the published copy.
- **Authorization:** every read needs `settings.read`, and every write also needs `settings.write`, checked against the role stored in the database on each request.

Below the reporting threshold, and not changed:
- Rich-content links could contain `/` followed by a tab and `/evil.com`. Only an Owner can write them, and she can link anywhere anyway.
- The editor's JSON (`BodyJsonAr/En`) is not sanitised. Only the dashboard's editor reads it, and only an Owner can write it.

## Checked in Phase 8 (T063)

- `e2e/settings-a11y.spec.ts`:
  - every settings tab in English, light and dark, has no axe problems at 1280 and 390 px and fits widths from 320 to 1440 px
  - the search tab and the audit log in Arabic, dark
  - Tab moves through the announcement form with a visible ring
  - the storefront pages of 003 (`/ar`, `/en`, about, a policy) show no layout shift (under 0.01) at 390 and 1440 px, with and without reduced motion, and have no axe problems
- The other settings specs already check every tab in Arabic, light and dark.
- Fixed: on a page with nothing written, the English language bar of the page editor («Incomplete» twice) was 351 px wide and pushed a 320 px screen sideways. It now stacks when its row is narrower than 22.5 rem.
- Fixed: the audit log names the actions and fields of pages, governorates, home sections, the announcement and search settings in both languages. It shows money with its currency, dates in words, page bodies as text, and home section settings as name and value pairs. Long values wrap and are cut instead of widening the table.
- The settings and audit-log e2e set ran on a clean database against production builds, after the SC-002 pass: 38 of 40 passed. The 2 that failed were the English language bar above, and after the fix the a11y and pages specs pass (11 of 11).
