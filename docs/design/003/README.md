# Designs for 003-site-settings-content

Added by Andrew on 2026-12-16. `light/` holds 16 screens in Arabic at double size: 1440px wide, and the phone footer 390px. Light is the main reference; `dark/` shows how the same tokens look in the dark theme.

| Image | Used by | Tasks |
|---|---|---|
| `التواصل والسوشيال` | `/settings/store/contact`, and the tabs and save bar of every tab | T019, T025 |
| `ترتيب السوشيال بلوحة المفاتيح` | ordering with the keyboard, in every sortable list | T025 |
| `أخطاء في الحقول`, `تعارض تعديل متزامن` | errors and a version conflict, in every tab | T019, T025 |
| `نظرة عامة تنبيه البريد` | the brand email warning on the overview | T025 |
| `فوتر المتجر وزر واتساب`, `فوتر المتجر على الموبايل` | the storefront's footer and WhatsApp button | T027, T028 |
| `الصفحات من نحن والسياسات` | `/settings/store/pages` and `/settings/store/pages/[key]`: the list and the editor side by side | T018, T037, T038 |
| `محركات البحث` | `/settings/store/seo` | T018, T039 |
| `صفحة من نحن`, `صفحة السياسة` | the storefront's `/about` and `/policies/[key]` | T040 |
| `الشحن والمخزون` | `/settings/store/shipping` | T048 |
| `شريط الإعلان` | `/settings/store/announcement` | T055 |
| `أقسام الصفحة الرئيسية` | `/settings/store/home-sections` | T056 |
| `عرض فقط للمدير` | every tab for an admin without `settings.write` | T058 |
| `الأمان` | nothing in 003 yet: no task covers this tab, so it is left out of the tabs | – |

There is no phone version of the about and policy pages, which T001 asks for.

Where a design and the spec differ:

- The contact tab has one save for everything in it, as drawn. The spec was changed to match.
- The footer does not show the brand email: the spec keeps it private.
- The newsletter form in the footer belongs to a later feature.
- Texts that speak to a man («تحفظه») are written to a woman («تحفظينه»), as in the rest of the dashboard.
- Search titles and descriptions count to 70 and 200 characters, the limits in the spec, not to 60 and 160 as drawn.
