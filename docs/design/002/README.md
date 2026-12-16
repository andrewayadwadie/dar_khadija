# Designs for 002-admin-auth-rbac

Added by Andrew on 2026-12-16. `light/` and `dark/` hold the same 16 screens in Arabic, 1440px wide at double size. Light is the main reference; dark shows how the same tokens look in the dark theme.

| Image | Used by |
|---|---|
| `تسجيل الدخول`, `خطأ في تسجيل الدخول`, `الحساب مقفل مؤقتاً` | `/login` |
| `رمز التحقق بخطوتين`, `الدخول برمز استرداد` | `/two-factor` |
| `تغيير كلمة المرور المؤقتة` | `/change-password` |
| `إعداد التحقق بخطوتين`, `رموز الاسترداد` | `/profile/two-factor`, and `/two-factor-setup` during sign-in |
| `المسؤولون`, `إضافة مسؤول`, `تعديل مسؤول`, `إعادة تعيين كلمة المرور`, `إيقاف التحقق بخطوتين` | `/settings/admins` |
| `سجل التغييرات` | `/settings/audit-log` |
| `الملف الشخصي` | `/profile` |
| `لا توجد صلاحية` | any page the admin's role may not open |

These screens also replace the dashboard shell of 001: a shorter menu with the admin's card below it, and a top bar with search and the admin's menu. The page title moved from the top bar into the page.
