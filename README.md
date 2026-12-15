# Dar Khadija (دار خديجة)

Online store and admin dashboard for a women's fashion house in Egypt.

## Getting started
1. Do the one-time setup in [quickstart.md](specs/001-foundation/quickstart.md): tools, secrets, packages.
2. Start everything: `./scripts/dev.sh`

| | Address |
|---|---|
| Storefront | http://localhost:3000 |
| Dashboard | http://localhost:3001 |
| API reference | https://localhost:7001/scalar |

Rules for every change are in [CLAUDE.md](CLAUDE.md) and the [constitution](.specify/memory/constitution.md).

---

# حزمة Spec Kit الجاهزة

الحزمة دي فيها المشروع كله متقسم على طريقة Spec Kit، جاهزة تتحط في root الريبو.

## فيها إيه
| المسار | المحتوى |
|---|---|
| `.specify/memory/constitution.md` | الدستور: مبادئ المشروع (Clean Architecture، API-first، RTL، design tokens، motion، security، tests) + النسخ المعتمدة من التقنيات |
| `specs/ROADMAP.md` | ترتيب الـ 16 feature والاعتماديات بينهم والقرارات الافتراضية |
| `specs/NNN-name/spec.md` | ناتج `/speckit-specify`: user stories بأولويات، acceptance scenarios، requirements، success criteria |
| `specs/NNN-name/plan.md` | ناتج `/speckit-plan`: التقنيات، Constitution Check، هيكل الملفات، الـ data model، الـ API contracts، التصميم والاختبارات |
| `docs/` | ملفاتك الأصلية بعد التحديث (الكوبونات، الداشبورد بـ Next.js، النسخ الجديدة) + ملفات الـ design system |
| `CLAUDE.md` | لـ Claude Code في root الريبو |

## الـ features بالترتيب
001 foundation · 002 admin-auth-rbac · 003 site-settings-content · 004 catalog-management · 005 storefront-shell-home · 006 category-listing-product-card · 007 product-detail · 008 search-filters-sort · 009 favorites-cart · 010 customer-auth-account · 011 checkout-orders · **012 coupons** · 013 reviews-moderation · 014 contact-messages · 015 dashboard-overview-customers · 016 notifications-seo-launch

## النسخ المعتمدة (اتأكدت منها ١٥ ديسمبر ٢٠٢٦)
.NET 11 (C# 15) + EF Core 11 · SQL Server 2025 · Redis 8 · Next.js 16.5 · React 19.3 · Tailwind 4.3 · Motion 15 · Node 26 LTS · Playwright 1.66.
‏.NET 10 LTS بديل جاهز لو حبيت LTS، الاتنين الدعم بتاعهم بيخلص نوفمبر ٢٠٢٨.

## تبدأ إزاي
اقرا `docs/07-speckit-playbook.md`. باختصار: `specify init --here --integration claude` ← انسخ الحزمة فوق الريبو ← لكل feature: branch باسم الفولدر ← `/speckit-clarify` ← `/speckit-tasks` ← `/speckit-analyze` ← `/speckit-implement`.
