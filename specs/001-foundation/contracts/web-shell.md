# Contract: web shells

Applies to the storefront (`:3000`) and the dashboard (`:3001`).

## Routing

| Request | Response |
|---|---|
| `/`, no valid saved choice, any `Accept-Language` | 307 → `/ar` |
| `/`, saved choice `en` | 307 → `/en` |
| `/`, saved choice `ar` | 307 → `/ar` |
| `/ar`, `/en` | 200; `<html lang="ar" dir="rtl">` or `<html lang="en" dir="ltr">` |
| `/fr/...` or any unsupported locale | 404 page in Arabic with a link home |
| `/{locale}/gallery` in development or the gallery test build | 200 |
| `/{locale}/gallery` in a normal production build | 404 |

## Language switch
Keeps the current path and query string, changes only the locale prefix, and saves the choice in the app's cookie. It is a real link, so it still changes the page without JavaScript (the choice is then not saved).

## Theme
`data-theme` is on `<html>` before first paint: saved choice, otherwise the device setting. Without JavaScript the theme is light.

## Shell landmarks
- Storefront: announcement slot, `header`, `main`, `footer`.
- Dashboard: sidebar `nav`, top bar `header`, `main`. On narrow screens the sidebar is a drawer from the inline-start side that traps focus and closes with Escape.
